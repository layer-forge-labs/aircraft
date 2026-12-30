// The flight simulator aircraft: look from outside or from the pilot's seat, open the doors and the cowling, tap a part.
// Data in aircraft/: made from the simulator model by flight-sim/tools/make_model.py. Units: meters, nose along +Z, left wing on +X.
function startAircraft() {
  const $ = id => document.getElementById(id), view = $('aircraft-view');
  const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true, logarithmicDepthBuffer: true}), canvas = renderer.domElement;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '3D view of the Colt 100. Drag or use the arrow keys to turn, scroll or use plus and minus to zoom.');
  view.prepend(canvas);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, 0.02, 200), orbit = new THREE.OrbitControls(camera, canvas);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new THREE.RoomEnvironment(), 0.04).texture;
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(4, 8, 5);
  scene.add(sun);
  orbit.minDistance = 1;
  orbit.maxDistance = 40;
  const eye = new THREE.Vector3(0.262, 0.326, -0.219); // eye of the person in the left seat; the right seat mirrors it
  let inside = false, yaw = 0, pitch = -0.16, touched = false, dirty = true;
  const redraw = () => { dirty = true; };
  orbit.addEventListener('change', redraw);
  orbit.addEventListener('start', () => { touched = true; });

  const frame = () => {
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = inside ? 70 : 35;
    if (!inside && !touched) {
      const d = Math.max(10.7, 17.5 / Math.max(0.55, camera.aspect));
      orbit.target.set(0, 0.1, -0.6);
      camera.position.set(0.6 * d, 0.3 * d, 0.75 * d);
    }
    camera.updateProjectionMatrix();
    if (!inside) orbit.update();
    redraw();
  };
  const sizes = new ResizeObserver(frame);
  sizes.observe(view);
  const setView = (v, right = false) => {
    inside = v;
    eye.x = right ? -0.262 : 0.262;
    orbit.enabled = !v;
    touched = false;
    yaw = 0; pitch = -0.16;
    $('a-out').setAttribute('aria-pressed', !v);
    $('a-in').setAttribute('aria-pressed', v && !right);
    $('a-right').setAttribute('aria-pressed', v && right);
    $('a-sit').textContent = v ? 'Go back outside' : 'Sit inside the cockpit';
    $('aircraft-info').replaceChildren(Object.assign(document.createElement('h2'), {textContent: v ? (right ? 'Right seat' : 'Left seat') : 'Tap any part'}), Object.assign(document.createElement('p'), {className: 'soft', textContent: v ? 'Drag to look around, scroll or pinch to zoom. Tap a part for its name.' : 'The Colt 100 as it flies in Microsoft Flight Simulator 2024. Drag to turn, scroll or pinch to zoom.'}));
    frame();
  };
  $('a-out').onclick = () => setView(false);
  $('a-in').onclick = () => setView(true);
  $('a-right').onclick = () => setView(true, true);
  $('a-sit').onclick = () => setView(!inside);

  const zoom = step => {
    if (inside) { camera.fov = Math.min(85, Math.max(12, camera.fov * step)); camera.updateProjectionMatrix(); }
    else {
      const d = camera.position.clone().sub(orbit.target);
      camera.position.copy(orbit.target).add(d.setLength(Math.min(40, Math.max(1, d.length() * step))));
      orbit.update();
    }
    redraw();
  };
  const turn = (x, y) => {
    if (inside) { yaw += x; pitch = Math.min(1.4, Math.max(-1.4, pitch + y)); }
    else {
      touched = true;
      const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
      s.theta += x; s.phi += y; s.makeSafe();
      camera.position.setFromSpherical(s).add(orbit.target);
      orbit.update();
    }
    redraw();
  };
  canvas.addEventListener('wheel', e => { if (inside) { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); } }, {passive: false});
  canvas.addEventListener('keydown', e => {
    const move = {ArrowLeft: [0.1, 0], ArrowRight: [-0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1]}[e.key];
    if (move) { e.preventDefault(); turn(...move); }
    else if (e.key === '+' || e.key === '=') zoom(0.9);
    else if (e.key === '-') zoom(1.1);
  });

  // In the seat: one finger or the mouse looks around, two fingers zoom. A tap picks a part.
  const fingers = new Map();
  let moved = 0, gap = 0;
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  canvas.addEventListener('pointerdown', e => {
    moved = fingers.size ? 99 : 0;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    canvas.setPointerCapture(e.pointerId);
    if (fingers.size === 2) gap = spread();
  });
  canvas.addEventListener('pointermove', e => {
    const last = fingers.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last[0], dy = e.clientY - last[1];
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    moved += Math.abs(dx) + Math.abs(dy);
    if (!inside) return;
    if (fingers.size === 1) { const k = camera.fov / 57.3 / view.clientHeight; turn(dx * k, dy * k); }
    else if (fingers.size === 2) { const now = spread(); if (gap && now) zoom(gap / now); gap = now; }
  });
  canvas.addEventListener('pointercancel', e => fingers.delete(e.pointerId));
  canvas.addEventListener('pointerup', e => { fingers.delete(e.pointerId); if (moved < 6 && e.button === 0) pick(e); });

  const names = {AIRFRAME: 'Airframe', GLASS: 'Cabin windows', WINDOWS_INT: 'Cabin windows', COCKPIT: 'Cockpit interior', DOOR_L: 'Left door', DOOR_R: 'Right door', DOOR_PANEL_L: 'Left door, inside', DOOR_PANEL_R: 'Right door, inside', COWL_UPPER: 'Upper cowling', COWL_LOWER: 'Lower cowling'};
  const pretty = n => names[n] || (n[0] + n.slice(1).toLowerCase()).replace(/_l\b/, ' left').replace(/_r\b/, ' right').replace(/_/g, ' ').replace(/^(Gma|Gtn|G3x|Ap|Cb)\b/, x => ({Gma: 'GMA', Gtn: 'GTN', G3x: 'G3X', Ap: 'Autopilot', Cb: 'Breaker'})[x]);
  let mark = null;
  const pick = e => {
    const b = canvas.getBoundingClientRect(), ray = new THREE.Raycaster(), info = $('aircraft-info');
    ray.setFromCamera({x: (e.clientX - b.left) / b.width * 2 - 1, y: 1 - (e.clientY - b.top) / b.height * 2}, camera);
    const hit = ray.intersectObjects(scene.children, true).find(h => h.object.isMesh && !h.object.material.transparent);
    if (mark) { scene.remove(mark); mark = null; }
    const h = document.createElement('h2'), p = document.createElement('p');
    p.className = 'soft';
    if (hit) {
      let o = hit.object;
      while (o.parent && !o.userData.part) o = o.parent;
      h.textContent = pretty(o.userData.part || 'Part');
      p.textContent = 'Name in the simulator model: ' + (o.userData.part || 'none') + ', surface ' + hit.object.material.name + '.';
      mark = new THREE.BoxHelper(o, 0xe8502f);
      scene.add(mark);
    } else { h.textContent = 'Tap any part'; p.textContent = 'Drag to turn, scroll or pinch to zoom.'; }
    info.replaceChildren(h, p);
    redraw();
  };

  const mixers = [], moving = [];
  const flap = (id, clips) => {
    const parts = mixers.flatMap(({mixer, animations}) => animations.filter(a => clips.includes(a.name)).map(a => {
      const action = mixer.clipAction(a);
      action.setLoop(THREE.LoopOnce);
      action.clampWhenFinished = true;
      action.play();
      action.paused = true;
      return {action, length: a.duration};
    }));
    const m = {at: 0, goal: 0, pose() { for (const p of parts) p.action.time = p.length * m.at; for (const x of mixers) x.mixer.update(0); if (mark) mark.update(); redraw(); }};
    moving.push(m);
    const set = () => { m.goal = $(id).checked ? 1 : 0; if (matchMedia('(prefers-reduced-motion: reduce)').matches) { m.at = m.goal; m.pose(); } };
    $(id).onchange = set;
    set();
  };

  const got = [0, 0];
  const load = (name, i) => loadModel('aircraft/' + name, n => { got[i] = n; progress('aircraft', (got[0] + got[1]) / 12109184, got[0] + got[1]); });
  Promise.all(['outside.glb', 'cockpit.glb'].map(load)).then(models => {
    for (const {scene: model, animations, parser} of models) {
      for (const [o, ref] of parser.associations) if (ref && ref.nodes !== undefined && o.isObject3D) o.userData.part = parser.json.nodes[ref.nodes].name;
      model.traverse(o => {
        if (!o.isMesh) return;
        const m = o.material;
        if (m.normalMap) m.normalScale.y = -Math.abs(m.normalScale.y); // DirectX normal maps
        if (['tint', 'glass', 'window_interior'].includes(m.name)) { m.color.set(0xbfd9e8); m.opacity = 0.12; m.roughness = 0.05; m.transparent = true; }
        if (/_Display|_LED_|LANE_LAMP|LANE_TIP|PANEL_STRIP/.test(m.name)) m.emissive.set(0); // powered off
        if (m.transparent) m.depthWrite = false;
      });
      scene.add(model);
      mixers.push({mixer: new THREE.AnimationMixer(model), animations});
    }
    flap('doors', ['door_l', 'door_r', 'door_panel_l', 'door_panel_r']);
    flap('cowl', ['cowl_upper', 'cowl_lower']);
    $('aircraft-wait').hidden = true;
    document.body.dataset.aircraft = models.length;
    redraw();
  }).catch(e => failed('aircraft', e));
  setView(false);

  let last = 0;
  const loop = now => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (view.hidden) return;
    for (const m of moving) if (m.at !== m.goal) { m.at = m.goal > m.at ? Math.min(1, m.at + dt / 0.6) : Math.max(0, m.at - dt / 0.6); m.pose(); }
    if (!dirty) return;
    dirty = false;
    if (inside) {
      camera.position.copy(eye);
      camera.lookAt(eye.x + Math.sin(yaw) * Math.cos(pitch), eye.y + Math.sin(pitch), eye.z + Math.cos(yaw) * Math.cos(pitch));
    }
    renderer.render(scene, camera);
  };
  requestAnimationFrame(loop);
}
