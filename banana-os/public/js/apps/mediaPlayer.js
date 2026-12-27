// Media Player: plays audio and video files from the host file system through
// the backend (/api/media, with Range support so seeking works). Which formats
// play depends on the codecs of the browser that is showing Banana OS; when a
// file cannot be decoded the player says so instead of failing silently.
import { icon } from '../shell/icons.js';
import { api, checkBackend, status as backend } from '../core/api.js';
import { escapeHtml, bytes } from '../core/format.js';
import { read, write } from '../core/store.js';

const AUDIO = /\.(mp3|wav|ogg|oga|opus|flac|m4a|aac)$/i;
const VIDEO = /\.(mp4|m4v|webm|ogv|mov)$/i;
const isMedia = (name) => AUDIO.test(name) || VIDEO.test(name);
const isVideo = (name) => VIDEO.test(name);

export const app = {
  id: 'media',
  name: 'Media Player',
  icon: 'play',
  tone: 'purple',
  size: { w: 900, h: 560 },
  mount(ctx) {
    const { body, title, params } = ctx;
    title('Media Player');
    let folder = null;
    let parent = null;
    let files = [];
    let index = -1;
    let repeat = read('media.repeat', 'off');   // off | all | one
    let disposed = false;

    body.innerHTML = `
      <div class="app media" tabindex="-1">
        <aside class="app-sidebar media-list">
          <div class="media-folder">
            <button class="btn icon-only small" id="md-up" aria-label="Parent folder" title="Parent folder">${icon('up')}</button>
            <input class="field" id="md-path" aria-label="Folder" spellcheck="false" />
            <button class="btn small" id="md-go">Open</button>
          </div>
          <div class="media-items" id="md-items"></div>
        </aside>
        <section class="media-stage">
          <div class="media-screen" id="md-screen">
            <div class="media-art">${icon('play', 'icon xl')}</div>
          </div>
          <div class="media-now">
            <div class="media-title" id="md-title">Nothing playing</div>
            <div class="muted small" id="md-meta">Choose a file from the list.</div>
          </div>
          <div class="media-controls">
            <button class="btn icon-only" id="md-prev" aria-label="Previous">${icon('left')}</button>
            <button class="btn icon-only primary" id="md-play" aria-label="Play">${icon('play')}</button>
            <button class="btn icon-only" id="md-next" aria-label="Next">${icon('right')}</button>
            <span class="muted small" id="md-time">0:00 / 0:00</span>
            <input type="range" id="md-seek" min="0" max="1000" value="0" aria-label="Seek" />
            <button class="btn small ghost" id="md-repeat" title="Repeat"></button>
            <select class="field" id="md-rate" aria-label="Playback speed" style="height:30px">
              <option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="1.5">1.5×</option><option value="2">2×</option>
            </select>
          </div>
          <div class="media-notice" id="md-notice"></div>
        </section>
      </div>`;

    const $ = (sel) => body.querySelector(sel);
    const screen = $('#md-screen');
    let media = null;     // <audio> or <video>
    const playlistEl = $('#md-items');

    const fmtTime = (s) => {
      if (!Number.isFinite(s)) return '0:00';
      const m = Math.floor(s / 60);
      const sec = Math.floor(s % 60).toString().padStart(2, '0');
      return `${m}:${sec}`;
    };

    function setNotice(text = '', cls = '') {
      const el = $('#md-notice');
      el.textContent = text;
      el.className = `media-notice ${cls}`;
    }

    function renderRepeat() {
      const label = { off: 'Repeat off', all: 'Repeat all', one: 'Repeat one' }[repeat];
      $('#md-repeat').innerHTML = `${icon('refresh')}<span>${label}</span>`;
      $('#md-repeat').classList.toggle('on', repeat !== 'off');
    }

    function renderList() {
      if (!backend.online) {
        playlistEl.innerHTML = '<div class="muted media-empty">Needs the backend to read files.</div>';
        return;
      }
      if (!files.length) {
        playlistEl.innerHTML = '<div class="muted media-empty">No audio or video files in this folder.</div>';
        return;
      }
      playlistEl.innerHTML = files.map((f, i) => `
        <button class="media-item ${i === index ? 'on' : ''}" data-i="${i}">
          ${icon(isVideo(f.name) ? 'film' : 'music', 'icon')}
          <span class="media-item-name">${escapeHtml(f.name)}</span>
          <span class="muted small">${bytes(f.size)}</span>
        </button>`).join('');
      playlistEl.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => play(Number(b.dataset.i))));
    }

    async function openFolder(path) {
      if (!backend.online) return renderList();
      try {
        const res = await api.get(`/api/fs/list?path=${encodeURIComponent(path)}`);
        folder = res.path;
        parent = res.parent;
        $('#md-path').value = folder;
        files = res.entries.filter((e) => e.type !== 'dir' && isMedia(e.name));
        index = -1;
        write('media.folder', folder);
        renderList();
        setNotice(files.length ? '' : 'This folder has no audio or video files.', files.length ? '' : 'muted');
      } catch (err) {
        setNotice(err.message, 'err');
      }
    }

    function stopMedia() {
      if (!media) return;
      media.pause();
      media.removeAttribute('src');
      media.load();
      media.remove();
      media = null;
    }

    function play(i) {
      if (!files.length) return;
      if (i < 0 || i >= files.length) {
        if (repeat === 'all') i = i < 0 ? files.length - 1 : 0;
        else {
          stopMedia();
          index = -1;
          renderList();
          return;
        }
      }
      index = i;
      const f = files[i];
      stopMedia();
      const el = document.createElement(isVideo(f.name) ? 'video' : 'audio');
      el.preload = 'metadata';
      el.src = api.mediaUrl(f.path);
      el.playbackRate = Number($('#md-rate').value);
      el.addEventListener('timeupdate', updateTime);
      el.addEventListener('loadedmetadata', updateTime);
      el.addEventListener('play', () => setPlayIcon(true));
      el.addEventListener('pause', () => setPlayIcon(false));
      el.addEventListener('ended', () => {
        if (repeat === 'one') play(index);
        else play(index + 1);
      });
      el.addEventListener('error', () => {
        setNotice(`This browser cannot play “${f.name}”. The file may use a codec this browser does not support.`, 'err');
      });
      if (el.tagName === 'VIDEO') {
        el.className = 'media-video';
        el.controls = false;
        screen.innerHTML = '';
        screen.appendChild(el);
        el.addEventListener('click', () => toggle());
      } else {
        screen.innerHTML = `<div class="media-art">${icon('music', 'icon xl')}</div>`;
        screen.appendChild(el);
      }
      media = el;
      $('#md-title').textContent = f.name;
      $('#md-meta').textContent = `${isVideo(f.name) ? 'Video' : 'Audio'} · ${bytes(f.size)} · ${index + 1} of ${files.length}`;
      setNotice('');
      renderList();
      el.play().catch(() => setPlayIcon(false));
    }

    function toggle() {
      if (!media) return play(files.length ? 0 : -1);
      if (media.paused) media.play().catch(() => {});
      else media.pause();
    }

    function setPlayIcon(playing) {
      $('#md-play').innerHTML = icon(playing ? 'pause' : 'play');
      $('#md-play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
    }

    function updateTime() {
      if (!media) return;
      $('#md-time').textContent = `${fmtTime(media.currentTime)} / ${fmtTime(media.duration)}`;
      const seek = $('#md-seek');
      if (Number.isFinite(media.duration) && media.duration > 0) seek.value = String((media.currentTime / media.duration) * 1000);
    }

    $('#md-go').onclick = () => openFolder($('#md-path').value.trim());
    $('#md-path').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') openFolder($('#md-path').value.trim());
    });
    $('#md-up').onclick = () => parent && openFolder(parent);
    $('#md-play').onclick = toggle;
    $('#md-prev').onclick = () => play(index - 1 < 0 ? files.length - 1 : index - 1);
    $('#md-next').onclick = () => play(index + 1);
    $('#md-seek').addEventListener('input', (e) => {
      if (media && Number.isFinite(media.duration)) media.currentTime = (Number(e.target.value) / 1000) * media.duration;
    });
    $('#md-rate').addEventListener('change', (e) => {
      if (media) media.playbackRate = Number(e.target.value);
    });
    $('#md-repeat').onclick = () => {
      repeat = repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off';
      write('media.repeat', repeat);
      renderRepeat();
    };
    body.querySelector('.app').addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
      if (e.key === ' ') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'ArrowRight' && media) media.currentTime = Math.min(media.duration || 0, media.currentTime + 5);
      else if (e.key === 'ArrowLeft' && media) media.currentTime = Math.max(0, media.currentTime - 5);
    });

    renderRepeat();
    (async () => {
      await checkBackend();
      if (disposed) return;
      if (!backend.online) {
        setNotice('The Media Player needs the Banana OS backend to read your files. Start it with npm start.', 'err');
        renderList();
        return;
      }
      if (params?.file) {
        const dir = params.file.replace(/\/[^/]+$/, '');
        await openFolder(dir);
        index = files.findIndex((f) => f.path === params.file);
        if (index >= 0) play(index);
        return;
      }
      const saved = read('media.folder', null);
      if (saved) await openFolder(saved).catch(() => {});
      if (!folder) {
        const roots = await api.get('/api/fs/roots');
        const home = roots.roots[0]?.path;
        const music = home ? `${home}/Music` : null;
        await openFolder(music || home || '/');
      }
    })();

    return {
      destroy() {
        disposed = true;
        stopMedia();
      },
    };
  },
};
