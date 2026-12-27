// Modal dialogs for the whole shell: prompt(), confirm() and choose().
// Each returns a Promise, so callers read like straight-line code.
import { escapeHtml } from '../core/format.js';

function overlay(html) {
  return new Promise((resolve) => {
    const back = document.createElement('div');
    back.className = 'shell-modal-backdrop';
    back.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(back);
    const modal = back.querySelector('.modal');
    const done = (value) => {
      document.removeEventListener('keydown', onKey, true);
      back.remove();
      resolve(value);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        done(null);
      }
    };
    document.addEventListener('keydown', onKey, true);
    back.addEventListener('pointerdown', (e) => {
      if (e.target === back) done(null);
    });
    modal.querySelectorAll('[data-value]').forEach((b) => b.addEventListener('click', () => done(b.dataset.value)));
    const input = modal.querySelector('input.field');
    if (input) {
      setTimeout(() => input.focus(), 20);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') done(input.value);
      });
    }
    modal.querySelector('form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      done(input ? input.value : true);
    });
  });
}

export function prompt({ title, message = '', value = '', placeholder = '', confirmLabel = 'OK', type = 'text' }) {
  return overlay(`
    <form>
      <h3>${escapeHtml(title)}</h3>
      ${message ? `<p>${escapeHtml(message)}</p>` : ''}
      <input class="field" type="${type}" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" maxlength="255" autocomplete="off" />
      <div class="actions">
        <button type="button" class="btn ghost" data-value="">Cancel</button>
        <button type="submit" class="btn primary">${escapeHtml(confirmLabel)}</button>
      </div>
    </form>`).then((v) => (v === null || v === '' ? null : v));
}

export function confirm({ title, message = '', confirmLabel = 'Confirm', danger = false }) {
  return overlay(`
    <h3>${escapeHtml(title)}</h3>
    <p>${escapeHtml(message)}</p>
    <div class="actions">
      <button class="btn ghost" data-value="no">Cancel</button>
      <button class="btn ${danger ? 'danger' : 'primary'}" data-value="yes">${escapeHtml(confirmLabel)}</button>
    </div>`).then((v) => v === 'yes');
}

export function choose({ title, message = '', options }) {
  const list = options.map((o) => `<button class="btn" data-value="${escapeHtml(o.value)}" style="justify-content:flex-start">${escapeHtml(o.label)}</button>`).join('');
  return overlay(`
    <h3>${escapeHtml(title)}</h3>
    ${message ? `<p>${escapeHtml(message)}</p>` : ''}
    <div class="stack" style="max-height:320px;overflow:auto">${list}</div>
    <div class="actions"><button class="btn ghost" data-value="">Cancel</button></div>`).then((v) => (v ? v : null));
}
