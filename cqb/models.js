CQB.models = (() => {
// Ballistic shields, first person and carried.
const { SHIELDS } = CQB.weapons;
const M = (color, rough = 0.6, metal = 0.3, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const MAT = {
  black: M(0x2a2c30, 0.5, 0.45),
  dark: M(0x3a3d42, 0.45, 0.5),
  polymer: M(0x2e3033, 0.7, 0.1),
  steel: M(0x3a3c40, 0.35, 0.8),
  glove: M(0x18191b, 0.9, 0),
  sleeve: M(0x232f45, 0.95, 0),
  lens: M(0x223344, 0.1, 0.2, { transparent: true, opacity: 0.35 }),
  red: new THREE.MeshBasicMaterial({ color: 0xff2020 }),
  white: new THREE.MeshBasicMaterial({ color: 0xf0f0f0 }),
  tritium: new THREE.MeshBasicMaterial({ color: 0x9aff7a }),
};

function box(w, h, d, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}
// ---------- Ballistic shields ----------
// Rectangular hand-held shield (Vant-VM style) with an armoured-glass viewport. Local frame: faces -z,
// bottom edge at y=0, centred on x. `winY` is the viewport centre height.
function makeShield(kind) {
  const s = SHIELDS[kind];
  const { w, h } = s, [ww, wh] = s.win, r = 0.06;
  const winX = 0.04, winY = h - 0.13 - wh / 2;
  const rr = (path, x0, y0, x1, y1, rad) => {
    path.moveTo(x0 + rad, y0); path.lineTo(x1 - rad, y0); path.quadraticCurveTo(x1, y0, x1, y0 + rad);
    path.lineTo(x1, y1 - rad); path.quadraticCurveTo(x1, y1, x1 - rad, y1); path.lineTo(x0 + rad, y1);
    path.quadraticCurveTo(x0, y1, x0, y1 - rad); path.lineTo(x0, y0 + rad); path.quadraticCurveTo(x0, y0, x0 + rad, y0);
  };
  const shape = new THREE.Shape();
  rr(shape, -w / 2, 0, w / 2, h, r);
  const hole = new THREE.Path();
  rr(hole, winX - ww / 2, winY - wh / 2, winX + ww / 2, winY + wh / 2, 0.015);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.024, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 5 });
  geo.translate(0, 0, -0.012);
  const group = new THREE.Group();
  const shell = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: shieldTexture(kind === 'vant' ? '#3a4034' : '#26282b'), roughness: 0.78, metalness: 0.15 }));
  shell.castShadow = true;
  group.add(shell);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.02, wh + 0.02, 0.03), new THREE.MeshStandardMaterial({ color: 0x9fb4b8, transparent: true, opacity: 0.18, roughness: 0.04, metalness: 0.3, depthWrite: false }));
  glass.position.set(winX, winY, 0);
  group.add(glass);
  // Forearm brace and grip on the back.
  box(0.03, 0.18, 0.05, MAT.black, -0.02, h * 0.42, 0.04, group);
  box(0.12, 0.03, 0.06, MAT.black, -0.02, h * 0.55, 0.045, group);
  // Front marking.
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#e8e4d8'; x.font = '700 46px "Barlow Condensed", Arial Narrow, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('POLICE', 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, w * 0.175), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
  label.rotation.y = Math.PI;
  label.position.set(0, h * 0.5, -0.021);
  group.add(label);
  // Shield light on the top edge, the way Russian assault teams mount theirs.
  const light = new THREE.Group();
  light.position.set(-w / 2 + 0.09, h + 0.018, -0.02);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.11, 12).rotateX(Math.PI / 2), MAT.black);
  light.add(body);
  box(0.03, 0.012, 0.05, MAT.black, 0, -0.016, 0.01, light);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.016, 12), MAT.white.clone());
  lens.rotation.y = Math.PI;
  lens.position.z = -0.056;
  light.add(lens);
  group.add(light);
  return { group, winX, winY, w, h, lightLens: lens, lightPos: light.position.clone() };
}

// Worn paint: speckle, scuffs, scratches through to bare steel. UVs are in metres, so one tile covers the shield.
const _shieldTex = {};
function shieldTexture(base) {
  if (_shieldTex[base]) return _shieldTex[base];
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const v = Math.random() < 0.5 ? 0 : 255; x.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.06})`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  for (let i = 0; i < 14; i++) {
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 20 + Math.random() * 30);
    g.addColorStop(0, 'rgba(0,0,0,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.save(); x.translate(Math.random() * 256, Math.random() * 256); x.fillStyle = g; x.fillRect(-50, -50, 100, 100); x.restore();
  }
  x.lineCap = 'round';
  for (let i = 0; i < 40; i++) {
    const sx = Math.random() * 256, sy = Math.random() * 256, a = Math.random() * 6.28, l = 4 + Math.random() * 24;
    x.strokeStyle = `rgba(150,150,140,${0.06 + Math.random() * 0.16})`; x.lineWidth = 0.5 + Math.random() * 0.7;
    x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + Math.cos(a) * l, sy + Math.sin(a) * l); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (_shieldTex[base] = t);
}
return { makeShield };
})();
