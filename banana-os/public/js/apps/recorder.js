// Screen Recorder: records a screen or window that the user shares in the
// browser's dialog (MediaRecorder, WebM). The recording stays in memory until
// it is downloaded, so stop it and save before closing the window.
import { icon } from '../shell/icons.js';
import { captureSupport, requestDisplay, downloadBlob, stamp } from '../core/capture.js';
import { notify } from '../core/notify.js';

const MIME_CANDIDATES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

export const app = {
  id: 'recorder',
  name: 'Screen Recorder',
  icon: 'record',
  tone: 'purple',
  size: { w: 720, h: 500 },
  singleton: true,
  mount(ctx) {
    const { body, title } = ctx;
    title('Screen Recorder');
    const support = captureSupport();
    const mime = typeof MediaRecorder !== 'undefined' ? MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) : null;
    let stream = null;
    let recorder = null;
    let chunks = [];
    let startedAt = 0;
    let timer = 0;
    let result = null;   // { url, blob, name }
    let disposed = false;

    body.innerHTML = `
      <div class="app-content tool">
        <div class="tool-head">
          <div class="h1" style="font-size:20px">Screen Recorder</div>
          <div class="muted">Records the screen or window you share. Nothing is uploaded; you download the file.</div>
        </div>
        ${!support.supported ? `<div class="notice err">${support.reason}</div>` : ''}
        ${support.supported && !mime ? '<div class="notice err">This browser cannot record to WebM.</div>' : ''}
        <div class="rec-panel">
          <div class="rec-dot" id="rc-dot"></div>
          <div class="rec-time" id="rc-time">00:00</div>
          <div class="rec-buttons">
            <button class="btn primary" id="rc-start" ${support.supported && mime ? '' : 'disabled'}>${icon('record')}Start recording</button>
            <button class="btn danger" id="rc-stop" disabled>${icon('pause')}Stop</button>
          </div>
          <div class="muted small" id="rc-state">Ready.</div>
        </div>
        <div id="rc-result"></div>
      </div>`;
    const $ = (s) => body.querySelector(s);

    const fmt = (ms) => {
      const s = Math.floor(ms / 1000);
      return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    };

    function setRecording(on) {
      $('#rc-start').disabled = on || !support.supported;
      $('#rc-stop').disabled = !on;
      $('#rc-dot').classList.toggle('on', on);
    }

    async function start() {
      try {
        $('#rc-state').textContent = 'Choose what to share…';
        stream = await requestDisplay();
        chunks = [];
        recorder = new MediaRecorder(stream, { mimeType: mime });
        recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        recorder.onstop = finish;
        // The user can stop sharing from the browser's own bar: treat that as a stop.
        stream.getVideoTracks()[0].addEventListener('ended', () => stop());
        recorder.start(1000);
        startedAt = Date.now();
        timer = setInterval(() => {
          if (!disposed) $('#rc-time').textContent = fmt(Date.now() - startedAt);
        }, 500);
        setRecording(true);
        $('#rc-state').textContent = 'Recording…';
      } catch (err) {
        $('#rc-state').textContent = err.name === 'NotAllowedError' ? 'Recording cancelled.' : `Could not start: ${err.message}`;
        stream?.getTracks().forEach((t) => t.stop());
        stream = null;
      }
    }

    function stop() {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      setRecording(false);
    }

    function finish() {
      const blob = new Blob(chunks, { type: mime || 'video/webm' });
      chunks = [];
      if (!blob.size) {
        $('#rc-state').textContent = 'Nothing was recorded.';
        return;
      }
      const name = `banana-recording-${stamp()}.webm`;
      if (result) URL.revokeObjectURL(result.url);
      result = { url: URL.createObjectURL(blob), blob, name };
      $('#rc-state').textContent = `Recorded ${fmt(Date.now() - startedAt)}.`;
      $('#rc-result').innerHTML = `
        <div class="rec-result">
          <video controls src="${result.url}"></video>
          <div class="row"><span class="muted small">${name} · ${(blob.size / 1048576).toFixed(1)} MB</span><span class="grow"></span>
            <button class="btn primary" id="rc-save">${icon('download')}Download</button></div>
        </div>`;
      $('#rc-save').onclick = () => downloadBlob(result.blob, result.name);
      notify({ title: 'Recording ready', body: name, icon: 'record', app: 'Screen Recorder' });
    }

    $('#rc-start').onclick = start;
    $('#rc-stop').onclick = stop;

    return {
      destroy() {
        disposed = true;
        clearInterval(timer);
        if (recorder && recorder.state !== 'inactive') {
          recorder.onstop = null;
          recorder.stop();
        }
        stream?.getTracks().forEach((t) => t.stop());
        if (result) URL.revokeObjectURL(result.url);
      },
    };
  },
};
