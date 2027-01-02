// Field operations share the renderer, briefing, clock and input, but own their scenes.
const fieldKit = { gear: 'assaulter', team: 'alone', view: 'clear' }
const ops = (() => {
  const layer = $('fieldLayer'),
    held = new Set(),
    taps = new Set()
  const roles = ['ground', 'sea', 'air'],
    route = [5, 9, 2, 10, 7, 6, 8, 1, 3, 0, 4]
  const chapterIDs = [5, 7, 9, 10, 6, 8]
  const aboard = (id = mode) => id === 9 || id === 10
  const seaMission = (id = mode) => id === 6 || id === 8
  const role = () => (seaMission() || aboard() ? 'sea' : mode >= 5 ? 'ground' : 'air')
  const moduleForMode = () => (seaMission() ? submarineMode : groundMode)
  const level = $('level')
  try {
    const old = localStorage.getItem('breakwater.level')
    if (['0', '1', '2'].includes(old)) level.value = old
  } catch {}
  level.onchange = () => {
    try {
      localStorage.setItem('breakwater.level', level.value)
    } catch {}
    level.blur()
  }
  // What you take on foot. Kept between visits, like the difficulty.
  for (const [id, key] of [
    ['fieldGear', 'gear'],
    ['fieldTeam', 'team'],
    ['fieldView', 'view'],
  ]) {
    const pick = $(id)
    try {
      const old = localStorage.getItem('breakwater.' + key)
      if ([...pick.options].some((o) => o.value === old)) pick.value = old
    } catch {}
    fieldKit[key] = pick.value
    pick.onchange = () => {
      fieldKit[key] = pick.value
      try {
        localStorage.setItem('breakwater.' + key, pick.value)
      } catch {}
      pick.blur()
    }
  }
  let active = null,
    mx = 0,
    my = 0,
    wasLocked = false
  let ambience,
    hum,
    rumble,
    nextEvent = 0
  function soundscape() {
    if (!audio) return
    if (!ambience) {
      ambience = audio.createGain()
      ambience.connect(gain)
      const noise = audio.createBufferSource()
      noise.buffer = noiseBuffer
      noise.loop = true
      rumble = audio.createBiquadFilter()
      rumble.type = 'lowpass'
      noise.connect(rumble).connect(ambience)
      hum = audio.createOscillator()
      hum.type = 'sine'
      const mix = audio.createGain()
      mix.gain.value = 0.16
      hum.connect(mix).connect(ambience)
      noise.start()
      hum.start()
    }
    const sea = seaMission()
    rumble.frequency.value = sea ? 320 : 680
    hum.frequency.value = sea ? 58 : 37
    ambience.gain.value = sea ? 0.18 : 0.095
    nextEvent = elapsed + 3
  }
  function updateSound() {
    if (!audio || muted) return
    if (seaMission()) {
      const thrust = held.has('KeyW') || held.has('KeyS')
      const silent = held.has('ShiftLeft') || held.has('ShiftRight')
      hum.frequency.setTargetAtTime(thrust && !silent ? 84 : 49, audio.currentTime, 0.4)
      ambience.gain.setTargetAtTime(silent ? 0.065 : thrust ? 0.25 : 0.16, audio.currentTime, 0.34)
    }
    if (elapsed >= nextEvent) {
      nextEvent = elapsed + 5 + Math.random() * 8
      if (!seaMission()) noiseHit(1.8, 155, 0.29)
      else noiseHit(1.2, 415, 0.14)
    }
  }
  const newBrief = (i) => {
    choose(i)
    document.activeElement?.blur()
  }
  const chapters = chapterIDs.map((i) => {
    const btn = document.createElement('button')
    btn.innerHTML =
      '<span>' +
      { 5: '01', 7: '02', 9: '01', 10: '02', 6: '03', 8: '04' }[i] +
      '</span> ' +
      missions[i][0] +
      '<small>' +
      { 5: 'Raid', 7: 'Convoy', 9: 'Carrier', 10: 'Command', 6: 'Submarine', 8: 'Submarine' }[i] +
      '</small>'
    btn.onclick = () => newBrief(i)
    $('fieldChapters').appendChild(btn)
    return btn
  })
  for (const btn of $('theaters').children)
    btn.onclick = () =>
      btn.dataset.role === 'cqb'
        ? (location.href = 'cqb.html')
        : newBrief({ ground: 5, sea: 9, air: 0 }[btn.dataset.role])
  $('closeQuarters').onclick = () => (location.href = 'cqb.html')
  $('nextOp').onclick = () => newBrief(route[route.indexOf(mode) + 1])
  $('quitOp').onclick = () => (story.active ? story.open() : newBrief(mode))
  const instructions = {
    ground: [
      ['W A S D', 'Move'],
      ['Mouse / arrows', 'Look around'],
      ['Click / Space', 'Fire'],
      ['Right mouse', 'Aim'],
      ['1 / 2 / 3', 'Rifle / sniper / pistol'],
      ['Z / X', 'Lean left / right'],
      ['Shift', 'Sprint'],
      ['C / Ctrl', 'Crouch'],
      ['R', 'Reload'],
      ['Q', 'Scan'],
      ['Hold Tab', 'Expand route'],
      ['G / F', 'Smoke / field kit'],
      ['B', 'Throw flashbang'],
      ['V', 'Shout: surrender!'],
      ['E', 'Interact, hold to restrain'],
      ['Hold H', 'Tourniquet'],
      ['J / M', 'Clear jam / fire mode'],
      ['Hold N', 'Blind fire'],
      ['T / K', 'Light / swing shield'],
      ['4 / 5 / 6', 'Team: on me, hold, go'],
      ['Esc', 'Pause'],
    ],
    sea: [
      ['W / S', 'Thrust / reverse'],
      ['A / D', 'Turn'],
      ['R / F', 'Ascend / dive'],
      ['Shift', 'Silent / repair escort'],
      ['E', 'Sonar ping'],
      ['Space', 'Fire pulse'],
      ['X', 'Release decoy'],
      ['Esc', 'Pause'],
    ],
  }
  function menu() {
    const kind = role(),
      field = kind !== 'air',
      paused = state === 'pause'
    $('menu').dataset.role = kind
    $('menu').dataset.state = state
    $('tabs').hidden = field || paused
    $('theaters').hidden = paused
    $('fieldChapters').hidden = !field || paused
    $('quitOp').hidden = !paused
    $('levelRow').hidden = paused
    $('kitRow').hidden = paused || !(kind === 'ground' || aboard())
    $('inspect').disabled = paused && field
    $('nextOp').hidden = state !== 'won' || route.at(-1) === mode || !!coop.role
    if (!$('nextOp').hidden)
      $('nextOp').textContent = 'Next  /  ' + missions[route[route.indexOf(mode) + 1]][0] + ' →'
    for (const btn of $('theaters').children) btn.setAttribute('aria-pressed', btn.dataset.role === kind)
    chapters.forEach((b, k) => {
      const id = chapterIDs[k]
      b.hidden = (seaMission(id) || aboard(id)) !== (kind === 'sea')
      b.setAttribute('aria-pressed', id === mode)
      b.classList.toggle('done', !!records[id])
    })
    const label = paused
      ? 'Resume'
      : state === 'menu'
        ? { ground: 'Deploy on foot', sea: aboard() ? 'Board carrier' : 'Dive', air: 'Launch' }[kind]
        : 'Retry mission'
    $('launch').innerHTML = label + ' <span>Enter &nbsp; ⟶</span>'
    $('flightManual').hidden = field
    $('fieldManual').hidden = !field
    if (field) {
      const ground = kind === 'ground' || aboard()
      $('fieldManual').innerHTML =
        '<h2>' +
        (ground ? 'Infantry' : 'Submarine') +
        '</h2><dl>' +
        instructions[ground ? 'ground' : kind]
          .map(([k, v]) => '<dt>' + k + '</dt><dd>' + v + '</dd>')
          .join('') +
        '</dl><p>' +
        (aboard()
          ? 'E operates terminals. At the helm, W/S changes speed, A/D steers and C switches cameras. Pass between lit buoys before time runs out.'
          : ground
            ? 'Walk over cyan cases to resupply. One rifle round can kill you. Look away from flashbangs. Smoke breaks sight for 8 seconds. A field kit closes your wounds and repairs the truck within 8 m. Both use one supply.'
            : 'Listen for the hunters. A sonar ping can reveal you as well as the route ahead.') +
        '</p>'
      document.querySelector('.locator').innerHTML =
        '<i></i>' +
        (aboard()
          ? 'Kestrel &nbsp; / &nbsp; Flight deck'
          : ground
            ? 'Vik Sound &nbsp; / &nbsp; Dock district'
            : 'Hollow Sound &nbsp; / &nbsp; The trench')
      document.querySelector('aside div:last-child').textContent = ground
        ? 'WASD MOVE   /   MOUSE LOOK   /   E INTERACT'
        : 'WASD PILOT   /   E SONAR   /   X DECOY'
    }
  }
  function navigate(code) {
    if (state === 'pause' || story.active) return
    if (code === 'ArrowLeft' || code === 'ArrowRight') {
      const i = (roles.indexOf(role()) + (code === 'ArrowLeft' ? 2 : 1)) % 3
      return newBrief([5, 9, 0][i])
    }
    const ids = [...chapterIDs, 0, 1, 2, 3, 4]
    newBrief(ids[(ids.indexOf(mode) + (code === 'ArrowUp' ? -1 : 1) + ids.length) % ids.length])
  }
  function inField() {
    return mode >= 5 && state === 'play'
  }
  function clear() {
    held.clear()
    taps.clear()
    keys.clear()
    mx = my = 0
  }
  function capture() {
    if (!inField() || seaMission() || document.pointerLockElement) return
    try {
      $('view')
        .requestPointerLock?.()
        ?.catch(() => {})
    } catch {}
  }
  function release() {
    wasLocked = false
    if (ambience) {
      ambience.gain.cancelScheduledValues(audio.currentTime)
      ambience.gain.value = 0
    }
    if (document.pointerLockElement) document.exitPointerLock()
    clear()
    if (gain) gain.gain.value = 0
    CQB.audio.setVolume(0)
    $('fieldHud').hidden = true
    document.body.classList.remove('inField')
  }
  function abandon() {
    active?.suspend?.()
    active = null
    layer.replaceChildren()
    release()
  }
  function begin() {
    const resume = state === 'pause' && active
    clear()
    $('menu').hidden = true
    $('hud').hidden = true
    $('fieldHud').hidden = false
    document.body.classList.add('inField')
    state = 'play'
    startAudio()
    if (!seaMission()) {
      CQB.audio.initAudio()
      CQB.audio.setVolume(muted ? 0 : 0.8)
    }
    if (!resume) {
      elapsed = 0
      active = moduleForMode()
      layer.replaceChildren()
      $('opName').textContent =
        story.progress + story.title + '  /  ' + level.selectedOptions[0].textContent
      hud({ health: 100, weapon: '', ammo: '', objective: '', damage: 0, tip: '', extra: '' })
      active.start(+level.value, mode === 7 || mode === 8 ? 1 : 0)
    }
    soundscape()
    capture()
  }
  function pause() {
    if (!inField()) return
    state = 'pause'
    release()
    $('menu').hidden = false
    $('status').textContent = 'Mission paused'
    $('brief').textContent = $('opObjective').textContent + '  /  ' + $('opTip').textContent
  }
  function finish(won, summary) {
    if (!inField()) return
    state = won ? 'won' : 'lost'
    abandon()
    $('menu').hidden = false
    $('status').textContent = won ? 'Operation complete' : 'Operation failed'
    $('brief').textContent = summary + '  /  ' + stamp(elapsed)
  }
  function hud(data) {
    if (data.tip !== undefined) $('opTip').classList.toggle('interact', /^E\s*\//.test(data.tip))
    for (const [field, id] of [
      ['objective', 'opObjective'],
      ['tip', 'opTip'],
      ['extra', 'opExtra'],
      ['weapon', 'opWeapon'],
      ['ammo', 'opAmmo'],
    ]) {
      if (data[field] === undefined) continue
      const text = String(data[field])
      if ($(id).textContent !== text) $(id).textContent = text
    }
    if (data.health !== undefined) {
      const h = clamp(Math.ceil(data.health), 0, 100)
      $('opHP').textContent = (seaMission() ? 'Hull ' : 'Health ') + h + '%'
      $('opBar').style.width = h + '%'
      $('opBar').style.backgroundColor = h <= 30 ? '#ff6346' : '#a7f1dc'
    }
    $('fieldHit').style.opacity = clamp(data.damage || 0, 0, 1)
  }
  function frame(t, dt) {
    if (inField()) {
      if (held.has('Tab') && $('fieldMap') && !$('fieldMap').hidden) dt *= 0.18
      elapsed += dt
      $('opTime').textContent = stamp(Math.floor(elapsed)) + '   /   ESC  '
      updateSound()
      active.update(dt)
      taps.clear()
      mx = my = 0
    } else if (state !== 'pause') moduleForMode().preview(t)
  }
  function press(k) {
    if (!held.has(k)) taps.add(k)
    held.add(k)
  }
  addEventListener(
    'keydown',
    (e) => {
      if (!inField() || e.code === 'Escape' || e.altKey || e.metaKey) return
      if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab') e.preventDefault()
      if (!e.repeat) press(e.code)
    },
    true,
  )
  addEventListener('keyup', (e) => held.delete(e.code))
  addEventListener('mousedown', (e) => {
    if (!inField()) return
    if (e.button === 0) press('Fire')
    if (e.button === 2) press('Aim')
    capture()
  })
  addEventListener('mouseup', (e) => held.delete(e.button === 2 ? 'Aim' : 'Fire'))
  addEventListener('contextmenu', (e) => {
    if (inField()) e.preventDefault()
  })
  addEventListener('mousemove', (e) => {
    if (!inField() || seaMission()) return
    mx += clamp(e.movementX || 0, -150, 150)
    my += clamp(e.movementY || 0, -150, 150)
  })
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === renderer.domElement) wasLocked = true
    else if (wasLocked && inField()) pause()
  })
  return {
    begin,
    menu,
    navigate,
    abandon,
    pause,
    finish,
    frame,
    layer,
    hud,
    down: (k) => held.has(k) || (k === 'Fire' && held.has('Space')),
    pressed: (k) => taps.has(k) || (k === 'Fire' && taps.has('Space')),
    get level() {
      return Number(level.value)
    },
    get mouseX() {
      return mx
    },
    get mouseY() {
      return my
    },
    sound: tone,
    noise: noiseHit,
  }
})()
