CQB.net = (() => {
// Peer-to-peer multiplayer over WebRTC (PeerJS). The host is authoritative for bots and relays
// everything else, so the game needs no server beyond PeerJS's public signalling broker.
const PREFIX = 'threshold-cqb-';

const LOCAL_ONLY = new Set(['peer-join', 'peer-leave', 'host-left']); // raised by this file, never by a message
const HOST_ONLY = new Set(['roster', 'start', 'end', 'lobby', 'busy', 'bots', 'bev', 'say']);

// What arrives from another machine is only a claim. Every message of a running match is rebuilt here from
// its known fields before anyone acts on it or the host passes it on; one that doesn't fit is dropped.
const { CALIBERS, SHIELDS } = CQB.weapons;
const bad = () => { throw new TypeError('malformed message'); };
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : bad());
const angle = (v) => (Number.isFinite(v) ? Math.atan2(Math.sin(v), Math.cos(v)) : bad());
const at = (v) => num(v, -1000, 1000);
const index = (v) => (Number.isInteger(v) && v >= 0 && v < 1000 ? v : bad());
const oneOf = (v, list) => (list.includes(v) ? v : bad());
const key = (v, table) => (typeof v === 'string' && Object.hasOwn(table, v) ? v : bad());
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : bad());
const maybe = (v, fn) => (v === undefined || v === null ? undefined : fn(v));
const triple = (v, fn = at) => (Array.isArray(v) && v.length === 3 ? v.map(fn) : bad());
const list = (v, max) => (Array.isArray(v) && v.length <= max ? v : bad());
const xyz = (v, lim) => ({ x: num(v?.x, -lim, lim), y: num(v?.y, -lim, lim), z: num(v?.z, -lim, lim) });
const unit = (v) => num(v, -1, 1);
const id = (v) => str(v, 80);
const cue = (v) => (typeof v === 'string' && /^[a-z_]{1,30}$/.test(v) && !(v in {}) ? v : bad());
const ZONES = ['head', 'thorax', 'abdomen', 'arm', 'leg'];
const cleanHit = (h) => ({ zone: oneOf(h?.zone, ZONES), side: h.side < 0 ? -1 : 1, face: h.face === true, facing: oneOf(h.facing, ['front', 'back', 'side']), cal: key(h.cal, CALIBERS) });

const CLEAN = {
  st: (m) => ({
    p: [at(m.p?.[0]), at(m.p?.[1])], y: angle(m.y), pi: num(m.pi, -1.6, 1.6), c: num(m.c, 0, 1), l: unit(m.l), s: num(m.s, 0, 12),
    f: m.f ? 1 : 0, w: oneOf(m.w, ['m4', 'glock']), a: m.a ? 1 : 0, sh: m.sh ? key(m.sh, SHIELDS) : 0, su: oneOf(m.su, [0, 1, 2]), sl: oneOf(m.sl, [0, 1, 2]),
  }),
  shot: (m) => ({
    o: triple(m.o), e: triple(m.e), d: maybe(m.d, (d) => triple(d, unit)), w: oneOf(m.w, ['m4', 'glock', 'pistol', 'rifle', 'shotgun']),
    k: m.k ? oneOf(m.k, ['body', 'armor', 'shield', 'wall', 'door']) : null, n: m.k === 'wall' || m.k === 'door' ? triple(m.n, unit) : null,
    bot: m.bot ? 1 : 0, i: m.bot ? index(m.i) : undefined, p: m.p ? 1 : 0,
  }),
  hitBot: (m) => ({ i: index(m.i), hit: cleanHit(m.hit) }),
  hitMe: (m) => ({ hit: cleanHit(m.hit), by: maybe(m.by, id) }),
  hitShield: (m) => ({ cal: key(m.cal, CALIBERS), by: maybe(m.by, id) }),
  dead: (m) => ({ by: maybe(m.by, id) }),
  door: (m) => ({ i: index(m.i), o: m.o === true, s: m.s < 0 ? -1 : 1, x: maybe(m.x, at), z: maybe(m.z, at) }),
  yell: (m) => ({ x: at(m.x), z: at(m.z), y: angle(m.y), text: str(m.text, 120), cue: maybe(m.cue, cue) }),
  flash: (m) => ({ p: xyz(m.p, 1000), v: xyz(m.v, 40) }),
  restrain: (m) => ({ i: index(m.i) }),
  bots: (m) => ({ s: list(m.s, 64).map((s) => [index(s?.[0]), at(s[1]), at(s[2]), angle(s[3]), num(index(s[4]), 0, 13), s[5] ? 1 : 0, s[6] ? 1 : 0, num(s[7], 0, 12), s[8] ? 1 : 0]) }),
  bev: (m) => ({ type: str(m.type, 20), i: index(m.i), by: maybe(m.by, id), info: { zone: maybe(m.info?.zone, (z) => str(z, 10)), wasArmed: !!m.info?.wasArmed, wasSurrendered: !!m.info?.wasSurrendered, executed: !!m.info?.executed } }),
  say: (m) => ({ i: index(m.i), text: str(m.text, 160), p: maybe(m.p, (p) => num(p, 0, 2)), c: maybe(m.c, cue) }),
};
// The checked copy, or null when it can't be trusted.
function clean(m) {
  if (!Object.hasOwn(CLEAN, m.t)) return m;
  try {
    const out = { t: m.t, ...CLEAN[m.t](m) };
    if (m.b) out.b = 1;
    if (m.to) out.to = id(m.to);
    if (m.from) out.from = id(m.from);
    return out;
  } catch { return null; }
}

