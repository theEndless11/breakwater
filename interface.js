// Presentation, keyboard navigation and local campaign history.
const historyKey = 'breakwater.campaign.v2'
let records = missions.map(() => null),
  lastScene = '',
  painted = false
const orbit = { x: 0, y: 0, tx: 0, ty: 0 }
addEventListener('pointermove', (e) => {
  orbit.tx = e.clientX / innerWidth - 0.5
  orbit.ty = e.clientY / innerHeight - 0.5
})
try {
  const saved = JSON.parse(localStorage.getItem(historyKey))
  if (Array.isArray(saved)) records = records.map((_, i) => saved[i] || null)
} catch {}
const missionRows = [...document.querySelectorAll('#tabs button')]
const headingLabels = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const marks = Array.from({ length: 11 }, () => {
  const el = document.createElement('span')
  $('tape').appendChild(el)
  return el
})
function updateUI(t, dt) {
  if (!painted) {
    painted = true
    requestAnimationFrame(() => {
      if (!$('bootmsg').dataset.error) $('boot').style.opacity = '0'
    })
  }
  const sceneKey = state + '-' + mode + '-' + story.active
  if (sceneKey !== lastScene) {
    lastScene = sceneKey
    if (state === 'won') {
      records[mode] = Math.min(records[mode] || Infinity, Math.ceil(elapsed))
      try {
        localStorage.setItem(historyKey, JSON.stringify(records))
      } catch {}
    }
    $('completed').textContent = records.filter(Boolean).length + ' / ' + missions.length + ' completed'
    document.querySelector('.locator').innerHTML =
      '<i></i>' +
      (mode === 3 ? 'FROST ISLES &nbsp; / &nbsp; SECTOR 12' : 'VIK SOUND &nbsp; / &nbsp; SECTOR 07')
    document.querySelector('aside div:last-child').textContent =
      mode === 3
        ? '67° 14′ N   18° 06′ W   ·   17:20 Z'
        : '64° 08′ N   21° 56′ W   ·   ' + (mode === 1 ? '22:40' : '06:40') + ' Z'
    $('record').textContent = records[mode]
      ? 'Best time   ' +
        Math.floor(records[mode] / 60) +
        ':' +
        String(records[mode] % 60).padStart(2, '0')
      : ''
    missionRows.forEach((b, i) => {
      b.classList.toggle('done', !!records[i])
      b.setAttribute('aria-pressed', mode === i)
    })
    $('callsign').textContent = '0' + (mode + 1) + '  /  ' + story.title
    ops.menu()
    story.paint()
    $('status').style.color = state === 'lost' ? '#ff6642' : ''
    if (state !== 'play' && state !== 'pause') {
      camera.fov = 52
      camera.updateProjectionMatrix()
    }
  }
  if (mode >= 5) return
  if (state !== 'play') {
    if (state !== 'pause') {
      orbit.x = T.MathUtils.damp(orbit.x, orbit.tx, 3, dt)
      orbit.y = T.MathUtils.damp(orbit.y, orbit.ty, 3, dt)
      const angle = 0.82 + Math.sin(t * 0.145) * 0.13 + orbit.x * 0.18
      const dist = Math.max(17.5, 32 / camera.aspect)
      camera.position.set(
        -Math.sin(angle) * dist,
        84.7 + Math.sin(t * 0.27) * 1.15 + orbit.y * 2.5,
        -Math.cos(angle) * dist,
      )
      camera.lookAt(heli.position)
      camera.rotateY(Math.min(0.39, 0.131 * camera.aspect))
      camera.rotateX(-0.035)
    }
    return
  }
  const bearing = (360 - (((rescueSeat.bearing * 180) / Math.PI) % 360)) % 360
  $('heading').textContent = String(Math.round(bearing) % 360).padStart(3, '0') + '°'
  marks.forEach((m, i) => {
    const tick = Math.floor(bearing / 15) + i - 5
    const deg = (tick * 15 + 360) % 360
    m.style.left = ((tick * 15 - bearing) * 70) / 15 + 'px'
    const text = deg % 45 === 0 ? headingLabels[deg / 45] : String(deg)
    if (m.textContent !== text) m.textContent = text
  })
  $('life').style.width = clamp(hp, 0, 100) + '%'
  $('life').style.background = hp < 35 ? '#ff7044' : ''
  $('thermal').style.width = clamp(heat, 0, 100) + '%'
  $('thermal').style.background = jam ? '#ff3614' : ''
  $('canopy').hidden = !first || rescueSeat.active
  if (first) {
    $('airspeedNeedle').setAttribute(
      'transform',
      'rotate(' + (velocity.length() * 1.32 - 68) + ' 431 787)',
    )
    $('altNeedle').setAttribute('transform', 'rotate(' + (heli.position.y * 0.94 - 105) + ' 969 787)')
    $('pitchLadder').style.transform =
      'translate(-50%,-50%) rotate(' + -bank * 0.47 + 'rad) translateY(' + pitch * 50 + 'vh)'
  }
  if (!$('way').hidden) {
    const wx = parseFloat($('way').style.left),
      wy = parseFloat($('way').style.top)
    const dx = (Math.abs(wx - parseFloat($('target').style.left)) * innerWidth) / 100
    const dy = (Math.abs(wy - parseFloat($('target').style.top)) * innerHeight) / 100
    if (lockTarget && dx < 115 && dy < 70)
      $('way').style.top = clamp(parseFloat($('target').style.top) - 6900 / innerHeight, 23, 78) + '%'
  }
  if (lockTarget)
    $('target').firstElementChild.textContent =
      'LOCK  ' + Math.round(lockTarget.position.distanceTo(heli.position)) + ' M'
}
$('help').onclick = () => $('manual').showModal()
$('close').onclick = () => $('manual').close()
$('manual').onclose = () => $('help').blur()
$('expand').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    $('expand').title = 'Full screen unavailable. Try F11.'
  }
  $('expand').blur()
}
addEventListener(
  'keydown',
  (e) => {
    if ($('manual').open || $('lobby').open) {
      e.stopImmediatePropagation()
      return
    }
    if (state === 'play' || e.target.tagName === 'SELECT') return
    if (e.target.tagName === 'BUTTON' && ['Space', 'Enter'].includes(e.code)) {
      e.stopImmediatePropagation()
      return
    }
    if (e.code === 'KeyH') $('manual').showModal()
    else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      ops.navigate(e.code)
    } else return
    e.preventDefault()
  },
  true,
)
// Start after the scene, controls and presentation layer are ready.
story.open()
requestAnimationFrame(frame)
