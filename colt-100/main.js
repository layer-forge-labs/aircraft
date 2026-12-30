// Switches between the two models. Each one loads the first time it is opened.
function progress(id, part, bytes) {
  const w = document.getElementById(id + '-wait');
  if (!w) return;
  w.querySelector('progress').value = part;
  w.querySelector('span').textContent = 'Loading the ' + id + '… ' + (bytes / 1e6).toFixed(1) + ' MB';
}
function failed(id, e) {
  console.error(e);
  const w = document.getElementById(id + '-wait');
  w.hidden = false;
  w.querySelector('progress').hidden = true;
  w.querySelector('span').textContent = 'The 3D model did not load. Reload the page to try again. (' + e.message + ')';
}
async function loadModel(url, onBytes) {
  const r = await fetch(url);
  if (!r.ok) throw Error(url + ' ' + r.status);
  const parts = [], reader = r.body.getReader();
  let n = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    parts.push(value);
    onBytes(n += value.length);
  }
  return new THREE.GLTFLoader().parseAsync(await new Blob(parts).arrayBuffer(), url.slice(0, url.lastIndexOf('/') + 1));
}
{
  const start = {aircraft: startAircraft, panel: startPanel}, begun = {};
  const show = () => {
    const mode = location.hash === '#panel' ? 'panel' : 'aircraft';
    for (const e of document.querySelectorAll('[data-mode]')) e.hidden = e.dataset.mode !== mode;
    for (const m in start) {
      const a = document.getElementById('m-' + m);
      if (m === mode) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    if (begun[mode]) return;
    begun[mode] = true;
    try { if (!window.THREE) throw Error('3D library missing'); start[mode](); } catch (e) { failed(mode, e); }
  };
  addEventListener('hashchange', show);
  show();
}
