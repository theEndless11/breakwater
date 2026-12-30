// Shared pool for recovery and concealment. Cases and smoke are reused on retry.
const fieldSupplies = (() => {
  const cases = [],
    available = [],
    center = V()
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  let root, cloud, kit, feedback, time, left, stock, collected
  function build(world) {
    root = group(world)
    const stripe = new T.MeshBasicMaterial({ color: 0x74faff })
    for (let i = 0; i < 3; i++) {
      const c = group(root)
      box(c, 0x12262b, 0, 0.28, 0, 1.14, 0.5, 0.72)
      box(c, stripe, 0, 0.47, 0, 1.16, 0.05, 0.74)
      for (const x of [-0.43, 0.43]) box(c, 0x394946, x, 0.3, 0, 0.08, 0.58, 0.76)
      for (const z of [-0.37, 0.37]) {
        box(c, stripe, 0, 0.25, z, 0.27, 0.075, 0.02)
        box(c, stripe, 0, 0.25, z, 0.075, 0.27, 0.02)
      }
      batch(c)
      cases.push(c)
    }
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext('2d')
    for (let i = 0; i < 92; i++) {
      const a = i * 2.4,
        r = Math.sqrt(i) * 3.7,
        x = 64 + Math.sin(a) * r,
        y = 64 + Math.cos(a) * r
      const grad = ctx.createRadialGradient(x, y, 0, x, y, 27)
      grad.addColorStop(0, 'rgba(215,227,229,.43)')
      grad.addColorStop(1, 'rgba(148,160,163,0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, 128, 128)
    }
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    cloud = group(root)
    for (let i = 0; i < 10; i++) {
      const puff = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false }))
      cloud.add(puff)
    }
  }
  function start(world, level) {
    if (!root) build(world)
    root.visible = true
    stock =
      [3, 2, 1][level] + (mode === 7 ? Math.ceil(story.score(3) / 50) : mode === 9 ? story.score(0) : 0)
    collected = time = left = 0
    cloud.visible = false
    available.length = 0
    const places = [
      [
        [5, 29],
        [-10, 31],
      ],
      [
        [-10, 4],
        [10, -6],
      ],
      [
        [-11, -23],
        [10, -29],
      ],
    ]
    cases.forEach((c, i) => {
      const [x, z] =
        mode >= 9
          ? [
              [-7, 26],
              [-11, -12],
              [8, -32],
            ][i]
          : places[i][Math.random() < 0.5 ? 0 : 1]
      c.position.set(x, 0, z)
      c.visible = true
      available.push(c.position)
    })
    kit = document.createElement('div')
    kit.id = 'supportKit'
    feedback = document.createElement('div')
    feedback.id = 'supportNews'
    ops.layer.append(kit, feedback)
    tell('Cyan cases replenish supplies', 4)
  }
  function tell(s, t = 2) {
    feedback.textContent = s
    time = t
  }
  function blocks(a, b) {
    if (left <= 0) return false
    const x = b.x - a.x,
      z = b.z - a.z
    const t = clamp(((center.x - a.x) * x + (center.z - a.z) * z) / (x * x + z * z || 1), 0, 1)
    return Math.hypot(a.x + t * x - center.x, a.z + t * z - center.z) < 4.5
  }
  function update(dt, p, truck, hp, truckHP) {
    left = Math.max(0, left - dt)
    time -= dt
    let ammo = 0
    for (const c of cases) {
      if (!c.visible || distance(p, c.position) > 2.2) continue
      c.visible = false
      available.splice(available.indexOf(c.position), 1)
      collected++
      stock++
      ammo += 30
      ops.sound(860, 0.22, 0.15)
      tell('+1 supply   /   +30 rounds')
    }
    const smoke = ops.pressed('KeyG')
    if (smoke || ops.pressed('KeyF')) {
      const repair = truck && distance(p, truck.position) <= 8 && truckHP < 100
      if (!stock) tell('Empty   /   Find a cyan case')
      else if (smoke) {
        if (!left) {
          stock--
          left = 8
          center.copy(p)
          center.y = 0
          cloud.position.copy(center)
          ops.noise(1.6, 775, 0.33)
          tell('Smoke deployed')
        } else tell('Smoke still active')
      } else if (hp >= 100 && !repair)
        tell(truck && truckHP < 100 ? 'Get within 8 m of the truck' : 'No repairs needed')
      else {
        stock--
        hp = Math.min(100, hp + 42)
        if (repair) truckHP = Math.min(100, truckHP + 30)
        tell(repair ? 'Convoy serviced' : 'Field kit applied')
        ops.sound(630, 0.28, 0.18)
      }
    }
    cloud.visible = left > 0
    if (left) {
      const age = 8 - left
      cloud.children.forEach((s, i) => {
        const a = i * 2.4 + age * 0.14,
          r = 1 + i * 0.31
        s.position.set(Math.sin(a) * r, 1.3 + 0.56 * Math.sin(a * 2) + age * 0.09, Math.cos(a) * r)
        s.scale.setScalar(5.6 + age * 0.31)
        s.material.rotation = a * 0.58
        s.material.opacity = Math.min(1, age * 3, left * 1.6) * 0.79
      })
    }
    feedback.hidden = time <= 0
    const label =
      stock + ' SUPPLY   /   ' + (left ? 'SMOKE ' + Math.ceil(left) + 's' : 'G SMOKE') + '   /   F KIT'
    if (kit.textContent !== label) kit.textContent = label
    return { hp, truckHP, ammo }
  }
  return {
    start,
    tell,
    update,
    blocks,
    available,
    hide() {
      if (root) root.visible = false
    },
    get collected() {
      return collected
    },
  }
})()
