// Screen capture helpers shared by the Screenshot Tool and Screen Recorder.
// Capture uses the browser's own permission prompt (getDisplayMedia): Banana OS
// never sees a screen it was not explicitly allowed to read.
export function captureSupport() {
  if (!window.isSecureContext) {
    return { supported: false, reason: 'Screen capture needs a secure connection (HTTPS or localhost). Open Banana OS over HTTPS to use it.' };
  }
  if (!navigator.mediaDevices?.getDisplayMedia) {
    return { supported: false, reason: 'This browser does not offer screen capture.' };
  }
  return { supported: true, reason: '' };
}

export async function requestDisplay({ audio = false } = {}) {
  return navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio });
}

/** Timestamped file name, e.g. banana-2026-12-27-14-05-09.png */
export function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
