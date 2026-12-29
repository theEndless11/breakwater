// Save only completed chapters. A retry never consumes a previous reward.
const story = (() => {
  const ids = [5, 9, 2, 10, 7],
    storage = 'breakwater.nightwatch.v1'
  const chapters = [
    [
      '05:40',
      'Dock district',
      'The last shipment',
      'The hospital is on backup power. Mara’s truck is waiting for a generator aboard the missing carrier Kestrel. Find the market radio, connect it at Transit and hold the relay for 15 seconds. Then board Ivo’s helicopter at North Pier.',
      'Mara',
      'I lost Kestrel’s signal. Follow the arrows to the market and press E at the radio. You can leave the patrol behind.',
    ],
    [
      '06:05',
      'Kestrel  /  Flight deck',
      'Hostile deck',
      'Raiders have seized the aircraft carrier Kestrel. Restore power and communications on the flight deck in either order, then capture the bridge station.',
      'Ivo',
      'I marked both terminals. Get them online and take the bridge.',
    ],
    [
      '06:40',
      'Vik Sound',
      'A voice on deck',
      'Kestrel’s engineers are trapped on the ferry. Press G to take the door gun. When a missile closes in, hold Q or E to bank, click it or jam with X. Flying yourself? Hold B at each beacon.',
      'Mara',
      'I know that voice. That’s Nils, our chief engineer. Follow the green beacon and bring his crew back.',
    ],
    [
      '07:20',
      'Western channel',
      'Take the helm',
      'The engineers are back. Secure the bridge station, take command of Kestrel and steer through three buoy gates to North Pier.',
      'Ivo',
      'Kestrel has power again. Get to the bridge. We have a narrow window to reach port.',
    ],
    [
      '08:10',
      'North Pier',
      'The last mile',
      'Kestrel made port. The generator is on Relief 12. Walk the truck through three checkpoints before the hospital loses power.',
      'Mara',
      'I’ve got the generator. Walk beside Relief 12 and press E at each stop when the road is clear.',
    ],
  ]
  let active = false,
    radioEnd = 0,
    result = 0,
    chapter = 0,
    saved = [],
    finished = false
  const radio = $('storyRadio')
  const arrivals = [
    '',
    'North Pier  →  Kestrel   /   Ivo is landing you on the flight deck.',
    'Bridge secured   /   The crew sent a distress call from the ferry.',
    'Crew rescued   /   Nils has restarted the engines. The helm is yours.',
    'Kestrel docked   /   Mara has loaded the generator onto Relief 12.',
  ]
  const destinations = [
    'Enter the district',
    'Land on Kestrel',
    'Fly the rescue',
    'Return to Kestrel',
    'Escort Relief 12',
  ]
  let transfer = 0,
    previous = 0
  function stopTimer() {
    transfer = 0
    $('waitHere').hidden = true
    $('launch').removeAttribute('style')
    if (active && state === 'menu' && !finished)
      $('launch').innerHTML = destinations[chapter] + ' <span>Enter →</span>'
  }
  $('waitHere').onclick = () => {
    stopTimer()
    $('waitHere').blur()
  }
  addEventListener(
    'keydown',
    (e) => {
      if (transfer && e.code === 'Escape') {
        e.stopImmediatePropagation()
        stopTimer()
      }
    },
    true,
  )
  addEventListener('blur', () => {
    if (transfer) stopTimer()
  })
  try {
    const data = JSON.parse(localStorage.getItem(storage))
    if (
      Array.isArray(data) &&
      data.length <= ids.length &&
      data.every(
        (r) =>
          Number.isFinite(r?.time) &&
          r.time >= 0 &&
          Number.isFinite(r.score) &&
          r.score >= 0 &&
          r.score <= 100,
      )
    )
      saved = data
  } catch {}
  function save() {
    try {
      localStorage.setItem(storage, JSON.stringify(saved))
    } catch {}
  }
  function open() {
    finished = saved.length === ids.length
    chapter = Math.min(saved.length, ids.length - 1)
    choose(ids[chapter], true)
  }
  function select(enabled) {
    if (transfer) stopTimer()
    active = enabled
    radio.hidden = true
    if (!enabled) finished = false
  }
  function speak(name, line) {
    if (!active || state !== 'play') return
    radio.firstElementChild.textContent = name + '  /  COMMS'
    radio.lastElementChild.textContent = line
    radioEnd = elapsed + 4.8
    radio.hidden = false
  }
  function begin() {
    if (transfer) stopTimer()
    if (!active) return
    if (finished) {
      saved = []
      save()
      open()
    }
    result = radioEnd = 0
    radio.hidden = true
  }
  function update() {
    if (!active) return
    if (transfer && state === 'menu') {
      if (
        document.hidden ||
        $('manual').open ||
        $('lobby').open ||
        !$('viewer').hidden ||
        document.activeElement === $('level')
      )
        stopTimer()
      else {
        const now = performance.now()
        transfer -= Math.min(0.2, (now - previous) / 1000)
        previous = now
        if (transfer <= 0) {
          stopTimer()
          deploy()
          return
        }
        $('launch').style.backgroundImage =
          'linear-gradient(90deg,#ffffff42 ' + (1 - transfer / 12) * 100 + '%,transparent 0)'
        const hint = $('launch').querySelector('span')
        if (hint) hint.textContent = 'Starts in ' + Math.ceil(transfer) + 's  /  Enter'
      }
    }
    if (state !== 'play') {
      radio.hidden = true
      return
    }
    if (!radioEnd && elapsed > 0.5) speak(...chapters[chapter].slice(4))
    radio.hidden = elapsed >= radioEnd
  }
  function complete() {
    if (!active || mode !== ids[chapter] || chapter !== saved.length) return
    saved.push({
      time: Math.ceil(elapsed),
      score: mode === 5 ? fieldSupplies.collected : mode === 2 ? Math.ceil(hp) : result,
    })
    save()
    open()
    if (!finished) {
      transfer = 12
      previous = performance.now()
    }
  }
  const score = (i) => (active ? saved[i]?.score || 0 : 0)
  function paint() {
    $('menu').classList.toggle('story', active)
    $('menu').classList.toggle('chapter', active && chapter > 0 && state === 'menu')
    $('storyPanel').hidden = !active
    $('storySwitch').hidden = state === 'pause' || !!coop.role
    $('storySwitch').textContent = active ? 'Single missions' : 'Story  /  Night Watch'
    $('browseHint').hidden = active
    if (!active || state === 'play') return
    for (const id of ['tabs', 'theaters', 'fieldChapters', 'nextOp']) $(id).hidden = true
    const [time, place, title, description] = chapters[chapter]
    $('handoff').hidden = !chapter || finished || state !== 'menu'
    $('handoff').textContent = arrivals[chapter]
    $('waitHere').hidden = !transfer
    const seconds = saved.reduce((a, b) => a + b.time, 0)
    $('storyLine').innerHTML = ids
      .map(
        (id, i) =>
          '<span class="' +
          (i < saved.length ? 'done' : i === chapter ? 'current' : '') +
          '">' +
          ['Street', 'Deck', 'Rescue', 'Helm', 'Convoy'][i] +
          '</span>',
      )
      .join('')
    $('storyTitle').textContent = finished ? 'Power restored' : title
    $('storyMeta').textContent = finished
      ? '05 / 05     •     ' + stamp(seconds)
      : time + ' Z   /   ' + place
    const carry = [
      'Collect cyan cases for extra supplies on the carrier.',
      score(0)
        ? 'Relay online  /  +' + score(0) + ' deck supplies'
        : 'Relay online  /  Standard supplies',
      'Deck health ' +
        score(1) +
        '%  /  ' +
        (score(1) >= 65 ? 'Patrol located • one fewer drone' : 'Full patrol overhead'),
      'Aircraft ' +
        score(2) +
        '%  /  ' +
        (score(2) >= 60 ? 'Extra time in the channel' : 'Standard crossing time'),
      'Kestrel ' + score(3) + '%  /  +' + Math.ceil(score(3) / 50) + ' field supplies',
    ]
    $('storyCarry').textContent = finished
      ? 'Relief 12 arrived with ' + score(4) + '% integrity'
      : carry[chapter]
    if (state === 'pause') return
    $('status').textContent =
      state === 'lost'
        ? 'Night Watch   /   Checkpoint failed'
        : finished
          ? 'Night Watch   /   Complete'
          : 'Operation Night Watch   /   0' + (chapter + 1) + ' of 05'
    if (state !== 'lost')
      $('brief').textContent = finished
        ? 'Mara called from the hospital. The lights are back on. The night shift can finally turn off the backup generator.'
        : description
    $('levelRow').hidden = finished
    if (chapter && state === 'menu') {
      $('storyMeta').textContent += '   /   ' + stamp(seconds) + ' elapsed'
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        $('menu')
          .querySelector('main')
          .animate(
            [
              { opacity: 0, transform: 'translateY(12px)' },
              { opacity: 1, transform: 'translateY(0)' },
            ],
            { duration: 650, easing: 'ease-out' },
          )
      }
    }
    const label = finished
      ? 'Play story again'
      : state === 'lost'
        ? 'Retry checkpoint'
        : chapter
          ? destinations[chapter]
          : 'Start story'
    $('launch').innerHTML = label + ' <span>Enter &nbsp; →</span>'
  }
  $('storySwitch').onclick = () => {
    if (active) choose(mode)
    else open()
    document.activeElement?.blur()
  }
  return {
    open,
    select,
    begin,
    update,
    complete,
    paint,
    speak,
    score,
    get active() {
      return active
    },
    get title() {
      return active ? chapters[chapter][2] : missions[mode][0]
    },
    get progress() {
      return active ? '0' + (chapter + 1) + ' / 05   ·   ' : ''
    },
    report(value) {
      result = Math.ceil(value)
    },
  }
})()
