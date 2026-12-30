const { spawn } = require('child_process'),
  fs = require('fs'),
  path = require('path'),
  os = require('os')
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-'))
// Run with node check.cjs. The test launches Chrome with an isolated profile.
const assert = require('node:assert/strict')
const chrome = spawn(
  process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  [
    '--headless=new',
    '--no-first-run',
    '--disable-background-networking',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--remote-debugging-pipe',
    '--window-size=1280,720',
    '--user-data-dir=' + folder,
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true },
)
let n = 0,
  buf = '',
  pending = {},
  sessionId
chrome.stdio[4].on('data', (d) => {
  buf += d.toString()
  while (buf.includes('\0')) {
    const i = buf.indexOf('\0'),
      msg = JSON.parse(buf.slice(0, i))
    buf = buf.slice(i + 1)
    if (msg.id) pending[msg.id]?.(msg.result || msg.error)
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      console.error(msg.params.args.map((a) => a.value))
      process.exitCode = 1
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      console.error(msg.params.exceptionDetails)
      process.exitCode = 1
    }
  }
})
function call(method, params = {}) {
  return new Promise((resolve) => {
    pending[++n] = resolve
    chrome.stdio[3].write(JSON.stringify({ id: n, method, params, sessionId }) + '\0')
  })
}
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
setTimeout(() => {
  chrome.kill()
  process.exit(1)
}, 150000).unref()
let relay
;(async () => {
  const targetId = (await call('Target.getTargets')).targetInfos.find((t) => t.type === 'page').targetId
  sessionId = (await call('Target.attachToTarget', { targetId, flatten: true })).sessionId
  await call('Runtime.enable')
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1366,
    height: 768,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await call('Page.navigate', {
    url: require('url').pathToFileURL(path.resolve(__dirname, 'index.html')).href,
  })
  async function run(expression) {
    const r = await call('Runtime.evaluate', { expression, returnByValue: true })
    assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description)
    return r.result.value
  }
  for (let i = 0; i < 80; i++) {
    await delay(250)
    if (
      await run(
        "document.getElementById('boot')?.style.opacity==='0'&&renderer.info.render.calls>0",
      )
    )
      break
  }
  assert.ok(
    await run("renderer.info.render.calls>0 && $('boot').style.opacity==='0'"),
    'Renderer did not start',
  )
  await delay(900)
  console.log('Menu draw calls', await run('renderer.info.render.calls'))
  async function snap(name) {
    const r = await call('Page.captureScreenshot', { format: 'jpeg', quality: 88 })
    fs.writeFileSync(path.join(folder, name + '.jpg'), Buffer.from(r.data, 'base64'))
    console.log(path.join(folder, name + '.jpg'))
  }
  if (process.argv.includes('--field')) {
    // Wounds, flashbangs, surrender and kit in the campaign, stepped by hand so nothing depends on frame rate.
    await run(`story.active&&$('storySwitch').click()
      window.F=groundMode
      window.key=(code,on)=>dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code}))
      window.step=(s,quiet=true)=>{for(let t=0;t<s&&state==='play';t+=1/30){if(quiet)freeze();ops.frame(0,1/30)}}
      // One raider, stood still, everyone else gone.
      window.freeze=()=>{for(const a of F.squad)if(a!==window.him)a.g.visible=false;if(window.him){him.stun=Math.max(him.stun,.5);him.p.copy(spot)}}
      window.fresh=(gear='light',level=1,id=5)=>{
        if(state==='play')ops.pause()
        fieldKit.gear=gear;$('level').value=level;choose(id);deploy();window.him=null
        const a=F.squad.find(a=>a.g.visible);window.spot=V(-3.7,0,37);window.him=a;step(.1);F.eye.rotation.set(0,0,0);return a
      };true`)
    const look = "F.eye.rotation.set(Math.atan2(1.2-F.eye.position.y,6),0,0)"
    // Facing a flashbang blinds; turning away spares the eyes but not the ears.
    const blast = (yaw) =>
      run(`(()=>{fresh();F.eye.rotation.y=${yaw};fieldBangs.toss(V(-3.7,1,38),V(),.05);step(.2)
        return [officer.stun,officer.disorient,+$('bangWhite').style.opacity]})()`)
    const facing = await blast(0),
      away = await blast(Math.PI)
    assert.ok(facing[0] > 1.5 && facing[2] > 0.9, 'Blinded: ' + facing)
    assert.ok(away[0] < 1 && away[2] < 0.7 && away[1] > 0.3, 'Looked away: ' + away)
    await run('fresh();fieldBangs.toss(V(-3.7,1,38),V(),.05);step(1.6);true')
    await snap('field_flash')
    await run('step(14);true')
    assert.deepEqual(await run("[officer.stun,+$('bangWhite').style.opacity]"), [0, 0], 'Sight returns')
    // One rifle round through an unarmoured chest.
    assert.equal(
      await run(`(()=>{fresh();him.vitals.armor='none';${look};key('Aim',true)
        dispatchEvent(new MouseEvent('mousedown',{button:2}));step(.5);${look}
        dispatchEvent(new MouseEvent('mousedown',{button:0}));step(.05);dispatchEvent(new MouseEvent('mouseup',{button:0}));step(.1)
        dispatchEvent(new MouseEvent('mouseup',{button:2}));return him.g.visible})()`),
      false,
      'One round to the chest',
    )
    assert.equal(
      await run("fresh();officer.body.armor='none';officer.takeHit({zone:'thorax',side:1,facing:'front',cal:'7.62'});step(9);state"),
      'lost',
      'It works both ways',
    )
    // A leg: no sprinting, bleeding until the tourniquet is on.
    const leg = await run(`(()=>{fresh();spot.set(9,0,-40);officer.takeHit({zone:'leg',side:1,facing:'front',cal:'7.62'})
      const from=F.eye.position.z;key('KeyW',true);key('ShiftLeft',true);step(1.5);key('KeyW',false);key('ShiftLeft',false)
      const bleeding=officer.body.bleed,moved=from-F.eye.position.z,report=$('bodyState').textContent
      Math.random=(r=>()=>.999*(r=(r*16807)%2147483647)/2147483647)(7)
      officer.stress=0;officer.hr=90;for(let i=0;i<4&&officer.body.bleed;i++){key('KeyH',true);step(3);key('KeyH',false);step(.1)}
      return [bleeding>0,moved<4.2,/Leg hit/.test(report),officer.body.bleed,officer.alive]})()`)
    assert.deepEqual(leg, [true, true, true, 0, true])
    await run('officer.body.hp=45;officer.shock=.8;step(.5);true')
    await snap('field_wounded')
    // Shout, hands up, cuffs. The place he held in the squad is free again.
    const caught = await run(`(()=>{fresh();${look};him.nerve=9;key('KeyV',true);step(.1);key('KeyV',false)
      const up=him.state;F.eye.position.set(-3.7,1.6,39);${look};step(.1);key('KeyE',true);step(1.6);key('KeyE',false)
      return [up,him.state,him.g.visible]})()`)
    assert.deepEqual(caught, ['quit', 'held', false])
    await snap('field_restrained')
    // Raiders throw flashbangs of their own.
    assert.ok(
      await run(`(()=>{fresh();let n=0;const toss=fieldBangs.toss;fieldBangs.toss=(...a)=>{n++;toss(...a)}
        him.bangs=1;spot.set(-3.7,0,30);officer.takeHit=()=>{}
        for(let i=0;i<900&&!n;i++){for(const a of F.squad)if(a!==him)a.g.visible=false;him.p.copy(spot);ops.frame(0,1/30)}
        fieldBangs.toss=toss;delete officer.takeHit;return n>0&&/Flashbang/.test($('fieldLayer').textContent)})()`),
      'Raider flashbang',
    )
    // Sidearm, stoppage drill, shield and the body camera.
    assert.match(await run("fresh();key('Digit3',true);step(.1);key('Digit3',false);$('opAmmo').textContent"), /^17 /)
    assert.ok(
      await run(`(()=>{fresh();officer.jamChance=()=>1;key('Space',true);step(.1);key('Space',false);step(.2);delete officer.jamChance
        const stuck=/Clear the jam/.test($('fieldLayer').textContent);key('KeyJ',true);step(3.5);key('KeyJ',false)
        return stuck&&!/jam/.test($('fieldLayer').textContent)})()`),
      'Jam and clear',
    )
    await run("fieldKit.view='bodycam';fieldKit.team='pair';fresh('shield',1,9);step(1);true")
    assert.equal(await run('F.mates.filter(m=>m.g.visible).length'), 2)
    await snap('field_bodycam')
    await run("fieldKit.view='clear';fieldKit.team='alone';ops.pause();true")
    console.log('Flash blindness, wounds, tourniquet, surrender, jams, shield and body camera passed')
    await call('Browser.close')
    return
  }
  if (process.argv.includes('--rescue')) {
    await run(`choose(2);deploy();airDirector.reset();rescueSeat.toggle()
      for(let i=0;i<150&&!flightThreat.danger;i++)fly(.05);true`)
    await delay(1550)
    assert.ok(await run('flightThreat.danger'))
    await snap('missile')
    assert.ok(
      await run(`(()=>{
      const r=$('missileTag').getBoundingClientRect()
      const p={button:0,clientX:r.x+r.width/2,clientY:r.y+r.height/2}
      renderer.domElement.dispatchEvent(new MouseEvent('mousedown',p))
      fly(.016)
      dispatchEvent(new MouseEvent('mouseup',p))
      return flightThreat.prompt==='MISSILE INTERCEPTED'
    })()`),
    )
    assert.ok(
      await run(`(()=>{
      enemies.forEach(d=>d.visible=false)
      flightThreat.reset()
      const before=hp
      for(let i=0;i<105;i++)fly(.05)
      return hp<before
    })()`),
    )
    assert.ok(
      await run(`(()=>{
      flightThreat.reset()
      heli.position.z=200
      const before=hp
      dispatchEvent(new KeyboardEvent('keydown',{code:'KeyX'}))
      dispatchEvent(new KeyboardEvent('keyup',{code:'KeyX'}))
      fly(.05)
      const jammed=flightThreat.prompt.includes('JAMMED')
      for(let i=0;i<95;i++)fly(.05)
      return jammed && hp===before
    })()`),
    )
    await run(`choose(2);deploy();airDirector.reset()
      heli.position.copy(rescue.goal());heli.position.y=46;fly(.05);true`)
    await delay(350)
    assert.ok(await run("hold>0 && !$('winch').hidden"))
    await run('heli.position.y=63;fly(.05);true')
    assert.equal(await run('hold'), 0)
    await run(`heli.position.y=46
      for(let i=0;i<81;i++) fly(.05)
      heli.position.copy(base);heli.position.y=46;hold=1.55;true`)
    await delay(380)
    assert.ok(await run("rescued && !$('winch').hidden"))
    await snap('manualUnload')
    await run("stop('pause');true")
    assert.ok(await run("$('winch').hidden"))
    console.log('Manual pickup, interrupted hover and pause passed')
    await call('Browser.close')
    return
  }
  if (process.argv.includes('--coop')) {
    relay = require('./server.cjs').createServer()
    await new Promise((resolve) => relay.listen(0, '127.0.0.1', resolve))
    const url = 'http://127.0.0.1:' + relay.address().port + '/'
    const host = sessionId
    const second = await call('Target.createTarget', { url: 'about:blank', newWindow: true })
    const guest = (await call('Target.attachToTarget', { targetId: second.targetId, flatten: true }))
      .sessionId
    async function waitFor(expression) {
      for (let i = 0; i < 100; i++) {
        await delay(125)
        if (await run(expression)) return
      }
      throw Error(
        expression +
          ' timed out: ' +
          JSON.stringify(await run('[state,coop.phase,coop.error,coop.role,coop.connected,elapsed]')),
      )
    }
    for (const id of [host, guest]) {
      sessionId = id
      await call('Runtime.enable')
      await call('Emulation.setDeviceMetricsOverride', {
        width: 1152,
        height: 700,
        deviceScaleFactor: 1,
        mobile: false,
      })
      await call('Page.navigate', { url })
      await delay(500)
      await waitFor("document.getElementById('boot')?.style.opacity==='0'")
      await run("$('online').click();true")
    }
    sessionId = host
    await run("$('operation').value='0';$('createRoom').click();true")
    await waitFor("coop.phase==='waiting'")
    const code = await run('coop.code')
    sessionId = guest
    await run("$('invite').value=" + JSON.stringify(code) + ";$('joinRoom').click();true")
    await waitFor("coop.phase==='ready'")
    sessionId = host
    await waitFor("coop.phase==='ready'&&!$('startRoom').disabled")
    await snap('room')
    await run("$('startRoom').click();true")
    await waitFor("coop.peer.visible&&state==='play'")
    sessionId = guest
    await waitFor("coop.peer.visible&&!$('lobby').open&&!!lockTarget")
    await run("dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}));keys.add('Space');true")
    sessionId = host
    await waitFor('coop.mark!==null&&kills>=1')
    await snap('host')
    sessionId = guest
    await waitFor('kills>=1')
    await run('keys.clear();true')
    await snap('guest')
    sessionId = host
    await run('hp=60;true')
    sessionId = guest
    await run("keys.add('KeyB');true")
    await waitFor('hp<80')
    sessionId = host
    await waitFor('coop.servicing && hp>64')
    await run("stop('won');true")
    await waitFor("$('lobby').open&&coop.phase==='ended'")
    sessionId = guest
    await waitFor("state==='won'&&coop.phase==='ended'&&$('lobby').open")
    sessionId = host
    await run('coop.start(1)')
    sessionId = guest
    await waitFor("mode===1&&state==='play'&&coop.peer.visible")
    await delay(800)
    await snap('storm')
    sessionId = host
    await run("stop('lost');true")
    sessionId = guest
    await waitFor("state==='lost'&&coop.phase==='ended'")
    sessionId = host
    await run('coop.start(4)')
    sessionId = guest
    await waitFor("mode===4&&state==='play'&&coop.peer.visible")
    sessionId = host
    await run('enemies.forEach(d=>d.visible=false);true')
    sessionId = guest
    await waitFor('nextWaveAt>elapsed')
    await snap('resupply')
    await run("dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}));$('leaveRoom').click();true")
    sessionId = host
    await waitFor("coop.phase==='offline'&&state==='menu'")
    console.log('Co-op UI, partner fire, pings, results, rematch, disconnect passed')
    await call('Browser.close')
    relay.close()
    return
  }
  await snap('bwmenu')
  assert.equal(await run('mode'), 5)
  assert.ok(await run("story.active&&!$('storyPanel').hidden"))
  await run("$('launch').click();true")
  await delay(1400)
  await snap('onfoot')
  await run("dispatchEvent(new KeyboardEvent('keydown',{code:'Tab'}));true")
  await delay(460)
  await snap('route')
  assert.ok(await run("$('fieldMap').classList.contains('expanded')"))
  await run("dispatchEvent(new KeyboardEvent('keyup',{code:'Tab'}));true")
  assert.match(await run("$('steps').textContent"), /Pickup/)
  await run(
    "for(const code of ['Space','KeyQ'])for(const type of ['keydown','keyup'])document.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}));true",
  )
  await delay(370)
  assert.match(await run("$('opAmmo').textContent"), /^29 /)
  assert.match(await run("$('opExtra').textContent"), /Scan/)
  assert.ok(await run("!!$('fieldMap')"))
  await run("document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyG',bubbles:true}));true")
  await delay(450)
  assert.match(await run("$('supportKit').textContent"), /SMOKE [78]s/)
  await snap('smoke')
  const tap = (code) =>
    run(
      `for(const type of ['keydown','keyup'])dispatchEvent(new KeyboardEvent(type,{code:'${code}'}));true`,
    )
  await tap('Digit2')
  await delay(510)
  assert.match(await run("$('opWeapon').textContent"), /Northstar/)
  await run(
    "dispatchEvent(new KeyboardEvent('keydown',{code:'KeyZ'}));dispatchEvent(new MouseEvent('mousedown',{button:2}));true",
  )
  await delay(570)
  assert.equal(await run("$('scope').hidden"), false)
  await tap('Space')
  await delay(340)
  assert.match(await run("$('opAmmo').textContent"), /^4 /)
  await run(
    "dispatchEvent(new KeyboardEvent('keyup',{code:'KeyZ'}));dispatchEvent(new MouseEvent('mouseup',{button:2}));true",
  )
  await tap('Digit1')
  await delay(350)
  assert.match(await run("$('opAmmo').textContent"), /^29 /)
  assert.deepEqual(await run("[state,$('fieldHud').hidden,$('hud').hidden]"), ['play', false, true])
  await run('ops.pause();true')
  const groundTime = await run('elapsed')
  await delay(240)
  assert.equal(await run('elapsed'), groundTime)
  await run('deploy();true')
  await delay(320)
  assert.ok((await run('elapsed')) > groundTime)
  // Move the test camera and clear guards to isolate interactions from combat.
  const interact = async (x, z) =>
    run(`(()=>{
    const render=renderer.render
    renderer.render=function(w,c){
      c.position.set(${x},1.6,${z})
      for(const g of w.children)if(g.getObjectByName('hips'))g.visible=false
      renderer.render=render
      render.call(renderer,w,c)
    }
    ops.frame(0,.016)
    document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE',bubbles:true}))
    ops.frame(0,.016)
    document.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyE',bubbles:true}))
    return state
  })()`)
  // Walk the guidance route under collision constraints. Only opposition is disabled.
  const walkToPickup = await run(`(()=>{
    const original=renderer.render,guide=guidePath.update
    let camera,route=[],stage,near,goal
    const key=(code,down)=>dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}))
    try{
      renderer.render=(w,c)=>{camera=c;for(const g of w.children)if(g.getObjectByName('hips'))g.visible=false}
      guidePath.update=(...args)=>{
        goal=args[1];stage=args[3];near=args[4]
        route=guide(...args)
        return route
      }
      for(let i=0;i<1300;i++){
        ops.frame(0,.05)
        const p=camera.position,dest=route[1]||goal
        if(stage===3&&near)return 'arrived'
        camera.rotation.y=Math.atan2(p.x-dest.x,p.z-dest.z)
        key('KeyW',!near)
        if(near&&stage<2){key('KeyE',true);key('KeyE',false)}
      }
      return [stage,camera.position.toArray(),route]
    }finally{renderer.render=original;guidePath.update=guide;key('KeyW',false)}
  })()`)
  assert.equal(walkToPickup, 'arrived', JSON.stringify(walkToPickup))
  await delay(2900)
  assert.match(await run("$('opObjective').textContent"), /helicopter/)
  await snap('pickup')
  await run(
    "dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));dispatchEvent(new KeyboardEvent('keyup',{code:'KeyE'}));true",
  )
  for (const [next, simulateWin] of [
    [9, false],
    [2, false],
    [10, true],
    [7, false],
    [7, true],
  ]) {
    if (next === 10) {
      await tap('KeyG')
      await delay(620)
      assert.ok(await run('rescueSeat.active && !heli.visible && velocity.length()>0'))
      await snap('door')
      assert.ok(await run("keys.add('KeyA');fly(.05);keys.delete('KeyA');rescueSeat.bearing>yaw"))
      await tap('KeyC')
      assert.ok(await run('rescueSeat.bearing===yaw'))
      await tap('KeyG')
      assert.equal(await run('rescueSeat.active'), false)
      await tap('KeyG')
      await run(`(()=>{
        keys.add('Space')
        let evaded=false
        for(let i=0;i<750 && !hold && state==='play';i++){
          if(flightThreat.danger)keys.add('KeyQ')
          else keys.delete('KeyQ')
          airDirector.before(.05)
          fly(.05)
          if(flightThreat.prompt.includes('EVADED'))evaded=true
          if(state==='play') airDirector.after(.05)
        }
        if(!evaded)throw Error('Door gunner failed to evade')
        return true
      })()`)
      await delay(460)
      assert.ok(
        await run("!rescued && hold>0 && !$('winch').hidden && $('way').hidden && !marker.visible"),
      )
      await snap('hoist')
      await run(`(()=>{
        for(let i=0;i<850 && state==='play' && (!rescued || hold<1.5);i++){
          if(flightThreat.danger)keys.add('KeyE')
          else keys.delete('KeyE')
          airDirector.before(.05)
          fly(.05)
          if(state==='play') airDirector.after(.05)
        }
        return true
      })()`)
      await delay(300)
      assert.ok(
        await run("rescued && !$('winch').hidden && $('winch').textContent.includes('LOWERING')"),
      )
      await snap('unload')
      const rescue = await run(`(()=>{
        keys.add('Space')
        try {
          for(let i=0;i<1600 && state==='play';i++){
            airDirector.before(.05)
            fly(.05)
            if(state==='play') airDirector.after(.05)
          }
          return [rescued,state,kills>0,rescueSeat.active]
        } finally {keys.delete('Space')}
      })()`)
      assert.deepEqual(rescue, [true, 'won', true, false])
      assert.ok(await run("$('winch').hidden"))
    } else if (simulateWin) await run("story.report(86);ops.finish(true,'Test');true")
    await delay(730)
    assert.deepEqual(await run('[mode,state,story.active]'), [next, 'menu', true])
    if (await run("$('storyTitle').textContent==='Power restored'")) break
    if (next === 9) {
      await snap('handoff')
      assert.equal(await run("$('waitHere').hidden"), false)
      await run("$('waitHere').click();true")
      await call('Page.reload')
      for (let i = 0; i < 70; i++) {
        await delay(200)
        if (await run("document.getElementById('storyTitle')?.textContent==='Hostile deck'")) break
      }
      assert.equal(await run("$('storyTitle').textContent"), 'Hostile deck')
      await snap('deckmenu')
      await run("deploy();ops.finish(false,'Test retry');true")
      await delay(350)
      assert.deepEqual(await run('[mode,state,story.active]'), [9, 'lost', true])
    }
    if (next === 10) {
      for (let i = 0; i < 90; i++) {
        if (await run("state==='play'")) break
        await delay(200)
      }
      assert.equal(await run('state'), 'play')
    } else await run('deploy();true')
    await delay(780)
    if (next === 9) {
      assert.match(await run("$('opObjective').textContent"), /deck systems/)
      await snap('deck')
      await tap('Digit2')
      await delay(420)
      await snap('sniper')
      await run("dispatchEvent(new MouseEvent('mousedown',{button:2}));true")
      await delay(400)
      await snap('scope')
      await tap('Digit1')
      await delay(420)
      await snap('sight')
      await run("dispatchEvent(new MouseEvent('mouseup',{button:2}));true")
      await interact(-8, 22)
      await interact(8, -24)
      assert.equal(await interact(6, -5), 'won')
    }
    if (next === 10) {
      assert.match(await run("$('opObjective').textContent"), /Kestrel/)
      await interact(6, -5)
      await delay(540)
      assert.match(await run("$('opObjective').textContent"), /Gate 1/)
      await snap('helm')
      await run(
        "for(const type of ['keydown','keyup'])document.dispatchEvent(new KeyboardEvent(type,{code:'KeyC',bubbles:true}));true",
      )
      await delay(320)
      await snap('bridge')
      assert.match(await run("$('helmCourse').textContent"), /Chase camera/)
      const crossing = await run(`(()=>{
        const render=renderer.render
        const key=(code,on)=>document.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,bubbles:true}))
        try{
          renderer.render=()=>{}
          key('KeyW',true)
          for(let i=0;i<1800&&state==='play';i++){
            const [heading,target]=$('helmCourse').textContent.match(/[0-9]{3}/g).map(Number)
            const delta=(target-heading+540)%360-180
            key('KeyD',delta>4)
            key('KeyA',delta< -4)
            ops.frame(0,.05)
          }
          return [state,story.active]
        }finally{renderer.render=render;for(const code of ['KeyW','KeyD','KeyA'])key(code,false)}
      })()`)
      assert.deepEqual(crossing, ['won', true])
    }
    if (next === 7) assert.match(await run("$('supportKit').textContent"), /^4 SUPPLY/)
  }
  assert.equal(await run("$('storyTitle').textContent"), 'Power restored')
  await snap('endstory')
  await run('deploy();true')
  await delay(420)
  assert.deepEqual(await run('[mode,state]'), [5, 'play'])
  await run('ops.pause();choose(7);deploy();true')
  await delay(850)
  await snap('escort')
  await run('ops.pause();choose(6);true')
  await delay(800)
  await snap('sub_preview')
  await run('deploy();true')
  await delay(900)
  await snap('sub')
  await run(
    "dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));dispatchEvent(new KeyboardEvent('keyup',{code:'KeyE'}));true",
  )
  await delay(260)
  assert.ok(await run("$('opTip').textContent.toLowerCase().includes('sonar')"))
  await run('ops.pause();choose(0);true')
  await delay(440)
  await snap('airmenu')
  await run('deploy();true')
  await delay(850)
  await snap('takeoff')
  await run("keys.add('KeyW');true")
  await delay(550)
  assert.ok(await run('elapsed>0&&heli.position.z<635'))
  const beforeCannon = await run('supply.rounds')
  await run(
    "for(const button of [2,0])$('view').dispatchEvent(new MouseEvent('mousedown',{button,clientX:683,clientY:384}));true",
  )
  await delay(530)
  assert.ok((await run('supply.rounds')) < beforeCannon)
  assert.ok(await run("gunner.zoom&&camera.fov<42&&!$('gunnerSight').hidden"))
  await snap('gunner')
  await run("for(const button of [2,0])dispatchEvent(new MouseEvent('mouseup',{button}));true")
  assert.ok(
    await run(`(()=>{
    const d=enemies.find(x=>x.visible)
    keys.clear()
    d.position.copy(heli.position).add(V(107,8,-180))
    const hpBefore=d.hp
    delay=0;heat=0;jam=false
    fly(0)
    const cursor=d.position.clone().project(camera)
    $('view').dispatchEvent(new MouseEvent('mousedown',{button:0,clientX:(cursor.x+1)*innerWidth/2,clientY:(1-cursor.y)*innerHeight/2}))
    fly(0)
    dispatchEvent(new MouseEvent('mouseup',{button:0}))
    return d.hp===hpBefore-1
  })()`),
    'Free aim must hit a drone outside the assisted lock cone',
  )
  await run("stop('pause');choose(0);true")
  await run("document.getElementById('inspect').click(); true")
  for (let n = 0; n < 5; n++) {
    await delay(460)
    await snap('unit' + n)
    await run("document.getElementById('nextUnit').click(); true")
  }
  await run("document.getElementById('returnFlight').click(); true")
  await run("choose(3);deploy();$('dispatch').hidden=false;true")
  await delay(1000)
  await snap('isles')
  const pausedAt = await run(
    "dispatchEvent(new KeyboardEvent('keydown',{code:'KeyV'}));[state,elapsed,heli.position.z]",
  )
  assert.equal(pausedAt[0], 'pause')
  await delay(450)
  assert.deepEqual(await run('[state,elapsed,heli.position.z]'), pausedAt)
  assert.deepEqual(
    await run(
      "dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}));[state,elapsed,heli.position.z]",
    ),
    ['play', ...pausedAt.slice(1)],
  )
  assert.deepEqual(
    await run(
      'choose(3);deploy();elapsed=37.95;fleet.tick(0);const beforeDrop=supply.reserve;elapsed=38;fleet.tick(.05);fleet.tick(0);[beforeDrop,supply.reserve]',
    ),
    [35, 50],
  )
  const reports = await run('(' + testAirlift.toString() + ')()')
  console.log(reports)
  assert.deepEqual(
    reports.map((r) => r.state),
    ['won', 'won', 'lost'],
  )
  assert.ok(reports[0].visits === 2 && reports[1].visits === 2)
  assert.equal(reports[2].bonus, 12)
  assert.equal(reports[2].reason, 'Clinic reserves depleted.')
  assert.deepEqual(await run('(' + testStores.toString() + ')()'), [true, true, true, true, true])
  assert.deepEqual(await run('(' + testWaves.toString() + ')()'), ['won', 20, 5, 4])
  // Directly steer the aircraft and place it over pickup zones to isolate win/loss logic.
  const result = await run('(' + simulate.toString() + ')()')
  assert.deepEqual(result, ['won', 'won', 'won', 'lost', 'lost', 'pause', 'play', true, true])
  await delay(1000)
  await snap('bwplay')
  console.log('Mission and control checks passed')
  await call('Browser.close')
})().catch((err) => {
  relay?.close()
  console.error(err)
  chrome.kill()
  process.exitCode = 1
})

