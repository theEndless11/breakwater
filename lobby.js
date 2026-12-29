// Room controls are separate from the game loop. Only the leader starts a round.
const squad = (() => {
  const panel = $('lobby')
  let last = '',
    opening = false,
    exit = false
  const local = location.protocol === 'file:'
  function present() {
    if (!panel.open) panel.showModal()
    last = ''
    update()
  }
  function show() {
    if (state === 'pause') return
    $('operation').value = String(mode === 1 || mode === 4 ? mode : 0)
    exit = false
    present()
  }
  function confirmExit() {
    keys.clear()
    exit = true
    present()
  }
  function back() {
    if (exit && coop.active) {
      exit = false
      panel.close()
      return
    }
    coop.leave()
    panel.close()
    $('online').blur()
  }
  panel.oncancel = (e) => {
    e.preventDefault()
    back()
  }
  $('online').onclick = show
  $('stay').onclick = back
  $('leaveRoom').onclick = () => {
    exit = false
    back()
  }
  async function connect(host) {
    if (opening) return
    opening = true
    // Unlock audio during the user's gesture, before the other pilot starts the round.
    startAudio()
    if (gain) gain.gain.value = 0
    try {
      if (host) await coop.create(Number($('operation').value))
      else await coop.join($('invite').value)
    } finally {
      opening = false
      last = ''
      update()
    }
  }
  $('createRoom').onclick = () => connect(true)
  $('joinForm').onsubmit = (e) => {
    e.preventDefault()
    connect(false)
  }
  $('invite').oninput = () => {
    $('invite').value = $('invite')
      .value.toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
  }
  $('startRoom').onclick = () => {
    if (coop.start()) {
      panel.close()
      exit = false
    }
  }
  function refresh() {
    const { phase, role, mission, connected, code, error } = coop
    const playing = phase === 'playing',
      finished = phase === 'ended',
      waiting = phase === 'waiting'
    if (!playing) exit = false
    if (playing && !exit) {
      if (panel.open) panel.close()
      return
    }
    if ((finished || error) && !panel.open) panel.showModal()
    if (!panel.open) return
    const host = role === 'host',
      room = !!role && !exit
    $('offlineSetup').hidden = !local
    $('matchSetup').hidden = local || room || exit
    $('flightRoom').hidden = !room
    $('leaveFlight').hidden = !exit
    $('roomTitle').textContent = exit
      ? 'Leave flight?'
      : finished
        ? state === 'won'
          ? 'Mission complete'
          : 'Mission failed'
        : room
          ? missions[mission][0]
          : 'Co-op flight'
    $('leaveRoom').textContent = role ? 'Leave room ×' : 'Back ×'
    $('roomCode').textContent = code
    $('roomMessage').textContent = error || (opening ? 'Contacting server…' : '')
    $('createRoom').disabled = $('joinRoom').disabled = opening
    $('seatOne').textContent = '01  /  Lead' + (host ? '  •  You' : '')
    $('seatTwo').textContent = '02  /  ' + (waiting ? 'Waiting…' : host ? 'Wing' : 'Wing  •  You')
    $('startRoom').hidden = !host
    $('startRoom').disabled = !connected
    $('startRoom').textContent = finished
      ? 'Fly again →'
      : waiting
        ? 'Waiting for pilot'
        : 'Deploy together →'
    $('roomDetails').textContent = finished
      ? $('brief').textContent + (host ? '' : ' Waiting for the lead pilot.')
      : waiting
        ? 'Have your partner open this server on the same network and join with the code above.'
        : (host ? 'Both pilots are ready. ' : 'Waiting for the lead pilot to launch. ') +
          'Shared hull. Separate fuel and ammo. Press P to mark a target.'
  }
  function update() {
    $('online').disabled = state === 'pause'
    const key = [
      coop.phase,
      coop.role,
      coop.connected,
      coop.mission,
      coop.error,
      coop.code,
      state,
      exit,
      opening,
    ].join('|')
    if (last !== key) {
      last = key
      refresh()
    }
    $('wingman').hidden = !coop.active || !coop.peer.visible
    $('ping').hidden = !coop.active || !coop.mark
    $('uplink').hidden = !coop.active
    if (!coop.active) return
    $('health').textContent = 'Team hull ' + Math.ceil(Math.max(0, hp)) + '%  /  Esc leave'
    const link = coop.jamming ? 'Jammer active' : coop.servicing ? 'Partner at depot' : 'P mark'
    $('uplink').textContent =
      coop.error || (coop.guest ? 'Wing' : 'Lead') + '  •  ' + coop.latency + ' ms   /   ' + link
    if (coop.peer.visible) {
      guide($('wingman'), coop.peer.position)
      $('wingman').textContent =
        '◆ ' +
        (coop.guest ? 'Lead' : 'Wing') +
        ' ' +
        Math.round(heli.position.distanceTo(coop.peer.position)) +
        ' M'
    }
    if (coop.mark) {
      guide($('ping'), coop.mark)
      $('ping').textContent = '◇ Mark ' + Math.round(heli.position.distanceTo(coop.mark)) + ' M'
      dot(coop.mark, '#ffe57c')
    }
  }
  return { update, confirmExit }
})()
