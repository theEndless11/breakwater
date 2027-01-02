// First-person pistol, held in the same gloves and sleeves as Breakwater's rifle.
CQB.sidearm = (() => {
  const { carbon, steel, edge, dark, web, hide, casing, digit, cuff, loft, finish } = handKit
  function makeSidearm() {
    const g = new THREE.Group(), frame = group(g), slide = group(g), mag = group(g), right = group(g), left = group(g)
    casing(slide, steel, 0, 0.032, -0.075, 0.037, 0.04, 0.228, 0.3)
    casing(slide, carbon, 0, 0.049, -0.075, 0.026, 0.01, 0.224, 0.4)
    for (let i = 0; i < 7; i++) box(slide, dark, 0, 0.032, 0.03 - i * 0.0075, 0.0385, 0.032, 0.0028)
    box(slide, dark, 0.0135, 0.042, -0.085, 0.013, 0.016, 0.044)
    rod(slide, dark, V(0, 0.034, -0.186), V(0, 0.034, -0.1935), 0.0095)
    box(slide, carbon, 0, 0.0585, -0.178, 0.0062, 0.011, 0.008)
    for (const s of [-1, 1]) { box(slide, carbon, s * 0.0095, 0.0585, 0.028, 0.008, 0.012, 0.01); oval(slide, 0x9dffb0, s * 0.0095, 0.0598, 0.0334, 0.0019, 0.0019, 0.001) }
    oval(slide, 0x9dffb0, 0, 0.0612, -0.1735, 0.0019, 0.0019, 0.001)
    casing(frame, carbon, 0, 0.004, -0.078, 0.034, 0.027, 0.2, 0.4)
    casing(frame, carbon, 0, -0.062, 0.018, 0.036, 0.125, 0.06, 0.5).rotation.x = -0.29
    for (let i = 0; i < 5; i++) box(frame, dark, 0, -0.03 - i * 0.016, 0.043 + i * 0.005, 0.0375, 0.006, 0.01)
    rod(frame, carbon, V(0, -0.008, -0.036), V(0, -0.037, -0.04), 0.004)
    rod(frame, carbon, V(0, -0.037, -0.04), V(0, -0.036, -0.002), 0.004)
    rod(frame, dark, V(0, -0.008, -0.014), V(0, -0.028, -0.018), 0.0035)
    casing(frame, dark, 0, -0.024, -0.13, 0.036, 0.034, 0.08, 0.5)
    const lens = mesh(g, new T.CircleGeometry(0.0125, 14), new T.MeshBasicMaterial({ color: 0x333333 }), 0, -0.024, -0.1712)
    lens.rotation.y = Math.PI
    casing(mag, dark, 0, -0.092, 0.027, 0.028, 0.1, 0.044).rotation.x = -0.29
    casing(mag, carbon, 0, -0.139, 0.041, 0.037, 0.012, 0.061)
    // Firing hand high on the grip.
    cuff(right, V(0.2, -0.27, 0.47), V(0.036, -0.075, 0.152))
    loft(right, hide, V(0.036, -0.075, 0.152), V(0.021, -0.03, 0.03), [[0, 0.036, 0.042], [0.35, 0.038, 0.05], [0.75, 0.031, 0.045], [1, 0.014, 0.025]], 0.8)
    for (let i = 0; i < 3; i++) { const y = -0.044 - i * 0.025, z = 0.004 + i * 0.006; digit(right, [[0.034, y, z + 0.045], [0.034, y, z], [0.008, y - 0.002, z - 0.022], [-0.021, y, z - 0.008]], 0.0135) }
    digit(right, [[0.032, -0.02, 0.045], [0.028, -0.014, -0.005], [0.022, -0.012, -0.05]], 0.012)
    digit(right, [[0.012, -0.012, 0.062], [-0.017, 0.002, 0.03], [-0.022, 0.004, -0.02]], 0.0135)
    // Support hand wraps it from the other side.
    cuff(left, V(-0.27, -0.27, 0.42), V(-0.066, -0.085, 0.104))
    loft(left, hide, V(-0.066, -0.085, 0.104), V(-0.036, -0.042, -0.012), [[0, 0.035, 0.04], [0.4, 0.035, 0.048], [0.8, 0.026, 0.042], [1, 0.012, 0.022]], 0.8)
    for (let i = 0; i < 4; i++) { const y = -0.036 - i * 0.0235, z = -0.024 + i * 0.006; digit(left, [[-0.043, y, z + 0.034], [-0.031, y, z - 0.004], [0.004, y - 0.002, z - 0.017], [0.034, y, z + 0.002]], 0.0135) }
    digit(left, [[-0.05, -0.036, 0.05], [-0.035, -0.012, 0.012], [-0.028, -0.006, -0.05]], 0.0135)
    for (const p of [frame, slide, mag, right, left]) finish(p)
    void edge; void web
    const muzzle = group(g, 0, 0.034, -0.2)
    return { group: g, mag, slide, left, right, lens, muzzle, sight: new THREE.Vector3(0, 0.0625, 0), magHome: new THREE.Vector3() }
  }
  return { makeSidearm }
})()