function testWaves() {
  choose(4)
  deploy()
  let breaks = 0,
    wasWaiting = false
  for (let i = 0; i < 4000 && state === 'play'; i++) {
    keys.clear()
    if (nextWaveAt) {
      if (!wasWaiting) breaks++
      keys.add('KeyB')
    } else {
      const target = enemies.find((d) => d.visible)
      if (target) {
        const v = target.position.clone().sub(heli.position)
        yaw = Math.atan2(-v.x, -v.z)
        keys.add('Space')
      }
    }
    wasWaiting = !!nextWaveAt
    fly(0.05)
  }
  return [state, kills, wave, breaks]
}
function simulate() {
  const results = []
  for (const m of [0, 1, 2, 1, 0]) {
    choose(m)
    deploy()
    if (results.length < 3) keys.add('Space')
    for (let i = 0; i < 2500 && state === 'play'; i++) {
      const p = heli.position
      const d = enemies
        .filter((a) => a.visible)
        .sort((a, b) => a.position.distanceTo(p) - b.position.distanceTo(p))[0]
      if (d) {
        const v = d.position.clone().sub(p)
        yaw = Math.atan2(-v.x, -v.z)
      }
      if (m === 2) {
        p.copy(rescued ? base : ship.position)
        p.y = 45
      }
      fly(0.05)
    }
    results.push(state)
  }
  choose(2)
  deploy()
  const key = (code) => dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true }))
  key('KeyC')
  key('KeyX')
  key('KeyW')
  fly(0.05)
  key('Escape')
  results.push(state)
  const paused = counterActive
  key('Escape')
  results.push(state, first, paused > 0 && counterActive === paused)
  return results
}

