// Fictional, time-compressed logistics. One outbound pallet and a return passenger group per trip.
const supply = {}
const pads = [
  { name: 'Clinic', p: V(-218, 11, -335), load: 'Medicine', back: '4 patients', deadline: 105 },
  { name: 'Grid', p: V(223, 11, -630), load: 'Parts', back: '2 engineers', deadline: 125 },
  { name: 'Depot', p: V(0, 11, 635) },
]
const rangeTo = (p) => Math.hypot(heli.position.x - p.x, heli.position.z - p.z)
const stamp = (s) =>
  Math.floor(Math.ceil(Math.max(0, s)) / 60) +
  ':' +
  String(Math.ceil(Math.max(0, s)) % 60).padStart(2, '0')
function resetStores() {
  fleet.reset()
  Object.assign(supply, {
    fuel: 100,
    rounds: 30,
    completed: [false, false],
    onboard: mode === 3 ? 0 : null,
    returning: false,
    visits: 0,
    service: 0,
    delivered: 0,
    limit: pads.map((p) => p.deadline),
    log: [],
    failure: '',
    fuelUsed: 0,
    refills: 0,
    mapTime: 0,
    alert: false,
    serviced: false,
    reserve: 35,
    arrival: false,
    bonus: 0,
  })
  $('dispatch').hidden = true
  $('transfer').hidden = true
  if (mode === 3) {
    heli.position.set(0, 46, 635)
    ship.position.set(110, 0, 400)
    yaw = 0.22
    dispatchLog('Protect the northbound ferry for up to 24 extra seconds of supplies.')
  } else dispatchLog('Depot ready. Hover low to refuel and repair.')
  for (const w of wrecks) w.visible = false
}
function dispatchLog(text) {
  supply.log.unshift(stamp(elapsed) + '  ' + text)
  supply.log.length = Math.min(3, supply.log.length)
  supply.mapTime = 0
}
function payloadFactor() {
  const cargo =
    mode !== 3 || supply.onboard === null
      ? 1
      : supply.returning
        ? 0.94
        : supply.onboard === 0
          ? 0.88
          : 0.72
  return cargo * (hp < 35 ? 0.8 : 1)
}
function selectCargo(i) {
  if (rangeTo(pads[2].p) > 56 || heli.position.y > 58 || velocity.length() > 14 || supply.returning)
    return announce('Select cargo while hovering at depot')
  if (supply.completed[i]) return announce('Already supplied')
  supply.onboard = i
  dispatchLog(pads[i].load + ' secured for ' + pads[i].name)
  announce(pads[i].load + ' aboard', 1.4)
  tone(580, 0.23, 0.13)
}
function flightReport() {
  const summary =
    mode === 3 ? supply.delivered + '/2 deliveries. ' + supply.visits + '/2 crews returned. ' : ''
  return (
    (supply.failure || (hp <= 0 ? 'Aircraft lost.' : 'Both islands supplied.')) +
    ' ' +
    summary +
    (mode === 3 ? 'Ferry bonus +' + supply.bonus + ' s. ' : '') +
    Math.ceil(supply.fuelUsed) +
    ' fuel used in ' +
    stamp(elapsed) +
    '.'
  )
}
function service(dt) {
  const rationed = mode === 3 && !supply.completed[1]
  const amount = Math.min(100 - supply.fuel, dt * 16, rationed ? supply.reserve : 100)
  supply.fuel += amount
  if (rationed) supply.reserve -= amount
  if (!supply.serviced && amount > 0 && supply.fuel >= 99.99) {
    supply.alert = false
    supply.refills++
    supply.serviced = true
    dispatchLog('Tanks full.')
  }
  if (rationed && supply.reserve <= 0 && !supply.serviced) {
    supply.serviced = true
    dispatchLog('Depot fuel exhausted. Restore the grid.')
  }
  supply.rounds = Math.min(30, supply.rounds + dt * 9)
}
function endRun(reason) {
  supply.failure = reason
  stop('lost')
}
function sailFerry(dt) {
  const s = supply
  if (s.arrival) return
  ship.position.z = Math.max(-590, ship.position.z - 18 * dt)
  if (ship.position.z <= -590) {
    s.arrival = true
    s.bonus = Math.round((24 * shipHP) / 100)
    for (let i = 0; i < 2; i++) if (!s.completed[i]) s.limit[i] += s.bonus
    dispatchLog('Ferry unloaded. +' + s.bonus + ' s of emergency supplies.')
    if (s.delivered < 2) announce('Ferry docked   /   +' + s.bonus + ' s reserves')
  }
}
function completeTransfer(index) {
  const s = supply
  tone(840, 0.4, 0.2)
  s.service = 0
  if (index === 2) {
    s.visits++
    dispatchLog(pads[s.onboard].back + ' safe at depot.')
    s.returning = false
    if (s.visits === 2) return stop('won')
    s.onboard = s.completed[0] ? 1 : 0
    announce(pads[s.onboard].load + ' loaded  /  depart when ready', 3)
  } else {
    s.completed[index] = true
    s.delivered++
    s.returning = true
    if (index === 1) {
      s.limit[0] += 35
      dispatchLog('Grid online. Fuel pump restored. Clinic has backup power.')
      announce('Power restored  /  engineers aboard', 3)
    } else {
      dispatchLog('Medicine delivered. Four patients aboard.')
      announce('Patients aboard  /  return to depot', 3)
    }
    // A second group enters the airspace while the pilot is on the return leg.
    if (s.delivered === 1) {
      spawn(3, -110, 320)
      spawn(4, 290, -435)
    }
  }
}
function updateStores(dt, boost, speed) {
  fleet.tick(dt)
  const s = supply,
    airlift = mode === 3
  const near = pads.findIndex((p) => rangeTo(p.p) < 56)
  const stable = near !== -1 && heli.position.y <= 58 && speed < 14
  const atDepot = near === 2
  const docked = stable && (atDepot || (airlift && near === 1 && s.completed[1]))
  if (!coop.guest && (docked || coop.servicing)) hp = Math.min(100, hp + dt * 11)
  if (docked) service(dt)
  else {
    s.serviced = false
    const burn =
      dt *
      (0.34 + speed * 0.005 + (boost && speed > 50 ? 0.39 : 0) + (1 - payloadFactor()) * 0.82) *
      (airlift ? 1.63 : 1)
    s.fuelUsed += burn
    s.fuel = Math.max(0, s.fuel - burn)
  }
  if (s.fuel <= 0) return endRun('Out of fuel. Hover at the depot to refuel.')
  if (s.fuel < 23 && !s.alert) {
    s.alert = true
    dispatchLog('Low fuel. Return to a service pad.')
    tone(300, 0.55, 0.22)
  }
  const dest = airlift && !s.returning ? s.onboard : 2
  const pad = pads[dest]
  dot(pads[2].p, '#7dd3ff')
  let instruction = ''
  if (airlift) {
    if (elapsed > 7 && wave === 0) {
      wave = 1
      spawn(0, 100, -510)
      spawn(1, -310, -675)
      spawn(2, -110, -245)
      spawn(7, 280, -320)
      dispatchLog('Two contacts closing on the ferry.')
      announce('Ferry under threat   /   optional escort', 3)
    }
    if (elapsed > 50 && wave === 1) {
      wave = 2
      spawn(5, -260, 195)
      spawn(6, 270, -205)
      dispatchLog('New contacts near the supply corridor.')
    }
    for (let i = 0; i < 2; i++)
      if (!s.completed[i] && elapsed >= s.limit[i]) return endRun(pads[i].name + ' reserves depleted.')
    const d = rangeTo(pad.p)
    dot(ship.position, '#53e8de')
    dot(pad.p, '#ccff72')
    marker.visible = true
    marker.position.set(pad.p.x, 11.6, pad.p.z)
    $('way').hidden = false
    guide($('way'), pad.p)
    const bearing = Math.atan2(pad.p.x - heli.position.x, heli.position.z - pad.p.z) + yaw
    const relative = Math.atan2(Math.sin(bearing), Math.cos(bearing))
    const arrow = Math.abs(relative) < 0.06 ? '◆' : relative > 0 ? '▶' : '◀'
    $('way').textContent = arrow + ' ' + pad.name + ' ' + Math.round(d) + ' M'
    if (near === dest) {
      if (stable) {
        s.service += dt
        instruction =
          (s.returning ? 'Disembarking' : 'Transferring') +
          '  /  ' +
          Math.floor((s.service / 3) * 100) +
          '%'
        if (s.service >= 3) {
          completeTransfer(dest)
          if (state !== 'play') return
        }
      } else instruction = 'Hold B to brake and descend'
    } else {
      s.service = 0
      if (atDepot && s.delivered === 0 && speed < 10)
        instruction = '1 Medicine   /   2 Parts   •   W depart'
      else if (d < 115) instruction = 'Approach pad   /   Hold B within 56 m'
      else if (Math.abs(relative) > 0.14)
        instruction =
          (relative > 0 ? 'D  turn right' : 'A  turn left') +
          '  ' +
          Math.round((Math.abs(relative) * 180) / Math.PI) +
          '°'
      else instruction = 'On course   /   Shift + W boost'
    }
    if (!stable) s.service = 0
    $('task').textContent = pad.name + '   /   ' + s.delivered + ' of 2 supplied'
    $('transfer').hidden = !s.service
    $('transfer').firstElementChild.style.width = Math.min(100, (s.service / 3) * 100) + '%'
    if (callTime > 0) instruction = callout
    if (!counterReady && enemies.some((d) => d.visible && d.warn))
      instruction = 'Incoming   /   X to jam'
    if (lockTarget && d > 120 && !keys.has('Space') && instruction.startsWith('On course'))
      instruction = 'Drone locked  /  Space to fire'
    $('notice').textContent = instruction
  } else if (atDepot && stable && !(mode === 2 && hold) && (s.fuel < 99 || hp < 100 || s.rounds < 30))
    $('notice').textContent = 'Depot  /  refueling and repairing'
  if (s.rounds < 1 && !stable) $('notice').textContent = 'No rounds  /  reload at blue depot'
  if (s.fuel < 20 && !stable)
    $('notice').textContent =
      airlift && s.reserve <= 0 && !s.completed[1]
        ? 'Low fuel  /  restore grid'
        : 'Low fuel  /  blue depot  •  M map'
  const pending = [0, 1].filter((i) => !s.completed[i])
  const load = airlift ? (s.returning ? pads[s.onboard].back : pads[s.onboard].load) : ''
  const deadlines = airlift
    ? pending.map((i) => pads[i].name + ' ' + stamp(s.limit[i] - elapsed)).join('  ·  ')
    : ''
  const readout =
    '<b>Fuel ' +
    Math.ceil(s.fuel) +
    '%</b>  /  ' +
    Math.floor(s.rounds) +
    ' rounds   ·   M map' +
    (airlift
      ? '<br>' +
        load +
        ' aboard<br>' +
        deadlines +
        '<br>Ferry ' +
        (s.arrival ? 'docked  +' + s.bonus + ' s' : shipHP + '%  ·  ETA ' + stamp(55 - elapsed))
      : '')
  if (s.readout !== readout) {
    $('stores').innerHTML = readout
    s.readout = readout
  }
  $('stores').classList.toggle(
    'urgent',
    s.fuel < 23 || (airlift && pending.some((i) => s.limit[i] - elapsed < 26)),
  )
  $('health').textContent = 'Hull ' + Math.ceil(hp) + '%   /   Esc pause'
  if (!$('dispatch').hidden && (s.mapTime -= dt) <= 0) {
    drawDispatch(dest)
    s.mapTime = 0.1
  }
}
function drawDispatch(dest) {
  const c = $('chart').getContext('2d'),
    s = supply
  const point = (p) => [280 + p.x * 0.25, 240 + p.z * 0.235]
  c.fillStyle = '#0b222d'
  c.fillRect(0, 0, 560, 480)
  c.strokeStyle = '#27414b'
  c.lineWidth = 1
  for (let i = 0; i < 560; i += 40) {
    c.beginPath()
    c.moveTo(i, 0)
    c.lineTo(i, 480)
    c.moveTo(0, i)
    c.lineTo(560, i)
    c.stroke()
  }
  for (const sign of [-1, 1]) {
    c.fillStyle = '#213b43'
    c.beginPath()
    c.moveTo(280 + sign * 290, -5)
    for (let j = 0; j <= 500; j += 6)
      c.lineTo(
        280 +
          sign *
            (mode === 3
              ? 116 + 9 * Math.sin(j * 0.045) + 6 * Math.cos(j * 3)
              : 106 + (j % 30 < 15 ? 6 : 0)),
        j,
      )
    c.lineTo(280 + sign * 290, 500)
    c.fill()
  }
  c.font = 'bold 18px monospace'
  c.fillStyle = '#bdcdd1'
  c.fillText('N ↑', 18, 28)
  const [x, y] = point(heli.position)
  c.strokeStyle = '#d9ffae'
  c.setLineDash([8, 6])
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(...point(mode === 2 ? rescue.goal() : pads[dest].p))
  c.stroke()
  c.setLineDash([])
  for (const [i, p] of pads.entries()) {
    if (mode !== 3 && i !== 2) continue
    const [a, b] = point(p.p)
    c.fillStyle = '#37555f'
    c.beginPath()
    c.arc(a, b, 19, 0, 7)
    c.fill()
    c.fillStyle = i === 2 ? '#79d3ff' : s.completed[i] ? '#7dffc0' : '#ffd087'
    c.fillRect(a - 7, b - 7, 14, 14)
    c.fillText(p.name + ' ' + Math.round(rangeTo(p.p)) + 'm', a + 12, b + 5)
  }
  if (ship.visible) {
    const [a, b] = point(mode === 2 && !rescued ? rescue.goal() : ship.position)
    c.fillStyle = '#53e8de'
    c.fillRect(a - 4, b - 8, 8, 16)
    c.fillText(mode === 2 && !rescued ? 'CREW' : mode === 3 ? 'FERRY' : 'SHIP', a - 65, b + 5)
  }
  fleet.draw(c, point)
  if (coop.active) {
    for (const [p, label] of [
      [coop.peer.visible ? coop.peer.position : null, 'ALLY'],
      [coop.mark, 'PING'],
    ]) {
      if (!p) continue
      const [px, py] = point(p)
      c.fillStyle = label === 'ALLY' ? '#54daff' : '#ffd863'
      c.fillRect(px - 6, py - 6, 12, 12)
      c.fillText(label, px + 9, py - 7)
    }
  }
  for (const d of enemies)
    if (d.visible) {
      const [a, b] = point(d.position)
      c.fillStyle = '#ff754e'
      c.beginPath()
      c.arc(a, b, 6, 0, 7)
      c.fill()
    }
  c.save()
  c.translate(x, y)
  c.rotate(-yaw)
  c.fillStyle = '#fff'
  c.beginPath()
  c.moveTo(0, -13)
  c.lineTo(-9, 10)
  c.lineTo(0, 6)
  c.lineTo(9, 10)
  c.fill()
  c.restore()
  $('manifest').textContent =
    mode === 3
      ? (s.completed[1]
          ? 'Both fuel pumps online.'
          : 'Depot fuel reserve ' +
            Math.ceil(s.reserve) +
            '%. Parts restore both pumps and extend clinic power by 35 s.') +
        ' Return passengers after each trip.'
      : mode === 2
        ? (rescued
            ? 'Engineers aboard. Return to the blue depot.'
            : 'Two engineers are waiting on the ferry.') +
          (rescueSeat.active
            ? ' Ivo is flying. Close the map to cover him.'
            : ' Hold B at the beacon for four seconds or close the map and press G for the copilot.')
        : 'Hover over the blue depot below 58 m for repairs, fuel and ammunition.'
  $('traffic').textContent = s.log.join('\n')
}
