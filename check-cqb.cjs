// Close-quarters checks. An autopilot plays through the same key and mouse state a person uses,
// with the game clock stepped by hand so minutes of play take seconds.
//   node check-cqb.cjs run|move|mission|range|goodboy|net|campaign     (no argument: all of them, one after another)
// The parts are independent, so they can also be started side by side. Set CHROME_PATH as for check.cjs.
const { spawn } = require('child_process'),
  assert = require('node:assert/strict'),
  fs = require('fs'),
  os = require('os'),
  path = require('path')
const delay = (ms) => new Promise((r) => setTimeout(r, ms))

async function browser() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cqb-'))
  const chrome = spawn(
    process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new', '--no-first-run', '--mute-audio', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--remote-debugging-pipe', '--window-size=1280,720', '--user-data-dir=' + folder, 'about:blank'],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true },
  )
  let n = 0, buf = ''
  const pending = {}, errors = []
  chrome.stdio[4].on('data', (d) => {
    buf += d
    for (let i; (i = buf.indexOf('\0')) >= 0; ) {
      const m = JSON.parse(buf.slice(0, i))
      buf = buf.slice(i + 1)
      if (m.id) pending[m.id]?.(m.result || m.error)
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value || a.description).join(' '))
    }
  })
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve) => {
      pending[++n] = resolve
      chrome.stdio[3].write(JSON.stringify({ id: n, method, params, sessionId }) + '\0')
    })
  async function page(url, setup, cqb = true) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' }),
      { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }),
      call = (method, params) => send(method, params, sessionId)
    await call('Runtime.enable')
    await call('Page.enable')
    if (setup) await call('Page.addScriptToEvaluateOnNewDocument', { source: setup })
    await call('Page.navigate', { url })
    const tab = {
      async run(expression) {
        const r = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
        if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
        return r.result.value
      },
      async until(expression, ms = 20000) {
        for (const start = Date.now(); !(await tab.run(expression)); await delay(40)) if (Date.now() - start > ms) throw Error('Timed out waiting for ' + expression)
      },
      async shot(name) {
        const { data } = await call('Page.captureScreenshot', { format: 'jpeg', quality: 86 }),
          file = path.join(process.env.SHOTS || folder, name + '.jpg')
        fs.writeFileSync(file, Buffer.from(data, 'base64'))
        console.log(file)
      },
    }
    if (!cqb) return tab
    await tab.until("typeof CQB!=='undefined'&&!!CQB.game?.map&&!document.querySelector('.menu-col button').disabled")
    // Headless Chrome restarts its graphics process early on; wait until the page is drawing again.
    await delay(400)
    await tab.until('!renderer.getContext().isContextLost()&&renderer.info.render.frame>5')
    await tab.run('(' + autopilot + ')()')
    return tab
  }
  return { page, errors, close: () => chrome.kill() }
}

