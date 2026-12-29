// Solo air missions. Co-op has its own authoritative simulation.
const airDirector = (() => {
  const profiles = [
    { cooldown: 0.73, rush: 0.72, dodge: 23, motion: 0.66, reserve: 1.38 },
    { cooldown: 1, rush: 1, dodge: 36, motion: 1, reserve: 1 },
    { cooldown: 1.32, rush: 1.23, dodge: 44, motion: 1.31, reserve: 0.85 },
  ]
  let profile = profiles[1]
  let launchTime = -1,
    releaseHeight = 0,
    hintUntil = 0,
    idle = 0,
    serial = 0
  const hud = $('hud')
  const intro = document.createElement('div')
  const cue = document.createElement('div')
  intro.style.cssText =
    'position:absolute;inset:0;visibility:visible;background:linear-gradient(#05111d99,transparent 25% 65%,#031019e6);border-block:3vh solid #061017'
  intro.innerHTML = `
    <div style="position:absolute;bottom:6%;left:5%;right:5%;display:flex;align-items:end;justify-content:space-between;gap:10px">
      <div><strong style="color:#ffb377;letter-spacing:2px"></strong>
        <div style="font:800 clamp(26px,4vw,68px) Display;letter-spacing:0"></div>
        <div style="font-size:clamp(10px,1.2vw,14px);color:#d2e5ef;max-width:60vw"></div>
      </div>
      <div style="font-size:11px">Enter &nbsp; / &nbsp; Skip</div>
    </div>`
  const [phase, title, goal] = intro.firstElementChild.firstElementChild.children
  cue.style.cssText =
    'position:absolute;top:23%;left:50%;transform:translateX(-50%);background:#351a10cc;padding:6px 12px;color:#ffd08a;border-bottom:2px solid currentColor;text-align:center;font-size:12px'
  intro.hidden = cue.hidden = true
  hud.append(intro, cue)
  const instructions = [
    'Click to fire • Right mouse to zoom • Space fires on lock',
    'Follow the convoy • Keep the ship afloat',
    'G for door gun • Q / E to bank • X to jam',
    'Choose 1 for medicine or 2 for parts • M for dispatch',
    'Survive five waves • Hold B at the depot to reload',
  ]
  const agents = enemies.map(() => ({
    tag: NaN,
    role: 0,
    target: V(),
    warned: false,
    sidestep: 0,
    reaction: 0,
  }))
  function reset() {
    if (launchTime >= 0) {
      heli.position.y = releaseHeight
      sling.scale.y = 1
    }
    launchTime = -1
    intro.hidden = cue.hidden = true
    hud.style.removeProperty('visibility')
  }
  function init(level) {
    profile = profiles[level] || profiles[1]
    idle = hintUntil = 0
    serial = Math.floor(Math.random() * 3)
    agents.forEach((a) => {
      a.tag = NaN
    })
    launchTime = 0
    releaseHeight = heli.position.y
    title.textContent = story.title
    goal.textContent = instructions[mode]
    if (mode === 3) for (let i = 0; i < 2; i++) supply.limit[i] *= profile.reserve
  }
  const smooth = T.MathUtils.smoothstep
  const focus = V()
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  function launch(dt) {
    if (launchTime < 0) return false
    // First contact and reserve clocks start only once control passes to the pilot.
    launchTime += dt
    if (
      elapsed > 0 ||
      launchTime >= 3.6 ||
      keys.size > 0 ||
      rescueSeat.active ||
      gunner.shooting ||
      reducedMotion.matches
    ) {
      reset()
      return false
    }
    const t = launchTime,
      rise = smooth(t, 0.65, 3.6),
      blend = smooth(t, 0.24, 3.6)
    const height = T.MathUtils.lerp(13.46, releaseHeight, rise)
    hud.style.visibility = 'hidden'
    intro.hidden = false
    phase.textContent =
      (mode === 3 ? 'Frost Isles' : 'Vik Sound') +
      (t < 0.65 ? '   /   Deck ready' : t < 2.9 ? '   /   Lifting off' : '   /   Airborne')
    heli.position.y = height
    heli.visible = true
    body.rotation.x = -0.057 * Math.sin(Math.PI * rise)
    sling.scale.y = clamp((height - 12.16) / 6, 0.21, 1)
    const angle = -1.49 * (1 - blend) + yaw
    const dist = T.MathUtils.lerp(19, 29, blend) * clamp(0.96 / camera.aspect, 1, 2)
    camera.position.set(
      heli.position.x + Math.sin(angle) * dist,
      height + 2.4 + 6 * blend,
      heli.position.z + Math.cos(angle) * dist,
    )
    focus.copy(heli.position)
    focus.x -= Math.sin(yaw) * 100 * blend ** 4
    focus.z -= Math.cos(yaw) * 100 * blend ** 4
    focus.y -= 5 * blend ** 4
    camera.lookAt(focus)
    camera.updateMatrixWorld()
    if (motor) {
      motor.frequency.setTargetAtTime(10 + 6 * smooth(t, 0, 1), audio.currentTime, 0.1)
      whine.frequency.setTargetAtTime(64 + 24 * smooth(t, 0, 1.7), audio.currentTime, 0.1)
    }
    return true
  }
  const relative = V()
  function before(dt) {
    const pilot = heli.position
    idle = velocity.length() < 9 ? Math.min(8, idle + dt) : Math.max(0, idle - dt * 3)
    let incoming = Infinity
    for (let i = 0; i < enemies.length; i++) {
      const d = enemies[i],
        a = agents[i]
      if (!d.visible) continue
      if (d.phase !== a.tag) {
        a.tag = d.phase
        a.role = serial++ % 3
        a.warned = false
        a.reaction = a.sidestep = 0
      }
      const convoy = mode === 1 || (mode === 3 && (i === 2 || i === 7) && !supply.arrival)
      relative.copy(convoy ? ship.position : pilot).sub(d.position)
      if (convoy) relative.y += 14
      const distance = relative.length()
      relative.normalize()
      const strength = dt * profile.motion
      const angle = d.phase + elapsed * (a.role === 1 ? 1.7 : 0.9)
      let drift = 0,
        closure = 0,
        climb = 0
      if (convoy) {
        // Separate the formation on approach and give each craft a distinct rhythm.
        const free = smooth(distance, 55, 220)
        drift = [8, -11, 6][a.role] * Math.cos(angle * 0.62) * free
        climb = Math.sin(angle * 0.72) * free * 4
        closure = (profile.rush - 1) * (wave === 1 ? 27 : 33) + free * Math.sin(angle) * 6
        if (counterActive && pilot.distanceToSquared(d.position) < 360 * 360) closure *= 0.12
      } else {
        // Circlers spread when the pilot stays still, skimmers change elevation
        // and runners briefly peel away once the pilot locks onto them.
        const still = smooth(idle, 1.3, 6)
        if (a.role === 0) drift = (i % 2 ? 1 : -1) * (8 + still * 14)
        if (a.role === 1) climb = Math.sin(angle) * 17 + clamp((pilot.y - d.position.y) * 0.27, -6, 6)
        if (a.role === 2) {
          a.reaction -= dt
          if (a.reaction <= 0 && lockTarget === d && !d.warn) {
            a.reaction = 5.5
            a.sidestep = 1.45
          }
          if (a.sidestep > 0) {
            a.sidestep -= dt
            drift = (i % 2 ? -1 : 1) * 26 * Math.sin(Math.PI * clamp(a.sidestep / 1.45, 0, 1))
          }
        }
        closure = smooth(distance, 135, 260) * (21 * (profile.rush - 1) + still * 5)
        if (counterActive) closure -= 9
        if (d.warn) {
          if (!a.warned) {
            a.target.copy(pilot)
            a.warned = true
          }
          const escaped = a.target.distanceToSquared(pilot) >= profile.dodge ** 2
          if (escaped && !counterActive && d.cool <= dt) {
            // The drone fires at the old marker. Moving during the warning avoids the hit.
            fx(d.position, a.target, true)
            d.cool = 4.4
            d.warn = false
            hintUntil = elapsed + 0.82
          } else if (!counterActive && !escaped) incoming = Math.min(incoming, d.cool)
        } else {
          a.warned = false
          d.cool -= dt * (profile.cooldown - 1)
        }
      }
      d.position.x += -relative.z * drift * strength
      d.position.z += relative.x * drift * strength
      d.position.addScaledVector(relative, closure * dt)
      d.position.y = clamp(d.position.y + climb * strength, convoy ? 10 : 32, 150)
    }
    cue.hidden = !Number.isFinite(incoming) && hintUntil <= elapsed
    if (!cue.hidden) {
      cue.style.color = Number.isFinite(incoming) ? '#ffd08a' : '#a0ffc7'
      cue.textContent = Number.isFinite(incoming)
        ? 'Move to evade  /  ' + Math.max(0, incoming).toFixed(1) + ' s'
        : 'Evaded'
    }
  }
  function after(dt) {
    // A safe interval after a successful jam lets pilots return to the objective.
    if (counterActive > 0 && counterActive <= dt) {
      for (const d of enemies) if (d.visible && !d.warn) d.cool = Math.max(d.cool, 2)
    }
  }
  return { init, reset, launch, before, after }
})()
