// Ship coordinates stay local so the deck, crew and collision boxes move together.
function createCarrier(world) {
  const deck = createCarrierDeck(world)
  const stations = [
    [-9, 22, 'POWER'],
    [9, -24, 'COMMS'],
    [7, -6, 'BRIDGE'],
  ]
  const teal = new T.MeshBasicMaterial({ color: 0x62fff0 })
  const orange = new T.MeshBasicMaterial({ color: 0xffb342 })
  const steel = 0x344651
  const panels = stations.map(([x, z, name]) => {
    const g = group(deck.root, x, 0, z)
    box(g, steel, 0, 0.61, 0, 0.78, 1.22, 0.55)
    box(g, 0x17212a, 0, 1.36, 0, 1.13, 0.72, 0.35)
    for (const side of [-1, 1]) {
      box(g, teal, 0, 1.46, 0.18 * side, 0.86, 0.27, 0.03)
      for (let k = -2; k <= 2; k++)
        box(g, k ? steel : orange, k * 0.15, 1.17, 0.19 * side, 0.09, 0.08, 0.05)
    }
    box(g, steel, -0.47, 1.85, 0, 0.048, 0.43, 0.05)
    const lamp = oval(g, orange, -0.47, 2.1, 0, 0.085, 0.1, 0.085)
    deck.obstacles.push({ x, z, w: 0.54, d: 0.36, h: 1.73 })
    return {
      name,
      p: V(x, 2.4, z),
      lamp,
      online: false,
      activate() {
        this.online = true
        lamp.material = teal
      },
    }
  })
  const gates = group(deck.root)
  const route = [
    [86, 325],
    [-64, 680],
    [56, 1040],
  ]
  const beacons = route.map(() => {
    const pair = group(gates)
    for (const s of [-1, 1]) {
      const buoy = group(pair)
      const color = s < 0 ? orange : teal
      mesh(buoy, tube, steel, 0, -11, 0, 3, 3, 3)
      mesh(buoy, tube, color, 0, -8.5, 0, 2, 2, 2)
      mesh(buoy, tube, steel, 0, -4, 0, 0.57, 9, 0.57)
      oval(buoy, color, 0, 1, 0, 1.4, 1.4, 1.4)
      const flare = new T.Sprite(
        new T.SpriteMaterial({
          map: explosionMap,
          color: color.color,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
      )
      flare.position.y = 1
      flare.scale.setScalar(17)
      buoy.add(flare)
    }
    return pair
  })
  let helm = false,
    speed = 0,
    heading = 0,
    hull,
    x,
    distance,
    gate,
    limit,
    width,
    turn,
    message,
    messageTime,
    bridge,
    course
  function reset(level) {
    helm = gates.visible = false
    bridge = false
    gate = speed = heading = x = distance = turn = messageTime = 0
    hull = 100
    limit = [103, 82, 67][level] + (story.score(2) >= 60 ? 10 : 0)
    width = [74, 57, 47][level]
    panels.forEach((panel, i) => {
      panel.online = mode === 10 && i < 2
      panel.lamp.material = panel.online ? teal : orange
    })
  }
  function takeHelm() {
    helm = gates.visible = true
    for (const id of ['supportKit', 'supportNews', 'fieldMap']) $(id).hidden = true
    ops.layer.querySelectorAll('div').forEach((el) => (el.hidden = true))
    course = document.createElement('div')
    course.id = 'helmCourse'
    course.innerHTML = '<strong></strong><div><i></i><b></b></div><span></span>'
    ops.layer.append(course)
    fieldSupplies.hide()
    fieldFX.hide()
    story.speak('Ivo', 'You have the helm. Follow the green marker between the buoys.')
    ops.sound(310, 0.58, 0.2)
  }
  function navigate(dt, eye, marker, finish) {
    limit -= dt
    const throttle = Number(ops.down('KeyW')) - Number(ops.down('KeyS'))
    const rudder = Number(ops.down('KeyD')) - Number(ops.down('KeyA'))
    speed = clamp(speed + throttle * dt * 0.48, 0, 1)
    turn = T.MathUtils.damp(turn, rudder, 4, dt)
    heading = clamp(heading + turn * dt * 0.52 * (0.32 + 0.68 * speed), -1.17, 1.17)
    x += speed * dt * 27 * Math.sin(heading)
    distance += speed * dt * 27 * Math.cos(heading)
    messageTime -= dt
    if (distance >= route[gate][1]) {
      const miss = Math.abs(x - route[gate][0]) > width
      if (miss) hull -= 40
      message = miss ? 'Outside channel   /   Hull −40%' : 'Gate cleared'
      messageTime = 2.6
      ops.sound(miss ? 92 : 710, 0.36, 0.22)
      gate++
    }
    if (limit <= 0 || hull <= 0)
      return finish(
        false,
        hull <= 0
          ? 'Kestrel ran aground. Stay between the buoys.'
          : 'The port closed. Keep the throttle up.',
      )
    if (gate === route.length) {
      story.report(hull)
      return finish(true, 'Kestrel reached North Pier with ' + hull + '% hull.')
    }
    gates.rotation.y = heading
    beacons.forEach((pair, i) => {
      pair.visible = i >= gate
      pair.position.set(route[i][0] - x, 0, distance - route[i][1])
      pair.children[0].position.x = -width
      pair.children[1].position.x = width
    })
    if (ops.pressed('KeyC')) bridge = !bridge
    if (bridge) {
      eye.position.set(10, 10.4, -14)
      eye.lookAt(1, 1, -110)
    } else {
      eye.position.set(0, 49, 114)
      eye.lookAt(0, 0, -43)
    }
    eye.fov = bridge ? 68 : 54
    eye.updateProjectionMatrix()
    eye.updateMatrixWorld(true)
    const dx = route[gate][0] - x,
      dz = route[gate][1] - distance
    const err = Math.atan2(dx, dz) - heading
    const aligned = Math.abs(dx - Math.tan(heading) * dz) < width * 0.8
    const azimuth = (angle) =>
      String((Math.round((angle * 180) / Math.PI) + 360) % 360).padStart(3, '0') + '°'
    course.firstElementChild.textContent =
      'HDG ' + azimuth(heading) + '   /   GATE ' + azimuth(Math.atan2(dx, dz))
    const cursor = course.querySelector('i')
    cursor.style.left = clamp(50 + err * 65, 1, 99) + '%'
    cursor.style.color = aligned ? '#9ef6bd' : '#ffc578'
    course.lastElementChild.textContent = 'C   /   ' + (bridge ? 'Chase camera' : 'Bridge camera')
    const tip =
      speed < 0.14
        ? 'Hold W to accelerate'
        : aligned
          ? 'On course   /   Hold heading'
          : err > 0
            ? 'D   /   Turn right'
            : 'A   /   Turn left'
    marker(
      beacons[gate].getWorldPosition(V()).setY(9),
      'GATE ' + (gate + 1) + '   ' + Math.ceil(Math.hypot(dx, dz)) + ' M',
    )
    ops.hud({
      health: hull,
      objective: 'North Pier   /   Gate ' + (gate + 1) + ' of 3',
      weapon: 'Throttle   ' + Math.round(speed * 100) + '%',
      ammo: Math.round(speed * 29) + ' KT',
      tip: messageTime > 0 ? message : tip,
      extra: 'W S  Speed   /   A D  Helm   /   ' + Math.ceil(limit) + ' s',
      damage: messageTime > 0 && message.startsWith('Outside') ? 0.28 : 0,
    })
    $('opHP').textContent = 'Hull ' + hull + '%'
  }
  return {
    panels,
    deck,
    reset,
    takeHelm,
    navigate,
    get helm() {
      return helm
    },
    draw(t, playing) {
      deck.update(t, playing ? speed : 0.32, playing ? heading : 0)
    },
  }
}