// Runs in the page.
function autopilot() {
  const g = CQB.game, { angDiff } = CQB.util
  window.sim = {
    log: { top: 0, raise: [], minWind: 1, stuck: 0 },
    keys(...on) { g.input.keys.clear(); for (const k of on) g.input.keys.add(k) },
    step(n = 1, dt = 1 / 60) {
      g.paused = true // the page's own loop only draws
      for (let i = 0; i < n && g.running; i++) { g.tick(dt); g.input.endFrame() }
    },
    face(x, y, z, dt) {
      const L = g.local, e = g.camera.position, dx = x - e.x, dz = z - e.z
      const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(y - e.y, Math.hypot(dx, dz)), max = 9 * dt, d = angDiff(L.yaw, yaw)
      L.yaw += Math.max(-max, Math.min(max, d)); L.pitch += Math.max(-max, Math.min(max, pitch - L.pitch))
      return Math.hypot(d, pitch - L.pitch)
    },
    // One decision and one frame.
    drive() {
      const L = g.local, m = g.map, dt = 1 / 60, i = g.input, log = sim.log
      const seen = g.bots.filter((b) => b.kind === 'hostile' && b.active && m.los(g.camera.position, { x: b.pos.x, y: 1.3, z: b.pos.z }) && Math.hypot(b.pos.x - L.pos.x, b.pos.z - L.pos.z) < 16)
        .sort((a, b) => Math.hypot(a.pos.x - L.pos.x, a.pos.z - L.pos.z) - Math.hypot(b.pos.x - L.pos.x, b.pos.z - L.pos.z))[0]
      sim.keys(); i.mouse.left = i.mouse.right = false
      if (seen) {
        sim.sawT = (sim.sawT || 0) + dt
        const off = sim.face(seen.pos.x, seen.state === 'holding' ? 1.6 : 1.32 - 0.5 * (seen.crouch || 0), seen.pos.z, dt)
        // Rifle dry in a fight: go to the pistol, or reload if that's dry too.
        if (!L.gun.mag && !L.gun.chamber && L.equipT <= 0 && L.reloadT <= 0) i.pressed.add(L.lo.current === 'm4' ? 'Digit2' : 'KeyR')
        else if (L.jam && L.clearT <= 0) i.pressed.add('KeyJ')
        if (sim.sawT > 0.16 && off < 0.05 && L.fireCd <= 0) { i.mouse.leftPressed = true; if (L.raiseT > 0) log.raise.push(L.raiseT) }
      } else {
        sim.sawT = 0
        if (L.lo.current !== 'm4' && L.lo.guns.m4 && L.equipT <= 0) i.pressed.add('Digit1')
        else if (L.gun.mag < 8 && L.reloadT <= 0) i.pressed.add('KeyR')
        const here = m.areaAtWorld(L.pos.x, L.pos.z)
        const open = g.rooms.filter((r) => !r.cleared), inside = open.find((r) => r.area?.id === here || r.id === here)
        let goal
        if (inside) { const a = m.areaById(here), k = a.samples.findIndex((s, j) => !inside.seen.has(j)); if (k >= 0) goal = a.samples[k] }
        if (!goal && open.length) {
          const spots = open.map((r) => { const a = m.areaById(r.area?.id ?? r.id), c = m.spots(a); return c[c.length >> 1] }).map(([x, z]) => ({ x, z }))
          if (!sim.path || sim.repath-- <= 0) { sim.repath = 25; sim.path = spots.map((s) => m.findPath(L.pos.x, L.pos.z, s.x, s.z)).filter((p) => p?.length).sort((a, b) => a.length - b.length)[0]; sim.at = 0 }
        } else if (goal && (!sim.path || sim.repath-- <= 0)) { sim.repath = 25; sim.path = m.findPath(L.pos.x, L.pos.z, goal.x, goal.z); sim.at = 0 }
        else if (!goal) { const b = g.bots.find((b) => b.kind === 'hostile' && b.active); if (b && (!sim.path || sim.repath-- <= 0)) { sim.repath = 25; sim.path = m.findPath(L.pos.x, L.pos.z, b.pos.x, b.pos.z); sim.at = 0 } }
        const p = sim.path
        while (p && p[sim.at] && Math.hypot(p[sim.at].x - L.pos.x, p[sim.at].z - L.pos.z) < 0.5) sim.at++
        const w = p?.[sim.at]
        if (w) { const off = sim.face(w.x, 1.5, w.z, dt); if (Math.abs(off) < 0.9) sim.keys('KeyW', 'ShiftLeft') }
        else if (goal) sim.face(goal.x, 1.4, goal.z, dt)
        // A door it can't run through gets opened by hand.
        const moved = Math.hypot(L.pos.x - (sim.px ?? 0), L.pos.z - (sim.pz ?? 0)) / dt
        sim.px = L.pos.x; sim.pz = L.pos.z
        if (moved < 0.3) { if (++log.stuck % 40 === 0) i.pressed.add('KeyF') }
      }
      log.top = Math.max(log.top, L.speed); log.minWind = Math.min(log.minWind, L.wind)
      sim.step()
    },
    play(seconds) { for (let i = 0; i < seconds * 60 && g.running && !g.ended; i++) sim.drive(); return !g.running || g.ended },
  }
}
const start = async (tab, act, map, extra = '') => {
  await tab.run(`document.querySelector('[data-act=${act}]').click();{const m=document.getElementById('map-pick');m.value='${map}';m.dispatchEvent(new Event('change'))}${extra}`)
  await tab.until(`CQB.game.map.layout==='${map}'&&!document.getElementById('start-btn').disabled`)
  await tab.run("document.getElementById('start-btn').click()")
  await tab.until('CQB.game.running')
}
const here = 'file://' + (process.platform === 'win32' ? '/' : '') + __dirname.replace(/\\/g, '/') + '/cqb.html'

