// Furniture and fittings, built from textured boxes. Each prop hands its parts to `add(material, geometry)`,
// so a whole building merges into one draw per surface.
CQB.props = (() => {
  // Box with texture coordinates in metres, so planks and steel keep their scale.
  function boxGeo(w, h, d, x = 0, y = 0, z = 0, scale = 1) {
    const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv
    for (let i = 0; i < p.count; i++) {
      const a = Math.abs(n.getX(i)) > 0.5, b = Math.abs(n.getY(i)) > 0.5
      const u = a ? p.getZ(i) : p.getX(i), v = b ? p.getZ(i) : p.getY(i)
      uv.setXY(i, (d > w * 1.6 && b ? v : u) / scale, (d > w * 1.6 && b ? u : v) / scale)
    }
    return g.translate(x, y, z)
  }
  const cyl = (r, h, x, y, z, seg = 16, r2 = r) => new THREE.CylinderGeometry(r2, r, h, seg).translate(x, y, z)
  const hue = (a) => a[Math.floor(Math.random() * a.length)]

  // L = length along x, D = depth along z, H = height.
  const MAKE = {
    dining_table(p, L, D, H) {
      p('wood', boxGeo(L * 0.94, 0.05, D * 0.9, 0, H - 0.03, 0))
      p('wood', boxGeo(L * 0.84, 0.08, 0.03, 0, H - 0.1, D * 0.38)); p('wood', boxGeo(L * 0.84, 0.08, 0.03, 0, H - 0.1, -D * 0.38))
      for (const s of [-1, 1]) for (const t of [-1, 1]) p('wood', boxGeo(0.07, H - 0.05, 0.07, s * L * 0.42, (H - 0.05) / 2, t * D * 0.39))
    },
    dining_chair_02(p) {
      p('wood', boxGeo(0.42, 0.035, 0.4, 0, 0.45, 0))
      for (const s of [-1, 1]) { p('wood', boxGeo(0.035, 0.95, 0.035, s * 0.18, 0.475, -0.18)); p('wood', boxGeo(0.035, 0.45, 0.035, s * 0.18, 0.225, 0.17)) }
      for (let i = 0; i < 3; i++) p('wood', boxGeo(0.34, 0.05, 0.02, 0, 0.62 + i * 0.13, -0.18))
    },
    metal_office_desk(p, L, D, H) {
      p('wood', boxGeo(L * 0.92, 0.04, 0.76, 0, H - 0.02, 0))
      for (const s of [-1, 1]) { p('grey', boxGeo(0.44, H - 0.06, 0.68, s * L * 0.32, (H - 0.06) / 2, 0)); for (let i = 0; i < 3; i++) { p('dark', boxGeo(0.4, 0.012, 0.01, s * L * 0.32, 0.14 + i * 0.22, 0.345)); p('steel', boxGeo(0.12, 0.02, 0.02, s * L * 0.32, 0.24 + i * 0.22, 0.352)) } }
      p('dark', boxGeo(0.5, 0.31, 0.03, 0.1, H + 0.27, -0.12)); p('dark', boxGeo(0.05, 0.14, 0.05, 0.1, H + 0.06, -0.14)); p('dark', boxGeo(0.42, 0.02, 0.15, 0.1, H + 0.01, 0.14))
    },
    modern_arm_chair_01(p) { p('dark', boxGeo(0.5, 0.09, 0.5, 0, 0.47, 0)); p('dark', boxGeo(0.48, 0.55, 0.07, 0, 0.8, -0.24)); p('steel', cyl(0.03, 0.4, 0, 0.24, 0)); for (let i = 0; i < 5; i++) p('steel', boxGeo(0.3, 0.03, 0.04, 0.15, 0.05, 0).rotateY(i * 1.257)) },
    wooden_bookshelf_worn(p, L, D, H) {
      for (const s of [-1, 1]) p('wood', boxGeo(0.04, H, 0.36, s * L * 0.46, H / 2, -0.2))
      p('wood', boxGeo(L * 0.92, H, 0.02, 0, H / 2, -0.38))
      for (let i = 0; i < 6; i++) {
        const y = 0.06 + i * (H - 0.09) / 5
        p('wood', boxGeo(L * 0.92, 0.035, 0.35, 0, y, -0.2))
        if (i < 5) for (let x = -L * 0.42; x < L * 0.4; ) { const w = 0.03 + Math.random() * 0.04, h = 0.19 + Math.random() * 0.1; if (Math.random() < 0.86) p(hue(['red', 'grey', 'olive', 'sand', 'blue']), boxGeo(w * 0.92, h, 0.2, x + w / 2, y + 0.02 + h / 2, -0.2)); x += w }
      }
    },
    drawer_cabinet(p, L, D, H) { p('grey', boxGeo(L * 0.9, H, 0.5, 0, H / 2, -0.2)); for (let j = 0; j < L; j++) for (let i = 0; i < 4; i++) { const x = (j - (L - 1) / 2) * 0.9; p('dark', boxGeo(0.8, 0.01, 0.01, x, 0.06 + i * H * 0.24, 0.052)); p('steel', boxGeo(0.16, 0.025, 0.025, x, 0.2 + i * H * 0.24, 0.06)) } },
    painted_wooden_cabinet(p, L, D, H) { p('wood', boxGeo(L * 0.92, H, 0.52, 0, H / 2, -0.2)); p('wood', boxGeo(L * 0.96, 0.035, 0.58, 0, H + 0.01, -0.18)); for (const s of [-1, 1]) { p('sand', boxGeo(L * 0.42, H * 0.82, 0.018, s * L * 0.22, H * 0.5, 0.068)); p('steel', cyl(0.014, 0.03, s * 0.05, H * 0.55, 0.09, 8)) } },
    modern_wooden_cabinet(p, L, D, H) { p('wood', boxGeo(L * 0.92, H - 0.12, 0.46, 0, H / 2 + 0.05, -0.2)); for (const s of [-1, 1]) p('dark', boxGeo(0.05, 0.12, 0.4, s * L * 0.4, 0.06, -0.2)); if (L > 1.5) { p('dark', boxGeo(1.25, 0.72, 0.035, 0, H + 0.42, -0.26)); p('dark', boxGeo(0.4, 0.05, 0.2, 0, H + 0.02, -0.26)) } },
    CoffeeTable_01(p, L, D, H) { p('wood', boxGeo(L * 0.86, 0.05, 0.62, 0, H - 0.03, 0)); p('wood', boxGeo(L * 0.76, 0.025, 0.5, 0, 0.15, 0)); for (const s of [-1, 1]) for (const t of [-1, 1]) p('dark', boxGeo(0.045, H - 0.05, 0.045, s * L * 0.38, (H - 0.05) / 2, t * 0.26)) },
    Sofa_01(p, L, D, H) { p('sofa', boxGeo(L * 0.98, 0.24, 0.8, 0, 0.22, 0)); p('sofa', boxGeo(L * 0.98, H - 0.1, 0.2, 0, H / 2 + 0.05, -0.32)); for (const s of [-1, 1]) { p('sofa', boxGeo(0.18, 0.58, 0.82, s * L * 0.44, 0.34, 0)); p('sofaLight', boxGeo(L * 0.38, 0.15, 0.56, s * L * 0.2, 0.42, 0.06)); p('sofaLight', boxGeo(L * 0.37, 0.34, 0.14, s * L * 0.2, 0.63, -0.18).rotateX(-0.05)) } },
    ArmChair_01(p) { p('sofa', boxGeo(0.82, 0.3, 0.74, 0, 0.27, 0)); p('sofa', boxGeo(0.82, 0.74, 0.17, 0, 0.62, -0.32)); for (const s of [-1, 1]) p('sofa', boxGeo(0.15, 0.34, 0.74, s * 0.36, 0.52, 0)); p('sofaLight', boxGeo(0.54, 0.12, 0.54, 0, 0.47, 0.05)) },
    GothicBed_01(p) { p('wood', boxGeo(1.7, 0.22, 2.04, 0, 0.24, 0)); p('sheet', boxGeo(1.6, 0.2, 1.94, 0, 0.44, 0.02)); p('blue', boxGeo(1.66, 0.08, 1.3, 0, 0.55, 0.32)); p('wood', boxGeo(1.78, 1.12, 0.07, 0, 0.56, -1.0)); p('wood', boxGeo(1.78, 0.6, 0.06, 0, 0.3, 1.0)); for (const s of [-1, 1]) p('sheet', boxGeo(0.62, 0.13, 0.38, s * 0.38, 0.59, -0.68)) },
    ClassicNightstand_01(p, L, D, H) { p('wood', boxGeo(0.5, H, 0.42, 0, H / 2, -0.15)); p('sand', boxGeo(0.42, 0.2, 0.012, 0, H * 0.7, 0.066)); p('steel', cyl(0.06, 0.02, 0, H + 0.01, -0.15)); p('steel', cyl(0.012, 0.24, 0, H + 0.13, -0.15, 8)); p('sheet', cyl(0.13, 0.18, 0, H + 0.32, -0.15, 18, 0.09)) },
    steel_frame_shelves_02(p, L, D, H) { for (const s of [-1, 1]) for (const t of [-1, 1]) p('steel', boxGeo(0.035, H, 0.035, s * 0.44, H / 2, t * 0.26)); for (let i = 0; i < 5; i++) { const y = 0.1 + i * 0.49; p('steel', boxGeo(0.9, 0.025, 0.55, 0, y, 0)); if (i < 4) for (const s of [-0.24, 0.2]) if (Math.random() < 0.8) { const h = 0.18 + Math.random() * 0.16; p(hue(['card', 'card', 'olive', 'red', 'grey']), boxGeo(0.3 + Math.random() * 0.08, h, 0.36, s, y + 0.015 + h / 2, 0)) } } },
    cardboard_box_01(p) { p('card', boxGeo(0.44, 0.34, 0.34, 0, 0.17, 0)); p('sand', boxGeo(0.45, 0.005, 0.06, 0, 0.342, 0)) },
    trashbag(p) { const g = new THREE.SphereGeometry(0.27, 14, 10), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const n = 1 + 0.13 * Math.sin(a.getX(i) * 31) * Math.cos(a.getZ(i) * 27); a.setXYZ(i, a.getX(i) * n, a.getY(i) * n * 0.86, a.getZ(i) * n) } g.computeVertexNormals(); p('dark', g.translate(0, 0.22, 0)) },
    wooden_crate_02(p, L, D, H, stack = 1) { for (let k = 0; k < stack; k++) { const y = k * 0.92; p('planks', boxGeo(0.86, 0.88, 0.86, 0, y + 0.45, 0)); for (const s of [-1, 1]) for (const t of [-1, 1]) { p('wood', boxGeo(0.09, 0.92, 0.03, s * 0.4, y + 0.46, t * 0.44)); p('wood', boxGeo(0.9, 0.09, 0.03, 0, y + 0.46 + s * 0.41, t * 0.44)); p('wood', boxGeo(0.03, 0.09, 0.9, t * 0.44, y + 0.46 + s * 0.41, 0)) } } },
    wooden_military_crate(p, L, D, H) { for (const y of [0, H / 2]) { p('olivePaint', boxGeo(L * 0.92, H / 2 - 0.02, 0.6, 0, y + H / 4, 0)); for (const s of [-1, 1]) { p('steel', boxGeo(0.04, H / 2 - 0.01, 0.62, s * L * 0.34, y + H / 4, 0)); p('sand', boxGeo(0.02, 0.05, 0.22, s * L * 0.47, y + H / 4, 0)) } p('sand', boxGeo(0.5, 0.07, 0.006, 0, y + H / 4, 0.302)) } },
    Barrel_01(p, L, D, H) { const c = hue(['red', 'blue', 'olivePaint']); p(c, cyl(0.29, H, 0, H / 2, 0, 22)); for (const y of [0.02, H * 0.34, H * 0.66, H - 0.01]) p(c, cyl(0.305, 0.025, 0, y, 0, 22)); p('steel', cyl(0.035, 0.02, 0.14, H + 0.01, 0.08, 10)) },
    tool_cart(p, L, D, H) { p('red', boxGeo(0.7, H - 0.16, 0.45, 0, H / 2 + 0.05, 0)); for (let i = 0; i < 5; i++) p('dark', boxGeo(0.62, 0.012, 0.01, 0, 0.24 + i * 0.14, 0.228)); for (const s of [-1, 1]) for (const t of [-1, 1]) p('dark', cyl(0.055, 0.04, s * 0.28, 0.06, t * 0.17, 12)); p('steel', boxGeo(0.66, 0.02, 0.41, 0, H, 0)) },
    planter_box_01(p, L = 1.2) { p('planks', boxGeo(L * 0.95, 0.42, 0.42, 0, 0.21, 0)); for (let i = 0; i < 26; i++) p('leaf', boxGeo(0.02, 0.24 + Math.random() * 0.2, 0.05, 0, 0.1, 0).rotateZ((Math.random() - 0.5) * 1.1).rotateY(Math.random() * 6).translate((Math.random() - 0.5) * L * 0.8, 0.44, (Math.random() - 0.5) * 0.28)) },
    street_lamp_01(p) { p('dark', cyl(0.06, 3.7, 0, 1.85, 0, 12, 0.045)); p('dark', cyl(0.12, 0.3, 0, 0.15, 0, 12)); p('dark', boxGeo(0.07, 0.06, 0.7, 0, 3.68, 0.3)); p('dark', boxGeo(0.2, 0.08, 0.36, 0, 3.66, 0.62)); p('lamp', boxGeo(0.15, 0.015, 0.28, 0, 3.61, 0.62)) },
    covered_car(p) {
      const g = new THREE.BoxGeometry(1.9, 1.25, 4.6, 10, 8, 20), a = g.attributes.position
      for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i) + 0.625, z = a.getZ(i); const roof = 0.82 + 0.55 * Math.max(0, 1 - Math.abs((z + 0.25) / 1.35) ** 4); const k = y / 1.25; a.setXYZ(i, x * (1 - 0.2 * k * k) + 0.018 * Math.sin(z * 9 + y * 7), Math.max(0.05, k * roof + 0.012 * Math.sin(x * 11 + z * 8)), z * (1 - 0.05 * k)) }
      g.computeVertexNormals(); p('tarp', g)
      for (const s of [-1, 1]) for (const z of [-1.35, 1.4]) p('dark', cyl(0.31, 0.2, 0, 0, 0, 18).rotateZ(Math.PI / 2).translate(s * 0.83, 0.31, z))
    },
    counter(p, L, D, H) { p('sand', boxGeo(L * 0.99, H - 0.1, 0.6, 0, H / 2 + 0.03, -0.18)); p('dark', boxGeo(L * 0.97, 0.08, 0.54, 0, 0.04, -0.2)); p('stone', boxGeo(L, 0.04, 0.68, 0, H, -0.15)); for (let i = 0; i < L * 2; i++) { const x = (i + 0.5 - L) / 2; p('sheet', boxGeo(0.45, H - 0.22, 0.016, x, H / 2 + 0.02, 0.126)); p('steel', boxGeo(0.02, 0.15, 0.02, x + 0.17, H * 0.68, 0.142)) } if (L > 2) { p('steel', boxGeo(0.62, 0.02, 0.42, 0.5, H + 0.022, -0.15)); p('steel', cyl(0.014, 0.28, 0.5, H + 0.15, -0.38, 8)) } },
    bunk(p, L) { for (const y of [0.42, 1.3]) { p('steel', boxGeo(L * 0.98, 0.06, 0.86, 0, y, 0)); p('sheet', boxGeo(L * 0.94, 0.12, 0.8, 0, y + 0.09, 0)); p('blue', boxGeo(L * 0.6, 0.05, 0.82, L * 0.14, y + 0.16, 0)); p('sheet', boxGeo(0.32, 0.09, 0.5, -L * 0.38, y + 0.19, 0)) } for (const s of [-1, 1]) for (const t of [-1, 1]) p('steel', boxGeo(0.045, 1.72, 0.045, s * L * 0.47, 0.86, t * 0.42)) },
    console(p, L, D, H) { p('grey', boxGeo(L * 0.98, 0.78, 0.7, 0, 0.39, -0.1)); p('dark', boxGeo(L * 0.98, 0.05, 0.5, 0, 0.84, 0.05).rotateX(0.12)); p('grey', boxGeo(L * 0.98, H - 0.78, 0.28, 0, (H + 0.78) / 2, -0.31)); for (let i = 0; i < L * 2; i++) { const x = (i + 0.5 - L) / 2; p(i % 3 ? 'screen' : 'dark', boxGeo(0.36, 0.25, 0.012, x, H - 0.2, -0.164)); for (let j = 0; j < 4; j++) p(hue(['lampRed', 'screen', 'lamp', 'dark']), boxGeo(0.022, 0.012, 0.022, x - 0.12 + j * 0.08, 0.885, 0.05)) } },
    engine(p, L, D, H) { p('dark', boxGeo(L * 0.97, 0.16, D * 0.9, 0, 0.08, 0)); p('olivePaint', boxGeo(L * 0.86, H * 0.5, D * 0.56, 0, 0.16 + H * 0.25, 0)); p('grey', boxGeo(L * 0.8, H * 0.24, D * 0.4, 0, H * 0.74, 0)); for (let i = 0; i < L * 2; i++) { const x = (i + 0.5 - L) / 2 * 0.82; p('steel', cyl(0.15, 0.13, x, H * 0.9, 0, 14)); for (const s of [-1, 1]) p('rust', cyl(0.05, D * 0.32, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(x, H * 0.6, s * D * 0.33)) } for (const s of [-1, 1]) p('rust', cyl(0.08, L * 0.92, 0, 0, 0, 12).rotateZ(Math.PI / 2).translate(0, H * 0.6, s * D * 0.44)) },
    locker(p, L, D, H) { p('grey', boxGeo(0.84, H, 0.52, 0, H / 2, -0.14)); for (const s of [-1, 1]) { p('grey', boxGeo(0.39, H - 0.1, 0.014, s * 0.205, H / 2, 0.128)); for (let i = 0; i < 4; i++) p('dark', boxGeo(0.2, 0.012, 0.01, s * 0.205, H - 0.2 - i * 0.04, 0.137)); p('steel', boxGeo(0.02, 0.12, 0.03, s * 0.05, H * 0.52, 0.145)) } },
  }
  // Decorations say nothing about size; these are the ones without cells.
  const SIZE = { GothicBed_01: [2, 2], covered_car: [2, 5] }
  function dress(f, add) {
    const make = MAKE[f.m]
    if (!make) return console.warn('No prop', f.m)
    const [L, D] = f.len ? [f.len, f.wide] : SIZE[f.m] || (f.cells ? [Math.max(new Set(f.cells.map((c) => c[0])).size, new Set(f.cells.map((c) => c[1])).size), Math.min(new Set(f.cells.map((c) => c[0])).size, new Set(f.cells.map((c) => c[1])).size)] : [1, 1])
    make((mat, g) => add(mat, g.rotateY(f.r || 0).translate(f.x, f.y || 0, f.z)), L, D, f.h || 1, f.stack)
  }
  // One geometry from many, all indexed and carrying position, normal, uv and colour.
  function merge(list) {
    let v = 0, n = 0
    for (const g of list) { v += g.attributes.position.count; n += g.index.count }
    const out = new THREE.BufferGeometry(), idx = v > 65535 ? new Uint32Array(n) : new Uint16Array(n)
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
      const a = new Float32Array(v * size)
      let o = 0
      for (const g of list) { const s = g.attributes[name]; if (s) a.set(s.array, o); else a.fill(1, o, o + g.attributes.position.count * size); o += g.attributes.position.count * size }
      out.setAttribute(name, new THREE.BufferAttribute(a, size))
    }
    let o = 0, b = 0
    for (const g of list) { const s = g.index.array; for (let i = 0; i < s.length; i++) idx[o++] = s[i] + b; b += g.attributes.position.count; g.dispose() }
    out.setIndex(new THREE.BufferAttribute(idx, 1))
    return out
  }
  return { dress, merge, boxGeo, names: Object.keys(MAKE) }
})()
