// Text Editor: plain-text documents kept in this browser's storage. Save with
// the Save button or Ctrl+S. Unsaved changes are marked and asked about on close.
import { icon } from '../shell/icons.js';
import { read, write } from '../core/store.js';
import { escapeHtml, date } from '../core/format.js';
import { prompt, confirm } from '../shell/dialog.js';
import { notify } from '../core/notify.js';

const docs = () => read('editor.docs', []);
const saveDocs = (list) => write('editor.docs', list);

export const app = {
  id: 'editor',
  name: 'Text Editor',
  icon: 'doc',
  tone: 'dark',
  size: { w: 860, h: 560 },
  mount(ctx) {
    const { body, title } = ctx;
    let currentId = null;
    let text = '';
    let saved = '';

    body.innerHTML = `
      <div class="app">
        <aside class="app-sidebar" style="width:200px">
          <h4>Documents</h4>
          <div id="te-list"></div>
          <div class="muted" style="padding:10px;font-size:11px;line-height:1.5">Documents are stored in this browser on this device.</div>
        </aside>
        <div class="app-main">
          <div class="app-toolbar">
            <button class="btn small" id="te-new">${icon('plus')}New</button>
            <button class="btn small primary" id="te-save">${icon('save')}Save</button>
            <button class="btn small" id="te-rename">${icon('pencil')}Rename</button>
            <button class="btn small danger" id="te-del">${icon('trash')}Delete</button>
            <div class="grow"></div>
            <span class="muted" id="te-count"></span>
          </div>
          <textarea class="editor" id="te-text" spellcheck="false" placeholder="Open or create a document to start writing."></textarea>
          <div class="app-status"><span id="te-state"></span><span class="grow"></span><span id="te-meta"></span></div>
        </div>
      </div>`;

    const $ = (s) => body.querySelector(s);
    const ta = $('#te-text');

    const dirty = () => currentId && text !== saved;

    function renderList() {
      const list = docs();
      $('#te-list').innerHTML = list.length
        ? list.map((d) => `<button class="side-item ${d.id === currentId ? 'on' : ''}" data-id="${d.id}">${icon('doc')}<span class="grow" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(d.name)}</span></button>`).join('')
        : '<div class="muted" style="padding:6px 10px">No documents yet</div>';
      $('#te-list').querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => guard(() => openDoc(b.dataset.id))));
    }

    function renderState() {
      const d = docs().find((x) => x.id === currentId);
      const enabled = !!currentId;
      ta.disabled = !enabled;
      ['#te-save', '#te-rename', '#te-del'].forEach((s) => ($(s).disabled = !enabled));
      $('#te-state').innerHTML = !enabled ? '' : dirty() ? '<span style="color:var(--banana)">● Unsaved changes</span>' : '<span style="color:var(--ok)">Saved</span>';
      $('#te-meta').textContent = d ? `Last saved ${date(d.updatedAt)}` : '';
      const words = text.trim() ? text.trim().split(/\s+/).length : 0;
      $('#te-count').textContent = enabled ? `${words} words · ${text.length} characters` : '';
      title(d ? `${d.name}${dirty() ? ' •' : ''}` : 'Text Editor');
    }

    async function guard(next) {
      if (dirty()) {
        const ok = await confirm({ title: 'Discard unsaved changes?', message: 'Your latest edits to this document have not been saved.', confirmLabel: 'Discard', danger: true });
        if (!ok) return;
      }
      next();
    }

    function openDoc(id) {
      const d = docs().find((x) => x.id === id);
      if (!d) return;
      currentId = id;
      text = d.text;
      saved = d.text;
      ta.value = text;
      renderList();
      renderState();
    }

    function save() {
      if (!currentId) return;
      const list = docs().map((d) => (d.id === currentId ? { ...d, text, updatedAt: new Date().toISOString() } : d));
      saveDocs(list);
      saved = text;
      renderState();
      notify({ title: 'Document saved', body: list.find((d) => d.id === currentId).name, icon: 'save', app: 'Text Editor' });
    }

    async function newDoc() {
      const name = await prompt({ title: 'New document', value: 'Untitled', confirmLabel: 'Create' });
      if (!name) return;
      const d = { id: `doc_${Date.now().toString(36)}`, name: name.trim().slice(0, 60), text: '', updatedAt: new Date().toISOString() };
      saveDocs([d, ...docs()]);
      openDoc(d.id);
    }

    async function rename() {
      const d = docs().find((x) => x.id === currentId);
      if (!d) return;
      const name = await prompt({ title: 'Rename document', value: d.name, confirmLabel: 'Rename' });
      if (!name) return;
      saveDocs(docs().map((x) => (x.id === currentId ? { ...x, name: name.trim().slice(0, 60) } : x)));
      renderList();
      renderState();
    }

    async function remove() {
      const d = docs().find((x) => x.id === currentId);
      if (!d) return;
      const ok = await confirm({ title: `Delete “${d.name}”?`, message: 'This document is removed from this browser. It cannot be recovered.', confirmLabel: 'Delete', danger: true });
      if (!ok) return;
      saveDocs(docs().filter((x) => x.id !== currentId));
      currentId = null;
      text = '';
      saved = '';
      ta.value = '';
      renderList();
      renderState();
    }

    ta.addEventListener('input', () => {
      text = ta.value;
      renderState();
    });
    $('#te-new').onclick = () => guard(newDoc);
    $('#te-save').onclick = save;
    $('#te-rename').onclick = rename;
    $('#te-del').onclick = remove;
    const onKey = (e) => {
      if (!body.closest('.win.focused')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save();
      }
    };
    document.addEventListener('keydown', onKey);

    // Open the most recent document when the app starts.
    const first = docs()[0];
    if (first) openDoc(first.id);
    else renderState();
    renderList();
    renderState();

    return {
      destroy() {
        document.removeEventListener('keydown', onKey);
      },
    };
  },
};
