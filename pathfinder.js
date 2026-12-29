// Build one walkable grid per objective. Read back a route as the player moves.
const guidePath = (() => {
  const width = 27,
    size = 111 * width
  const cost = new Int16Array(size),
    queue = new Int16Array(size)
  let key = '',
    trail,
    points = [],
    panel,
    lastStep = '',
    lastCell
  function cell(x, z) {
    return Math.round(x) + 13 + width * (Math.round(z) + 55)
  }
  function point(i) {
    return V((i % width) - 13, 0.07, Math.floor(i / width) - 55)
  }
  function refresh(goal, obstacles) {
    let tail = 0
    cost.fill(-1)
    for (let i = 0; i < size; i++) {
      const x = (i % width) - 13,
        z = Math.floor(i / width) - 55
      if (obstacles.some((b) => Math.abs(b.x - x) < b.w + 0.55 && Math.abs(b.z - z) < b.d + 0.55))
        cost[i] = -2
      else if (Math.hypot(x - goal.x, z - goal.z) < (mode === 7 ? 4 : 2.65)) {
        cost[i] = 0
        queue[tail++] = i
      }
    }
    for (let head = 0; head < tail; head++) {
      const i = queue[head]
      for (const j of [i - 1, i + 1, i - width, i + width]) {
        if (cost[j] !== -1 || Math.abs((j % width) - (i % width)) > 1) continue
        cost[j] = cost[i] + 1
        queue[tail++] = j
      }
    }
  }
  function trace(p, goal, obstacles) {
    let index = -1,
      nearest = Infinity
    for (let i = 0; i < size; i++) {
      if (cost[i] < 0) continue
      const d = (p.x - ((i % width) - 13)) ** 2 + (p.z - (Math.floor(i / width) - 55)) ** 2
      if (d < nearest) {
        index = i
        nearest = d
      }
    }
    if (index < 0) return []
    const path = [point(index)]
    while (cost[index] > 0) {
      const next = [index - width, index + width, index - 1, index + 1].filter(
        (j) => cost[j] === cost[index] - 1 && Math.abs((j % width) - (index % width)) <= 1,
      )
      next.sort((a, b) => point(a).distanceToSquared(goal) - point(b).distanceToSquared(goal))
      index = next[0]
      path.push(point(index))
    }
    // Pull the route straight wherever the corridor is clear.
    const result = [path[0]]
    for (let i = 0; i < path.length - 1; ) {
      let j = path.length - 1
      for (; j > i + 1; j--) {
        const a = path[i],
          b = path[j],
          steps = Math.ceil(a.distanceTo(b) * 3)
        let clear = true
        for (let k = 1; k < steps; k++) {
          const x = a.x + ((b.x - a.x) * k) / steps,
            z = a.z + ((b.z - a.z) * k) / steps
          if (obstacles.some((o) => Math.abs(o.x - x) < o.w + 0.48 && Math.abs(o.z - z) < o.d + 0.48)) {
            clear = false
            break
          }
        }
        if (clear) break
      }
      result.push(path[j])
      i = j
    }
    return result
  }
  function start(world) {
    key = lastStep = ''
    lastCell = -1
    points = []
    if (!trail) {
      const geo = new T.BufferGeometry()
      geo.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          [-0.4, 0, 0.25, 0, 0, -0.18, 0.4, 0, 0.25, 0.4, 0, 0.07, 0, 0, -0.4, -0.4, 0, 0.07],
          3,
        ),
      )
      geo.setIndex([0, 1, 5, 5, 1, 4, 1, 2, 3, 1, 3, 4])
      trail = new T.InstancedMesh(
        geo,
        new T.MeshBasicMaterial({
          color: 0x9effd3,
          side: T.DoubleSide,
          depthWrite: false,
          transparent: true,
          opacity: 0.84,
        }),
        18,
      )
      trail.frustumCulled = false
      world.add(trail)
    }
    trail.visible = false
    panel = document.createElement('div')
    panel.id = 'steps'
    ops.layer.append(panel)
  }
  function update(p, goal, obstacles, step, close) {
    const labels =
      mode === 5
        ? ['Radio', 'Relay', 'Defend', 'Pickup']
        : mode === 9
          ? ['Terminal 1', 'Terminal 2', 'Bridge']
          : mode === 7
            ? ['Checkpoint 1', '2', '3']
            : ['Bridge', 'Steer to port']
    if (step !== lastStep) {
      panel.innerHTML =
        labels
          .map(
            (s, i) =>
              '<span class="' +
              (i === step ? 'now' : i < step ? 'past' : '') +
              '">' +
              (i < step ? '✓ ' : i === step ? '▸ ' : '') +
              s +
              '</span>',
          )
          .join('') + '<small> TAB · Route</small>'
      lastStep = step
    }
    const expanded = ops.down('Tab')
    $('fieldMap').classList.toggle('expanded', expanded)
    const current = cell(goal.x, goal.z)
    if (key !== current) {
      key = current
      refresh(goal, obstacles)
      lastCell = -1
    }
    if (lastCell !== cell(p.x, p.z)) {
      lastCell = cell(p.x, p.z)
      points = trace(p, goal, obstacles)
    }
    trail.visible = !close && !ops.down('Aim')
    if (trail.visible) {
      let n = 0,
        skip = 1.8
      const mat = new T.Matrix4()
      for (let i = 1; i < points.length && n < 18; i++) {
        const a = points[i - 1],
          b = points[i],
          len = a.distanceTo(b)
        mat.makeRotationY(Math.atan2(a.x - b.x, a.z - b.z))
        for (; skip < len && n < 18; skip += 2.35) {
          mat.setPosition(a.clone().lerp(b, skip / len))
          trail.setMatrixAt(n++, mat)
        }
        skip -= len
      }
      trail.count = n
      trail.instanceMatrix.needsUpdate = true
    }
    return close ? [] : points
  }
  return {
    start,
    update,
    hide() {
      if (trail) trail.visible = false
    },
  }
})()