const parts = {
  // Whole timed runs on every map, played to the end.
  async run(b) {
    for (const map of (process.env.MAPS || 'killhouse,kestrel,alder,house,apartment').split(',')) {
      const tab = await b.page(here)
      await start(tab, 'run', map)
      await tab.run('CQB.game.local.god=0;sim.step(170)')
      await tab.until('renderer.info.render.frame>3')
      for (let i = 0; i < 16 && !(await tab.run('sim.play(10)')); i++) if (i === 0) await tab.shot(map)
      const r = await tab.run(`(()=>{const g=CQB.game;return{ended:g.ended,title:document.querySelector('#debrief h2')?.textContent,mark:document.querySelector('.grade small')?.textContent,runT:+g.runT.toFixed(1),par:g.par,splits:g.splits.length,rooms:g.rooms.length,bursts:g.metrics.bursts||0,hp:Math.round(g.local.hp),left:g.bots.filter(b=>b.kind==='hostile'&&b.active).length,top:+sim.log.top.toFixed(2),wind:+sim.log.minWind.toFixed(2),planted:sim.log.raise.length}})()`)
      console.log(map, JSON.stringify(r))
      assert.ok(r.ended, map + ': the run never finished')
      assert.ok(r.top > 4.6, map + ': never got up to a sprint')
      assert.ok(r.bursts > 0, map + ': no door was burst')
      await tab.shot(map + '-debrief')
    }
  },
  // The feel of it: sprint, plant, shoot; doors; breath; then the older, slower rules.
  async move(b) {
    const tab = await b.page(here)
    await start(tab, 'run', 'killhouse')
    const r = await tab.run(`(()=>{const g=CQB.game,L=g.local,out={};g.bots.forEach(b=>b.update=()=>{});g.team.update=()=>{}
      sim.keys('KeyW');sim.step(60);out.held=L.speed;sim.step(110)
      const put=(x,z,yaw)=>{L.pos.x=x;L.pos.z=z;L.yaw=yaw;L.pitch=0;L.vel.set(0,0,0);L.wind=1;sim.keys();sim.step(20)}
      put(3,9,-Math.PI/2);let t=0;while(L.speed<5&&t<200){sim.keys('KeyW','ShiftLeft');sim.step();t++}out.toSprint=t/60
      sim.step(40);out.sprint=L.speed;const n=L.gun.mag+L.gun.chamber;g.input.mouse.leftPressed=true;t=0
      while(L.gun.mag+L.gun.chamber===n&&t<60){sim.keys('KeyW','ShiftLeft');sim.step();t++}out.sprintToFire=t/60;out.fireSpeed=L.speed
      out.blown=1;for(let i=0;i<18*60;i++){if(L.pos.x>38)L.pos.x=4;sim.keys('KeyW','ShiftLeft');sim.step();out.blown=Math.min(out.blown,L.wind)}sim.keys();sim.step(60*9);out.back=L.wind
      const d=g.map.doors.find(d=>d.cx===4&&d.cy===7);g.map.setDoor(d,false,4.5,9);sim.step(60);out.shut=!d.open
      put(4.5,10,0);const h=g.bots.find(b=>b.kind==='hostile');h.pos.x=4.5;h.pos.z=3;h.state='idle';h.startleT=0;const b0=g.metrics.bursts||0
      for(let i=0;i<70&&!d.open;i++){sim.keys('KeyW','ShiftLeft');sim.step()}out.burst=(g.metrics.bursts||0)-b0;out.startled=h.startleT;return out})()`)
    console.log('move', JSON.stringify(r))
    assert.ok(r.held < 0.2, 'You can move before the run starts')
    assert.ok(r.toSprint > 0.25 && r.toSprint < 0.9, 'Sprint should build, not snap: ' + r.toSprint)
    assert.ok(r.sprint > 5.2, 'Sprint too slow: ' + r.sprint)
    assert.ok(r.sprintToFire > 0.12 && r.sprintToFire < 0.35, 'Sprint to first round: ' + r.sprintToFire)
    assert.ok(r.fireSpeed < r.sprint - 1, 'The shot should come as you plant')
    assert.ok(r.blown < 0.1 && r.back > 0.9, 'Breath should run out and come back')
    assert.ok(r.shut && r.burst === 1 && r.startled > 0.5, 'Bursting a door should open it and startle whoever faces it')
  },
  // A deliberate mission with a team, both units and every weapon.
  async mission(b) {
    for (const unit of ['swat', 'fsb']) {
      const tab = await b.page(here)
      await start(tab, 'team', 'kestrel', `;for(const [k,v] of [['unit','${unit}'],['mates','3'],['pace','deliberate']]){const e=document.getElementById(k);e.value=v;e.dispatchEvent(new Event('change'))}`)
      const r = await tab.run(`(()=>{const g=CQB.game,L=g.local,out={dynamic:g.dynamic,unit:g.unit,mates:g.team.mates.length,run:g.run};L.hurt=()=>{}
        const key=(k,n=30)=>{g.input.pressed.add(k);sim.step();sim.step(n)}
        L.gun.mag=12;key('KeyR',10);out.reloading=L.reloadT>0;sim.step(240);out.mag=L.gun.mag
        key('Digit2',60);out.pistol=L.lo.current;key('KeyR',150);key('KeyT',5);out.light=L.flashlight;key('KeyG',100);out.bangs=g.grenades.length+g.metrics.flashUsed;key('KeyV',30)
        for(const k of ['Digit4','Digit3','Digit6'])key(k,20);out.order=g.team.order
        sim.keys('KeyQ');sim.step(40);out.lean=L.lean;sim.keys('KeyC');g.input.pressed.add('KeyC');sim.step(40);sim.keys();out.crouch=L.crouch
        for(let i=0;i<40*60&&g.running&&!g.ended;i++)sim.step();out.down=g.bots.filter(b=>b.kind==='hostile'&&!b.active).length;out.matesUp=(g.team?.mates||[]).filter(m=>m.alive).length;out.ended=g.ended;return out})()`)
      console.log('mission', JSON.stringify(r))
      await tab.run('sim.keys();CQB.game.paused=false')
      await delay(500)
      await tab.shot('mission-' + unit)
      assert.equal(r.dynamic, false)
      assert.equal(r.unit, unit)
      assert.equal(r.mates, 3)
      assert.ok(r.reloading && r.mag === 30, 'Reload')
      assert.equal(r.pistol, 'glock')
      assert.ok(r.light && r.bangs > 0 && Math.abs(r.lean) > 0.5 && r.crouch > 0.5, 'Light, flashbang, lean and crouch')
      assert.ok(r.down > 0, 'The team never engaged anyone')
    }
  },
  async range(b) {
    const tab = await b.page(here)
    await tab.run("document.querySelector('[data-act=range]').click()")
    await tab.until('CQB.game.running&&!!CQB.game.range')
    const r = await tab.run(`(()=>{const g=CQB.game,L=g.local;sim.step(60);const p=g.range.targets.map(t=>t.mesh.getWorldPosition(new THREE.Vector3())).sort((a,b)=>a.distanceTo(L.pos)-b.distanceTo(L.pos)).find(p=>g.map.los(g.camera.position,p));for(let i=0;i<150;i++){sim.off=sim.face(p.x,p.y,p.z,1/60);sim.step()}
      for(let i=0;i<6;i++){sim.face(p.x,p.y,p.z,1);g.input.mouse.leftPressed=true;sim.step(20)}return{hits:g.metrics.hits+(+(/HITS (\\d+)/.exec(g.range.text())||[])[1]||0),targets:g.range.targets.length,shots:g.metrics.shots,text:g.range.text()}})()`)
    console.log('range', JSON.stringify(r))
    await tab.shot('range')
    assert.ok(r.targets > 3 && r.shots >= 5 && r.hits > 2)
  },
  // Every campaign level loads, and the hand-worked legs and reloads respond.
  async goodboy(b) {
    const tab = await b.page(here)
    await tab.run("document.querySelector('[data-act=goodboy]').click()")
    for (let level = 0; level < 4; level++) {
      if (level) await tab.run(`CQB.game.stopMission();CQB.game.gb.level=${level};CQB.game.gbCard(${level})`)
      await tab.until("CQB.game.screen==='gbcard'&&!document.getElementById('gb-go').disabled")
      await tab.run("document.getElementById('gb-go').click()")
      await tab.until(`CQB.game.running&&CQB.game.map.layout==='gb${level}'`)
      const r = await tab.run(`(()=>{const g=CQB.game,L=g.local;L.hurt=()=>{};const x=L.pos.x,z=L.pos.z;for(let i=0;i<10;i++){g.input.pressed.add(i%2?'KeyE':'KeyQ');sim.step(28)}
        const mag=L.gun.magOut;g.input.pressed.add('KeyX');sim.step(150);return{level:g.map.layout,manual:!!L.manual,dynamic:g.dynamic,walked:Math.hypot(L.pos.x-x,L.pos.z-z),dropped:L.gun.magOut,bots:g.bots.length}})()`)
      console.log('goodboy', JSON.stringify(r))
      await tab.shot('goodboy' + level)
      assert.ok(r.manual && !r.dynamic && r.walked > 0.5 && r.dropped && r.bots > 0)
    }
  },
  // Two players through Breakwater's own server. PeerJS's internet broker is swapped for a stand-in, so nothing leaves this machine.
  async net(b) {
    const server = require('./server.cjs').createServer()
    await new Promise((r) => server.listen(0, '127.0.0.1', r))
    const url = 'http://127.0.0.1:' + server.address().port + '/cqb.html'
    const fake = '(' + function () {
      const bus = new BroadcastChannel('peers')
      class Emitter { constructor() { this.h = {} } on(k, f) { (this.h[k] ||= []).push(f); return this } fire(k, ...a) { for (const f of this.h[k] || []) f(...a) } }
      class Conn extends Emitter {
        constructor(me, peer, id) { super(); this.me = me; this.peer = peer; this.id = id; this.open = true; Conn.all.set(id + me, this) }
        send(data) { bus.postMessage({ k: 'data', id: this.id, to: this.peer, data: JSON.stringify(data) }) }
        close() { this.open = false }
      }
      Conn.all = new Map()
      class Peer extends Emitter {
        constructor(id) {
          super(); this.id = id || 'g' + Math.random().toString(36).slice(2)
          bus.addEventListener('message', ({ data: m }) => {
            if (m.to !== this.id) return
            if (m.k === 'open') { const c = new Conn(this.id, m.from, m.id); this.fire('connection', c); bus.postMessage({ k: 'ok', to: m.from, id: m.id }); setTimeout(() => c.fire('open'), 5) }
            if (m.k === 'ok') Conn.all.get(m.id + this.id)?.fire('open')
            if (m.k === 'data') Conn.all.get(m.id + this.id)?.fire('data', JSON.parse(m.data))
          })
          setTimeout(() => this.fire('open', this.id), 5)
        }
        connect(to) { const id = Math.random().toString(36), c = new Conn(this.id, to, id); setTimeout(() => bus.postMessage({ k: 'open', to, from: this.id, id }), 5); return c }
        destroy() {}
        reconnect() {}
      }
      Object.defineProperty(window, 'Peer', { get: () => Peer, set() {}, configurable: true })
    } + ')()'
    const host = await b.page(url, fake), guest = await b.page(url, fake)
    for (const mode of ['coop', 'pvp']) {
      await host.run(`CQB.game.net.code='';CQB.game.roster=[];document.querySelector('[data-act=host-${mode}]').click()`)
      await host.until("/^[A-Z0-9]{4,5}$/.test(CQB.game.net.code||'')")
      await guest.run(`document.getElementById('join-code').value=${JSON.stringify(await host.run('CQB.game.net.code'))};document.querySelector('[data-act=join]').click()`)
      await host.until('CQB.game.roster.length===2')
      await host.until("!document.getElementById('start-btn').disabled")
      await host.run("document.getElementById('start-btn').click()")
      await guest.until('CQB.game.running')
      await delay(700)
      const see = 'JSON.stringify([CQB.game.remotes.size,CQB.game.bots.length,CQB.game.mode,CQB.game.dynamic])'
      const [h, g] = [JSON.parse(await host.run(see)), JSON.parse(await guest.run(see))]
      console.log('net', mode, h, g)
      assert.deepEqual(h, g)
      assert.equal(h[0], 1)
      assert.equal(h[1] > 0, mode === 'coop')
      // Real play in both directions: every kind of message arrives, and the checks drop none of it.
      const spy = "(()=>{const n=CQB.game.net,on=n.onData;window.got={};window.lost=[];n.onData=function(m,f){got[m.t]=1;if(!CQB.net.clean(JSON.parse(JSON.stringify(m))))lost.push(m);return on.call(this,m,f)}})()"
      for (const t of [host, guest]) await t.run(spy)
      for (const t of [host, guest]) await t.run(`(()=>{const g=CQB.game,L=g.local,e=L.eyePos(),def=CQB.weapons.WEAPONS.m4;L.yaw=40
        for(const y of [0,1.6,3.1,4.7])g.fireBullet(g.localId,e,{x:-Math.sin(y),y:0,z:-Math.cos(y)},def);g.yell(g.localId,L.pos,L.yaw);g.throwFlashbang(e,{x:1,y:3,z:1},g.localId,true)
        const b=g.bots[0],hit={zone:'arm',side:-1,face:false,facing:'side',cal:'5.56'};if(b)g.net.toHost({t:'hitBot',i:b.id,hit});g.net.sendTo([...g.remotes.keys()][0],{t:'hitMe',hit,by:g.localId})
        if(g.net.isHost&&b){g.botSay(b,'Test',1,'surrender');g.botEvent('comply',b)}})()`)
      // The tab behind the other draws no frames of its own, so step both games by hand.
      for (let i = 0; i < 4; i++) for (const t of [host, guest]) { await t.run('sim.step(15)'); await delay(60) }
      for (const t of [host, guest]) {
        const r = JSON.parse(await t.run('JSON.stringify({got:Object.keys(got),lost,yaw:[...CQB.game.remotes.values()][0].yaw})'))
        console.log('net traffic', JSON.stringify(r))
        assert.deepEqual(r.lost, [])
        for (const k of ['st', 'shot', 'yell', 'flash', 'hitMe', ...(mode === 'coop' ? (t === host ? ['hitBot'] : ['bots', 'bev', 'say']) : [])]) assert.ok(r.got.includes(k), 'No ' + k)
        assert.ok(Number.isFinite(r.yaw))
      }
      const door = await host.run("(()=>{const g=CQB.game,d=g.map.doors[0];d.open=false;g.burstDoor(d,d.cx+.5+(d.ns?0:2),d.cy+.5+(d.ns?2:0),g.localId);return d.i})()")
      await guest.until(`CQB.game.map.doors.find(d=>d.i===${door}).open`)
      for (const t of [host, guest]) await t.run("CQB.game.stopMission();document.querySelector('#debrief [data-act=menu]').click()")
    }
    // A hostile player: markup in every field a host sends, and a guest pretending to be the host.
    const bad = '<img src=x onerror=window.pwned=1>',
      evil = `[{id:'a',name:'${bad}',team:'"><img src=x onerror=window.pwned=1>',ai:true}]`
    const dom = await guest.run(`(async()=>{const g=CQB.game,n=g.net;n.isHost=false;const feed=m=>n.onData(m,'host')
      feed({t:'roster',mode:'pvp',roster:${evil}});const roster=document.querySelectorAll('#roster img').length
      feed({t:'start',cfg:{mode:'coop',map:'__proto__',difficulty:'${bad}',roster:${evil}}});await new Promise(r=>setTimeout(r,600));const team=!!g.team
      feed({t:'end',summary:{result:'complete',mode:'coop',difficulty:'${bad}',hostiles:'${bad}',arrested:'${bad}',run:true,splits:[{name:'${bad}',t:1}]}})
      await new Promise(r=>setTimeout(r,200));return{roster,team,debrief:document.querySelectorAll('#debrief img').length,shown:g.screen,pwned:window.pwned||0}})()`)
    const forged = await host.run(`(()=>{const g=CQB.game,n=g.net;n.isHost=true;const before=JSON.stringify(g.roster);let heard=0;n.on('probe',()=>heard++)
      for(const t of ['roster','start','end','bots','bev','say','lobby','peer-leave','host-left'])n.onData({t,b:1,mode:'pvp',roster:[],cfg:{}},'guest');n.onData({t:'probe'},'guest')
      return{same:before===JSON.stringify(g.roster),running:g.running,heard}})()`)
    // Broken numbers and made-up names: each is dropped before it is used or relayed, and real messages survive intact.
    const junk = await host.run(`(()=>{const n=CQB.game.net,d=CQB.util.angDiff,relayed=[],heard=[],conns=n.conns,handlers=n.handlers
      n.isHost=true;n.conns=new Map([['other',{send:m=>relayed.push(m.t)}]]);n.handlers=new Map()
      const hit={zone:'arm',side:1,face:false,facing:'side',cal:'9mm'},st={t:'st',p:[1,2],y:1,pi:0,c:0,l:0,s:1,f:0,w:'m4',a:1,sh:0,su:0,sl:0}
      const feed=m=>{n.on(m.t,()=>heard.push(m.t));n.onData({b:1,...m},'guest')}
      for(const v of [Infinity,NaN,null,'1',{}]){feed({...st,y:v});feed({...st,p:[v,0]});feed({t:'yell',x:0,z:0,y:v,text:'a'});feed({t:'flash',p:{x:v,y:1,z:0},v:{x:0,y:0,z:0}});feed({t:'shot',o:[v,0,0],e:[0,0,0],w:'m4'})}
      for(const h of [{...hit,zone:'constructor'},{...hit,cal:'__proto__'},{...hit,facing:'x'},{},null])for(const t of ['hitMe','hitBot'])feed({t,i:0,hit:h})
      feed({t:'st'});feed({t:'yell',x:0,z:0,y:0,text:'a',cue:'constructor'});feed({t:'door',i:'__proto__'})
      const dropped=heard.length+relayed.length
      const same=[st,{t:'hitMe',hit,by:'bot'},{t:'bots',s:[[0,1,2,1,3,0,1,1.5,0]]}].every(m=>{const c=CQB.net.clean(m);return Object.keys(m).every(k=>JSON.stringify(c[k])===JSON.stringify(m[k]))})
      feed(st);const passed=heard.length===1&&relayed.length===1
      const badBots=CQB.net.clean({t:'bots',s:[[0,1,2,Infinity,3,0,1,1,0]]}),wrapped=Math.abs(CQB.net.clean({...st,y:1e300}).y)<=Math.PI
      n.conns=conns;n.handlers=handlers
      return{dropped,same,passed,badBots,wrapped,angles:[d(0,Infinity),d(0,NaN),Math.abs(d(0,1e300))<=Math.PI,Math.abs(d(3,-3)-(2*Math.PI-6))<1e-9]}})()`)
    console.log('net hostile', JSON.stringify({ dom, forged, junk }))
    assert.deepEqual(junk, { dropped: 0, same: true, passed: true, badBots: null, wrapped: true, angles: [0, 0, true, true] })
    assert.deepEqual(dom, { roster: 0, team: false, debrief: 0, shown: 'debrief', pwned: 0 })
    assert.deepEqual(forged, { same: true, running: false, heard: 1 })
    server.close()
  },
  // The same weight and wounds in Breakwater's own on-foot missions, and the way across from its menu.
  async campaign(b) {
    const tab = await b.page(here.replace('cqb.html', 'index.html'), null, false)
    await tab.until("document.getElementById('boot')?.style.opacity==='0'&&renderer.info.render.calls>0")
    await tab.run("$('launch').click()")
    await tab.until("state==='play'")
    const r = await tab.run(`(()=>{
      const key=(c,d)=>dispatchEvent(new KeyboardEvent(d?'keydown':'keyup',{code:c})),draw=renderer.render,out={};let cam,world
      renderer.render=(w,c)=>{if(w.getObjectByName('hips')||!world){world=w;cam=c}}
      const men=()=>world.children.filter(g=>g.getObjectByName('hips')&&g.visible),step=n=>{for(let i=0;i<n;i++)ops.frame(0,1/60)}
      step(2);for(let i=0;i<900&&!men().length;i++)step(1)
      const raider=men().at(-1);out.met=!!raider;for(const g of men())g.visible=false
      const speed=()=>{const x=cam.position.x,z=cam.position.z;step(6);return Math.hypot(cam.position.x-x,cam.position.z-z)*10}
      cam.rotation.set(0,0,0);key('KeyW',true);key('ShiftLeft',true);step(1);out.first=speed();step(20);out.sprint=speed()
      const ammo=()=>+/^\\d+/.exec($('opAmmo').textContent)[0],n=ammo();key('Space',true);key('Space',false);let t=0;while(ammo()===n&&t<60){step(1);t++}out.fire=t/60
      key('KeyW',false);key('ShiftLeft',false);step(40)
      // A round to the head puts one down, and the body stays.
      const g=raider;for(const m of men())m.visible=false;g.visible=true;g.position.set(cam.position.x,0,cam.position.z-2.2)
      const before=men().length;cam.rotation.set(Math.atan2(1.66-cam.position.y,2.2),0,0);key('Space',true);key('Space',false);step(3)
      out.reused=!g.visible;out.body=men().length===before;step(60);const f=men().find(m=>m!==g&&m.getObjectByName('hips').position.y<.4);out.down=!!f
      cam.rotation.x=-.25;renderer.render=draw;return out})()`)
    console.log('campaign', JSON.stringify(r))
    await tab.shot('campaign')
    assert.ok(r.first < r.sprint - 1 && r.sprint > 6.5, 'Sprint should build to full speed')
    assert.ok(r.fire > 0.1 && r.fire < 0.35, 'Sprint to first round: ' + r.fire)
    assert.ok(r.reused && r.body && r.down, 'A head shot should drop the raider and leave the body')
    await tab.run("$('closeQuarters').click()")
    await tab.until("typeof CQB!=='undefined'&&!!CQB.game?.map")
    assert.equal(await tab.run("document.querySelector('.home').getAttribute('href')"), 'index.html')
  },
}
module.exports = { browser, start, here, parts }
if (require.main === module) {
  const names = process.argv[2] ? [process.argv[2]] : Object.keys(parts)
  setTimeout(() => { console.error('Took too long'); process.exit(1) }, 150000).unref()
  ;(async () => {
    for (const name of names) {
      const b = await browser()
      try { await parts[name](b); assert.deepEqual(b.errors, []); console.log(name + ' passed') } catch (e) { console.error(name + ' FAILED', e.message, b.errors.slice(0, 3)); process.exitCode = 1 }
      b.close()
    }
    process.exit()
  })()
}