function testAirlift() {
  const reports = []
  for (const order of [0, 1, -1]) {
    choose(3)
    deploy()
    if (order >= 0) selectCargo(order)
    for (let step = 0; step < 3800 && state === 'play'; step++) {
      keys.clear()
      const index = supply.returning ? 2 : supply.onboard
      const target = pads[index].p
      const a = Math.atan2(target.x - heli.position.x, heli.position.z - target.z) + yaw
      const angle = Math.atan2(Math.sin(a), Math.cos(a))
      if (order >= 0) {
        if (rangeTo(target) < 48) keys.add('KeyB')
        else {
          if (Math.abs(angle) > 0.06) keys.add(angle > 0 ? 'KeyD' : 'KeyA')
          if (Math.abs(angle) < 0.37) {
            keys.add('KeyW')
            keys.add('ShiftLeft')
          }
        }
        keys.add('Space')
        if (counterReady === 0 && enemies.some((d) => d.visible && d.warn))
          dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX' }))
      } else keys.add('KeyB')
      fly(0.05)
    }
    reports.push({
      order,
      state,
      elapsed,
      hp,
      visits: supply.visits,
      reason: supply.failure,
      fuel: supply.fuel,
      bonus: supply.bonus,
    })
  }
  return reports
}
function testStores() {
  choose(3)
  deploy()
  const results = []
  hp = 48
  supply.fuel = 40
  supply.rounds = 3
  for (let i = 0; i < 100; i++) fly(0.05)
  results.push(
    hp === 100 && supply.rounds === 30,
    Math.abs(supply.fuel - 75) < 0.001 && supply.reserve === 0,
  )
  supply.completed[1] = true
  for (let i = 0; i < 50; i++) fly(0.05)
  results.push(supply.fuel === 100)
  sailFerry(60)
  sailFerry(60)
  results.push(supply.limit[0] === 129)
  supply.fuel = 0.001
  heli.position.z = 350
  fly(0.05)
  results.push(state === 'lost' && supply.failure.startsWith('Out of fuel'))
  return results
}
