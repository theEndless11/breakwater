CQB.net = (() => {
// Peer-to-peer multiplayer over WebRTC (PeerJS). The host is authoritative for bots and relays
// everything else, so the game needs no server beyond PeerJS's public signalling broker.
const PREFIX = 'threshold-cqb-';

const LOCAL_ONLY = new Set(['peer-join', 'peer-leave', 'host-left']); // raised by this file, never by a message
const HOST_ONLY = new Set(['roster', 'start', 'end', 'lobby', 'busy', 'bots', 'bev', 'say']);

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
return { Net };
})();