class Net {
  constructor() {
    this.peer = null;
    this.isHost = false;
    this.conns = new Map(); // host: peerId -> conn; client: 'host' -> conn
    this.handlers = new Map();
    this.id = null;
    this.code = null;
  }
  get online() { return !!this.peer; }

  on(type, fn) { this.handlers.set(type, fn); }
  emit(type, msg, from) { const h = this.handlers.get(type); if (h) h(msg, from); }

  host(code) {
    return new Promise((resolve, reject) => {
      if (!window.Peer) return reject(new Error('Networking library failed to load.'));
      this.isHost = true;
      this.code = code;
      this.peer = new window.Peer(PREFIX + code);
      const t = setTimeout(() => reject(new Error('Timed out contacting the matchmaking server.')), 12000);
      this.peer.on('open', (id) => { clearTimeout(t); this.id = id; resolve(id); });
      this.peer.on('error', (e) => { clearTimeout(t); reject(new Error(e.type === 'unavailable-id' ? 'That room code is taken, try again.' : e.message || String(e))); });
      this.peer.on('connection', (conn) => {
        conn.on('open', () => {
          this.conns.set(conn.peer, conn);
          this.emit('peer-join', {}, conn.peer);
        });
        conn.on('data', (msg) => this.onData(msg, conn.peer));
        conn.on('close', () => { this.conns.delete(conn.peer); this.emit('peer-leave', {}, conn.peer); });
        conn.on('error', () => {});
      });
    });
  }

  join(code) {
    return new Promise((resolve, reject) => {
      if (!window.Peer) return reject(new Error('Networking library failed to load.'));
      this.isHost = false;
      this.code = code;
      this.peer = new window.Peer();
      const t = setTimeout(() => reject(new Error('Could not reach that game. Check the code.')), 15000);
      this.peer.on('error', (e) => { clearTimeout(t); reject(new Error(e.type === 'peer-unavailable' ? 'No game found with that code.' : e.message || String(e))); });
      this.peer.on('open', (id) => {
        this.id = id;
        const conn = this.peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
        conn.on('open', () => { clearTimeout(t); this.conns.set('host', conn); resolve(id); });
        conn.on('data', (msg) => this.onData(msg, 'host'));
        conn.on('close', () => this.emit('host-left', {}));
      });
    });
  }

  onData(msg, from) {
    if (!msg || typeof msg.t !== 'string' || LOCAL_ONLY.has(msg.t)) return;
    // Only the host runs the lobby, the clock and the suspects. A guest claiming to is ignored, not relayed.
    if (this.isHost && HOST_ONLY.has(msg.t)) return;
    msg = clean(msg);
    if (!msg) return;
    // Host relays broadcast messages from clients to everyone else.
    if (this.isHost) {
      msg.from = from;
      if (msg.to) {
        if (msg.to === this.id) this.emit(msg.t, msg, from);
        else this.sendTo(msg.to, msg);
        return;
      }
      if (msg.b) for (const [id, c] of this.conns) if (id !== from) c.send(msg);
    }
    this.emit(msg.t, msg, msg.from || from);
  }

  // Broadcast to all peers (clients go through the host).
  send(msg) {
    msg.b = 1;
    if (this.isHost) { msg.from = this.id; for (const c of this.conns.values()) c.send(msg); }
    else this.conns.get('host')?.send(msg);
  }
  // Host -> clients only (not relayed back).
  sendClients(msg) { if (this.isHost) { msg.from = this.id; for (const c of this.conns.values()) c.send(msg); } }
  // Direct message to one peer id.
  sendTo(id, msg) {
    if (this.isHost) {
      if (id === this.id) { this.emit(msg.t, msg, msg.from || this.id); return; }
      msg.from = msg.from || this.id;
      this.conns.get(id)?.send(msg);
    } else { msg.to = id; this.conns.get('host')?.send(msg); }
  }
  toHost(msg) {
    if (this.isHost) this.emit(msg.t, msg, this.id);
    else this.conns.get('host')?.send(msg);
  }

  close() {
    try { this.peer?.destroy(); } catch {}
    this.peer = null; this.conns.clear(); this.isHost = false;
  }
}
return { Net, clean };
})();
