// Screenshot Tool: captures one frame of a screen or window the user picks in
// the browser's sharing dialog, shows a preview and downloads a PNG.
import { icon } from '../shell/icons.js';
import { captureSupport, requestDisplay, downloadBlob, stamp } from '../core/capture.js';
import { notify } from '../core/notify.js';
import { escapeHtml } from '../core/format.js';

export const app = {
  id: 'screenshot',
  name: 'Screenshot Tool',
  icon: 'camera',
  tone: 'graphite',
  size: { w: 720, h: 500 },
  mount(ctx) {
    const { body, title } = ctx;
    title('Screenshot Tool');
    const support = captureSupport();
    const shots = [];
    let disposed = false;

    body.innerHTML = `
      <div class="app-content tool">
        <div class="tool-head">
          <div class="h1" style="font-size:20px">Screenshot</div>
          <div class="muted">Pick a screen or window in the sharing dialog. The capture is saved as a PNG download.</div>
        </div>
        ${support.supported ? '' : `<div class="notice err">${escapeHtml(support.reason)}</div>`}
        <div class="tool-row">
          <label class="field-label">Delay
            <select class="field" id="ss-delay" aria-label="Delay">
              <option value="0">None</option><option value="3">3 seconds</option><option value="5">5 seconds</option>
            </select>
          </label>
          <button class="btn primary" id="ss-take" ${support.supported ? '' : 'disabled'}>${icon('camera')}Capture</button>
          <span class="muted small" id="ss-state"></span>
        </div>
        <div class="tool-gallery" id="ss-gallery"><div class="muted">No captures yet in this session.</div></div>
      </div>`;
    const $ = (s) => body.querySelector(s);
    const state = (t) => { $('#ss-state').textContent = t; };

    async function take() {
      const delay = Number($('#ss-delay').value);
      let stream = null;
      try {
        if (delay) {
          for (let s = delay; s > 0; s--) {
            state(`Capturing in ${s}…`);
            await new Promise((r) => setTimeout(r, 1000));
            if (disposed) return;
          }
        }
        state('Choose what to share…');
        stream = await requestDisplay();
        const track = stream.getVideoTracks()[0];
        const video = document.createElement('video');
        video.muted = true;
        video.srcObject = stream;
        await video.play();
        // Wait for the first decoded frame so the image is not blank.
        await new Promise((r) => {
          if (video.videoWidth) return r();
          video.onloadeddata = () => r();
        });
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d').drawImage(video, 0, 0);
        track.stop();
        const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
        const name = `banana-${stamp()}.png`;
        shots.unshift({ name, url: URL.createObjectURL(blob), blob });
        if (shots.length > 12) URL.revokeObjectURL(shots.pop().url);
        downloadBlob(blob, name);
        notify({ title: 'Screenshot saved', body: name, icon: 'camera', app: 'Screenshot Tool' });
        state('Captured.');
        renderGallery();
      } catch (err) {
        state(err.name === 'NotAllowedError' ? 'Capture cancelled.' : `Capture failed: ${err.message}`);
      } finally {
        stream?.getTracks().forEach((t) => t.stop());
      }
    }

    function renderGallery() {
      if (!shots.length) {
        $('#ss-gallery').innerHTML = '<div class="muted">No captures yet in this session.</div>';
        return;
      }
      $('#ss-gallery').innerHTML = shots.map((s, i) => `
        <figure class="shot">
          <img src="${s.url}" alt="${escapeHtml(s.name)}" />
          <figcaption><span>${escapeHtml(s.name)}</span>
            <button class="btn small ghost" data-i="${i}">${icon('download')}Save again</button></figcaption>
        </figure>`).join('');
      $('#ss-gallery').querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => {
        const s = shots[Number(b.dataset.i)];
        downloadBlob(s.blob, s.name);
      }));
    }

    $('#ss-take').onclick = take;
    return {
      destroy() {
        disposed = true;
        shots.forEach((s) => URL.revokeObjectURL(s.url));
      },
    };
  },
};
