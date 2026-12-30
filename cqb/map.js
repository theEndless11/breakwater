CQB.map = (() => {
// Building layout, geometry, collision, raycasting and pathfinding.
const { GB_LEVELS } = CQB.goodboy;
const { PLACES, layout: placeLayout } = CQB.places;
const { dress, merge } = CQB.props;

const WALL_H = 2.7;
const DOOR_H = 2.1;

// Cell codes: '#' wall, '.' floor, 'T' waist-high cover, 'D' door, 'O' open doorway, ',' yard.
// 1100 Alder Rd., the training house.
function alderLayout() {
  const W = 46, H = 27;
  const g = [...Array(H)].map(() => Array(W).fill('#'));
  const area = [...Array(H)].map(() => Array(W).fill(-1));
  const areas = [];

  function room(name, x0, y0, x1, y1, opts = {}) {
    let id = areas.findIndex((a) => a.name === name);
    if (id < 0) {
      id = areas.length;
      areas.push({ id, name, lit: opts.lit ?? true, kind: opts.kind || 'room', cells: [], entries: [], samples: [] });
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      g[y][x] = opts.ch || '.';
      area[y][x] = id;
    }
  }
  const set = (x, y, ch) => { g[y][x] = ch; if (ch === '#' || ch === 'D' || ch === 'O') area[y][x] = -1; };
  const cover = (pts) => pts.forEach(([x, y]) => (g[y][x] = 'T'));

  // North wing
  room('Bedroom', 1, 1, 9, 7, { lit: false });
  room('Office', 11, 1, 20, 7);
  room('Bathroom', 22, 1, 26, 7);
  room('Living Room', 28, 1, 44, 7);
  for (let y = 1; y <= 4; y++) set(34, y, '#'); // partition: L-shaped living room
  // Hallway + entry corridor (one area, T-intersection)
  room('Main Hall', 1, 9, 44, 10, { kind: 'hall' });
  room('Main Hall', 14, 11, 15, 20, { kind: 'hall' });
  // South wing
  room('Kitchen', 1, 12, 12, 20);
  room('Closet', 17, 12, 21, 14, { lit: false });
  room('Storage', 23, 12, 28, 15, { lit: false });
  room('Storage', 17, 16, 28, 20, { lit: false });
  for (let y = 12; y <= 15; y++) set(22, y, '#');
  for (let x = 17; x <= 21; x++) set(x, 15, '#');
  room('Garage', 30, 12, 44, 20);
  // Yard
  room('Yard', 1, 22, 44, 25, { kind: 'yard', ch: ',' });

  // Doors and openings
  set(1, 8, 'D'); set(15, 8, 'D'); set(22, 8, 'D'); set(36, 8, 'D');
  set(30, 8, 'O'); set(31, 8, 'O');
  set(10, 4, 'D');
  set(6, 11, 'D'); set(14, 11, 'O'); set(15, 11, 'O');
  set(13, 18, 'D'); set(16, 18, 'D'); set(19, 15, 'D');
  set(44, 11, 'D');
  set(14, 21, 'D'); set(37, 21, 'D');

  // Furniture: real-scale Poly Haven models. `cells` block movement and stop bullets up to `h` metres;
  // pieces without cells are decoration only.
  const Q = Math.PI / 2;
  const furniture = [
    // Bedroom
    { m: 'GothicBed_01', x: 5, z: 2.07, r: 0, cells: [[4, 1], [5, 1], [4, 2], [5, 2]], h: 0.6 },
    { m: 'ClassicNightstand_01', x: 6.4, z: 1.24, r: 0, cells: [[6, 1]], h: 0.7 },
    { m: 'painted_wooden_cabinet', x: 8.68, z: 6, r: -Q, cells: [[8, 5], [8, 6]], h: 1.18 },
    // Office
    { m: 'metal_office_desk', x: 15, z: 3.5, r: 0, cells: [[14, 3], [15, 3]], h: 0.79 },
    { m: 'modern_arm_chair_01', x: 15, z: 2.35, r: 0 },
    { m: 'wooden_bookshelf_worn', x: 18.5, z: 1.3, r: 0, cells: [[18, 1], [19, 1]], h: 2.06 },
    { m: 'drawer_cabinet', x: 11.26, z: 6, r: Q, cells: [[11, 5], [11, 6]], h: 1.88 },
    // Living room
    { m: 'modern_wooden_cabinet', x: 40, z: 1.27, r: 0, cells: [[39, 1], [40, 1], [41, 1]], h: 0.68 },
    { m: 'CoffeeTable_01', x: 40, z: 3.5, r: 0, cells: [[39, 3], [40, 3]], h: 0.52 },
    { m: 'Sofa_01', x: 40, z: 5.4, r: Math.PI, cells: [[39, 5], [40, 5]], h: 0.8 },
    { m: 'ArmChair_01', x: 29.6, z: 2.2, r: Math.PI * 0.75, cells: [[29, 2]], h: 1.07 },
    { m: 'painted_wooden_cabinet', x: 32, z: 1.32, r: 0, cells: [[31, 1], [32, 1]], h: 1.18 },
    // Kitchen
    { m: 'dining_table', x: 6, z: 16, r: 0, cells: [[5, 15], [6, 15], [5, 16], [6, 16]], h: 0.88 },
    { m: 'dining_chair_02', x: 4.45, z: 16, r: Q },
    { m: 'dining_chair_02', x: 7.55, z: 16, r: -Q },
    { m: 'dining_chair_02', x: 5.4, z: 14.85, r: 0 },
    { m: 'dining_chair_02', x: 6.6, z: 17.15, r: Math.PI },
    { m: 'drawer_cabinet', x: 1.26, z: 13.6, r: Q, cells: [[1, 13], [1, 14]], h: 1.88 },
    { m: 'painted_wooden_cabinet', x: 8.5, z: 20.68, r: Math.PI, cells: [[8, 20]], h: 1.18 },
    // Closet + storage
    { m: 'steel_frame_shelves_02', x: 17.32, z: 12.3, r: 0, cells: [[17, 12]], h: 2.14 },
    { m: 'cardboard_box_01', x: 20.5, z: 12.4, r: 0.3 },
    { m: 'trashbag', x: 18.6, z: 14.5, r: 1 },
    { m: 'steel_frame_shelves_02', x: 26.5, z: 13.5, r: 0, cells: [[26, 13]], h: 2.14 },
    { m: 'steel_frame_shelves_02', x: 25.5, z: 18.5, r: 0, cells: [[25, 18]], h: 2.14 },
    { m: 'steel_frame_shelves_02', x: 26.5, z: 18.5, r: 0, cells: [[26, 18]], h: 2.14 },
    { m: 'steel_frame_shelves_02', x: 20.5, z: 19.5, r: Q, cells: [[20, 19]], h: 2.14 },
    { m: 'wooden_crate_02', x: 18.5, z: 17.4, r: Q, cells: [[18, 17]], h: 0.92, stack: 2 },
    { m: 'cardboard_box_01', x: 27.5, z: 15.4, r: 1.2 },
    { m: 'cardboard_box_01', x: 23.6, z: 12.5, r: 2.1 },
    // Garage
    { m: 'covered_car', x: 38, z: 15.5, r: 0, cells: [[37, 13], [38, 13], [37, 14], [38, 14], [37, 15], [38, 15], [37, 16], [38, 16], [37, 17], [38, 17]], h: 1.25 },
    { m: 'wooden_military_crate', x: 34, z: 14.5, r: 0, cells: [[33, 14], [34, 14]], h: 0.92, stack: 2 },
    { m: 'Barrel_01', x: 41.5, z: 13.5, r: 0, cells: [[41, 13]], h: 0.88 },
    { m: 'Barrel_01', x: 42.45, z: 13.4, r: 1.3, cells: [[42, 13]], h: 0.88 },
    { m: 'tool_cart', x: 42.5, z: 19.4, r: Math.PI, cells: [[42, 19]], h: 0.96 },
    { m: 'wooden_crate_02', x: 35.5, z: 19.4, r: Q, cells: [[35, 19]], h: 0.92, stack: 2 },
    { m: 'steel_frame_shelves_02', x: 30.35, z: 18.5, r: Q, cells: [[30, 18]], h: 2.14 },
    { m: 'cardboard_box_01', x: 34.2, z: 14.4, y: 0.92, r: 0.4 },
    // Yard
    { m: 'street_lamp_01', x: 8, z: 25.55, r: Math.PI },
    { m: 'street_lamp_01', x: 23, z: 25.55, r: Math.PI },
    { m: 'street_lamp_01', x: 38, z: 25.55, r: Math.PI },
    { m: 'trashbag', x: 12.3, z: 22.35, r: 0.4 },
    { m: 'trashbag', x: 11.7, z: 22.45, r: 2.2 },
    { m: 'planter_box_01', x: 20, z: 22.25, r: 0 },
    { m: 'planter_box_01', x: 28, z: 22.25, r: 0 },
  ];
  const coverH = new Map();
  for (const f of furniture) for (const [x, y] of f.cells || []) { g[y][x] = 'T'; coverH.set(y * W + x, f.h); }

  // Attacker spawns (yard) and PvP defender spawns (inside)
  const spawns = {
    attack: [[14, 24], [15, 24], [13, 23], [16, 23], [36, 24], [38, 24]],
    defend: [[42, 6], [9, 18], [27, 19], [41, 16], [17, 6], [24, 3]],
  };
  return { W, H, g, area, areas, spawns, furniture, coverH, alder: true };
}

// Good Boy maps (goodboy.js): each 2 m cell becomes a 2×2 block of 1 m cells. A door narrows to a 1 m doorway
// through the 2 m wall, the door leaf on the near half and an open frame behind it. Rooms are the regions
// between walls and doors; only the ones with a lamp are lit.
function gbLayout(L) {
  const src = L.map, SW = src[0].length, SH = src.length, W = SW * 2, H = SH * 2;
  const g = [...Array(H)].map(() => Array(W).fill('#'));
  const area = [...Array(H)].map(() => Array(W).fill(-1));
  const at = (x, y) => (src[y] && src[y][x]) || '#';
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const region = [...Array(SH)].map(() => Array(SW).fill(-1));
  const areas = [];
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
    if (region[y][x] >= 0 || at(x, y) === '#' || at(x, y) === 'D') continue;
    const id = areas.length, q = [[x, y]];
    region[y][x] = id;
    let lit = false;
    for (let i = 0; i < q.length; i++) {
      const [cx, cy] = q[i];
      if (at(cx, cy) === 'L') lit = true;
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx, ny = cy + dy, c = at(nx, ny);
        if (c === '#' || c === 'D' || region[ny][nx] >= 0) continue;
        region[ny][nx] = id; q.push([nx, ny]);
      }
    }
    areas.push({ id, name: lit ? `Room ${id + 1}` : `Dark room ${id + 1}`, lit, kind: 'room', cells: [], entries: [], samples: [] });
  }
  const furniture = [], lamps = [], enemies = [], pickups = [], spawns = { attack: [], defend: [] };
  let exit = null, bowl = null, spawnYaw = 0;
  const Q = Math.PI / 2;
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
    const c = at(x, y), cx = x * 2 + 1, cz = y * 2 + 1;
    if (c === '#') continue;
    if (c === 'D') {
      const ns = at(x - 1, y) === '#' && at(x + 1, y) === '#';
      g[y * 2][x * 2] = 'D';
      if (ns) g[y * 2 + 1][x * 2] = 'O'; else g[y * 2][x * 2 + 1] = 'O';
      continue;
    }
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { g[y * 2 + dy][x * 2 + dx] = '.'; area[y * 2 + dy][x * 2 + dx] = region[y][x]; }
    const cells = (...pts) => pts.map(([dx, dy]) => [x * 2 + dx, y * 2 + dy]);
    if (c === 'P') {
      spawns.attack.push([x * 2, y * 2]);
      // Face down the longest open line.
      let best = -1;
      for (const [dx, dy, yaw] of [[1, 0, -Q], [-1, 0, Q], [0, 1, Math.PI], [0, -1, 0]]) {
        let n = 0; while (n < 30 && at(x + dx * (n + 1), y + dy * (n + 1)) !== '#') n++;
        if (n > best) { best = n; spawnYaw = yaw; }
      }
    } else if (c === 'X') exit = { x: cx, z: cz };
    else if (c === 'L') lamps.push([cx, cz]);
    else if (c === 'b') bowl = { x: cx, z: cz };
    else if ('eEZ'.includes(c)) enemies.push({ kind: c, x: cx, z: cz });
    else if ('asrhgv'.includes(c)) pickups.push({ kind: c, x: cx, z: cz });
    else if (c === 'T') furniture.push({ m: 'dining_table', x: cx, z: cz, r: 0, cells: cells([0, 0], [1, 0], [0, 1], [1, 1]), h: 0.88 });
    else if (c === 'C') furniture.push({ m: 'wooden_crate_02', x: cx - 0.5, z: cz - 0.5, r: Q, cells: cells([0, 0]), h: 0.92, stack: 2 }, { m: 'wooden_crate_02', x: cx + 0.5, z: cz + 0.5, r: 0.3, cells: cells([1, 1]), h: 0.92 });
    else if (c === 'W') furniture.push({ proc: 'washer', x: cx - 0.5, z: cz - 0.55, r: 0, cells: cells([0, 0]), h: 1.0 }, { proc: 'washer', x: cx + 0.5, z: cz - 0.55, r: 0, cells: cells([1, 0]), h: 1.0 });
    else if (c === 'M') furniture.push({ proc: 'meat', x: cx - 0.5, z: cz - 0.5, r: 0.4, cells: cells([0, 0]), h: 2.5 }, { proc: 'meat', x: cx + 0.5, z: cz + 0.5, r: 1.9, cells: cells([1, 1]), h: 2.5 });
    else if (c === 'K') furniture.push({ m: 'Sofa_01', x: cx, z: cz - 0.5, r: Math.PI, cells: cells([0, 0], [1, 0]), h: 0.8 });
  }
  const coverH = new Map();
  for (const f of furniture) for (const [x, y] of f.cells) { g[y][x] = 'T'; coverH.set(y * W + x, f.h); }
  return { W, H, g, area, areas, spawns, furniture, coverH, lamps, enemies, pickups, exit, bowl, spawnYaw,
    wallMat: L.wall, floorMat: L.floor, lampColor: L.lamp, lampModel: L.lampModel || 'modern_ceiling_lamp_01' };
}

// 'alder', 'gb0'..'gb3' or a key of places.js.
const layoutFor = (key) => PLACES[key] ? placeLayout(key) : (key.startsWith('gb') ? gbLayout(GB_LEVELS[+key.slice(2)]) : alderLayout());

const isFloorLike = (c) => c === '.' || c === 'T' || c === ',';

class GameMap {
  constructor(key = 'alder') {
    this.layout = key;
    Object.assign(this, layoutFor(key));
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      const a = this.area[y][x];
      if (a >= 0 && isFloorLike(this.g[y][x])) this.areas[a].cells.push([x, y]);
    }
    this.doors = [];
    this.doorAt = new Map();
    this.entries = [];
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      const c = this.g[y][x];
      if (c !== 'D' && c !== 'O') continue;
      // ns = passage runs north/south (door sits in an east-west wall)
      const ns = this.passable(x, y - 1) && this.passable(x, y + 1);
      const sides = ns ? [[x, y - 1], [x, y + 1]] : [[x - 1, y], [x + 1, y]];
      const entry = { cx: x, cy: y, ns, kind: c === 'D' ? 'door' : 'open', sides: [] };
      for (const [sx, sy] of sides) {
        const a = this.area[sy][sx];
        if (a < 0) continue;
        const ar = this.areas[a];
        // Corner-fed if the room cell just inside the entry touches a perpendicular wall.
        const n1 = ns ? this.g[sy][sx - 1] : this.g[sy - 1][sx];
        const n2 = ns ? this.g[sy][sx + 1] : this.g[sy + 1][sx];
        const type = (n1 === '#' || n2 === '#') ? 'corner-fed' : 'center-fed';
        entry.sides.push({ area: a, inner: [sx, sy], type });
        ar.entries.push({ entry, inner: [sx, sy], type });
      }
      this.entries.push(entry);
      if (c === 'D') {
        const door = { i: this.doors.length, cx: x, cy: y, ns, open: false, amt: 0, swing: 1, pivot: null };
        this.doors.push(door);
        this.doorAt.set(this.key(x, y), door);
      }
    }
    for (const ar of this.areas) {
      if (ar.kind !== 'room') continue;
      ar.types = [...new Set(ar.entries.map((e) => e.type))];
      ar.samples = ar.cells.filter(([x, y]) => (x + y) % 2 === 0 && this.g[y][x] !== 'T')
        .map(([x, y]) => ({ x: x + 0.5, y: 1.2, z: y + 0.5 }));
      // Light/centre point: cell nearest to centroid.
    }
    for (const ar of this.areas) {
      let sx = 0, sy = 0;
      for (const [x, y] of ar.cells) { sx += x; sy += y; }
      sx /= ar.cells.length; sy /= ar.cells.length;
      let best = ar.cells[0], bd = Infinity;
      for (const c of ar.cells) {
        const d = (c[0] - sx) ** 2 + (c[1] - sy) ** 2;
        if (d < bd) { bd = d; best = c; }
      }
      ar.center = { x: best[0] + 0.5, z: best[1] + 0.5 };
    }
  }

  key(x, y) { return y * this.W + x; }
  inB(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }
  cell(x, y) { return this.inB(x, y) ? this.g[y][x] : '#'; }
  passable(x, y) { const c = this.cell(x, y); return c !== '#' && c !== 'T'; }
  doorAtCell(x, y) { return this.doorAt.get(this.key(x, y)); }
  coverHeight(x, y) { return this.coverH.get(this.key(x, y)) ?? 1; }

  // The same questions in metres, so code that asks them also works in a scanned map (scanmap.js).
  wallAt(x, z) { return this.cell(Math.floor(x), Math.floor(z)) === '#'; }
  walkableAt(x, z) { return this.passable(Math.floor(x), Math.floor(z)); }
  blockedAt(x, z) { return this.blocksMove(Math.floor(x), Math.floor(z)); }
  doorNear(x, z) { return this.doorAtCell(Math.floor(x), Math.floor(z)); }
  surfaceY(x, z) { return this.cell(Math.floor(x), Math.floor(z)) === 'T' ? this.coverHeight(Math.floor(x), Math.floor(z)) : 0; }
  ceilAt(x, z) { return this.cell(Math.floor(x), Math.floor(z)) === ',' ? Infinity : WALL_H; }
  softAt(x, z) { const c = this.cell(Math.floor(x), Math.floor(z)); return c === 'T' || c === 'D'; }
  solidAt(x, y, z) {
    const cx = Math.floor(x), cz = Math.floor(z), c = this.cell(cx, cz);
    if (c === '#') return true;
    if (c === 'T') return y < this.coverHeight(cx, cz);
    if (c === 'D') return this.blocksMove(cx, cz) || y > DOOR_H;
    return c === 'O' && y > DOOR_H;
  }
  // Places someone could stand in an area, clear of the ways in: [x, z] in metres.
  spots(ar) { return ar.cells.filter(([x, y]) => this.g[y][x] === '.' && !this.entries.some((e) => Math.abs(e.cx - x) + Math.abs(e.cy - y) <= 1)).map(([x, y]) => [x + 0.5, y + 0.5]); }

  areaAtWorld(wx, wz) {
    const x = Math.floor(wx), y = Math.floor(wz);
    if (!this.inB(x, y)) return -1;
    return this.area[y][x];
  }
  areaById(id) { return this.areas[id]; }
  areaByName(n) { return this.areas.find((a) => a.name === n); }
  isLitAt(wx, wz) {
    let a = this.areaAtWorld(wx, wz);
    if (a < 0) {
      // On a door/opening cell: lit if either side is lit.
      const x = Math.floor(wx), y = Math.floor(wz);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const b = this.inB(x + dx, y + dy) ? this.area[y + dy][x + dx] : -1;
        if (b >= 0 && this.areas[b].lit) return true;
      }
      return false;
    }
    return this.areas[a].lit;
  }

  blocksMove(x, y) {
    const c = this.cell(x, y);
    if (c === '#' || c === 'T') return true;
    if (c === 'D') { const d = this.doorAtCell(x, y); return d.amt < 0.7; }
    return false;
  }

  // Push a circle (x,z,r) out of solid cells. Mutates p.
  collide(p, r) {
    for (let iter = 0; iter < 2; iter++) {
      const x0 = Math.floor(p.x - r), x1 = Math.floor(p.x + r);
      const z0 = Math.floor(p.z - r), z1 = Math.floor(p.z + r);
      for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
        if (!this.blocksMove(cx, cz)) continue;
        const qx = Math.max(cx, Math.min(p.x, cx + 1));
        const qz = Math.max(cz, Math.min(p.z, cz + 1));
        let dx = p.x - qx, dz = p.z - qz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2);
          p.x += (dx / d) * (r - d); p.z += (dz / d) * (r - d);
        } else {
          // Centre inside the cell: push out through the nearest face.
          const opts = [[p.x - cx, -1, 0], [cx + 1 - p.x, 1, 0], [p.z - cz, 0, -1], [cz + 1 - p.z, 0, 1]];
          opts.sort((a, b) => a[0] - b[0]);
          p.x += opts[0][1] * (opts[0][0] + r); p.z += opts[0][2] * (opts[0][0] + r);
        }
      }
    }
  }

  // Ray against level geometry. o,d: {x,y,z}, d normalised. Returns {t, nx, ny, nz, kind, door} or null.
  castRay(o, d, maxT) {
    let cx = Math.floor(o.x), cz = Math.floor(o.z);
    const stepX = d.x > 0 ? 1 : -1, stepZ = d.z > 0 ? 1 : -1;
    const tdx = d.x !== 0 ? Math.abs(1 / d.x) : Infinity;
    const tdz = d.z !== 0 ? Math.abs(1 / d.z) : Infinity;
    let tmx = d.x !== 0 ? (d.x > 0 ? cx + 1 - o.x : o.x - cx) * tdx : Infinity;
    let tmz = d.z !== 0 ? (d.z > 0 ? cz + 1 - o.z : o.z - cz) * tdz : Infinity;
    let tPlane = Infinity, planeKind = null;
    if (d.y < 0) { tPlane = -o.y / d.y; planeKind = 'floor'; }
    else if (d.y > 0) { tPlane = (WALL_H - o.y) / d.y; planeKind = 'ceil'; }
    const limit = Math.min(maxT, tPlane);
    let t = 0, nx = 0, nz = 0;
    for (let i = 0; i < 256; i++) {
      const tExit = Math.min(tmx, tmz, limit);
      const h = this._cellHit(cx, cz, o, d, t, tExit, nx, nz);
      if (h) return h;
      if (tExit >= limit) break;
      if (tmx < tmz) { cx += stepX; t = tmx; tmx += tdx; nx = -stepX; nz = 0; }
      else { cz += stepZ; t = tmz; tmz += tdz; nx = 0; nz = -stepZ; }
    }
    if (tPlane <= maxT) {
      if (planeKind === 'ceil' && this.cell(Math.floor(o.x + d.x * tPlane), Math.floor(o.z + d.z * tPlane)) === ',') return null;
      return { t: tPlane, nx: 0, ny: planeKind === 'floor' ? 1 : -1, nz: 0, kind: planeKind };
    }
    return null;
  }

  _cellHit(cx, cz, o, d, t0, t1, nx, nz) {
    const c = this.cell(cx, cz);
    if (c === '.' || c === ',') return null;
    if (c === '#') return { t: t0, nx, ny: 0, nz, kind: 'wall' };
    const y0 = o.y + d.y * t0, y1 = o.y + d.y * t1;
    if (c === 'T') {
      const ch = this.coverHeight(cx, cz);
      if (y0 <= ch) return { t: t0, nx, ny: 0, nz, kind: 'cover' };
      if (y1 <= ch && d.y < 0) return { t: (ch - o.y) / d.y, nx: 0, ny: 1, nz: 0, kind: 'cover' };
      return null;
    }
    // Door or opening: lintel above DOOR_H
    if (y0 >= DOOR_H) return { t: t0, nx, ny: 0, nz, kind: 'wall' };
    if (y1 >= DOOR_H && d.y > 0) return { t: (DOOR_H - o.y) / d.y, nx: 0, ny: -1, nz: 0, kind: 'wall' };
    if (c === 'D') {
      const door = this.doorAtCell(cx, cz);
      if (door.amt < 0.5) {
        // Panel plane through the cell centre.
        if (door.ns && d.z !== 0) {
          const tp = (cz + 0.5 - o.z) / d.z;
          if (tp >= t0 && tp <= t1) return { t: tp, nx: 0, ny: 0, nz: d.z > 0 ? -1 : 1, kind: 'door', door };
        } else if (!door.ns && d.x !== 0) {
          const tp = (cx + 0.5 - o.x) / d.x;
          if (tp >= t0 && tp <= t1) return { t: tp, nx: d.x > 0 ? -1 : 1, ny: 0, nz: 0, kind: 'door', door };
        }
      }
    }
    return null;
  }

  los(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return true;
    const h = this.castRay(a, { x: dx / len, y: dy / len, z: dz / len }, len);
    return !h || h.t >= len - 0.02;
  }

  // A* over cells; doors count as passable (bots open them). Returns world points.
  findPath(sx, sz, tx, tz) {
    const W = this.W, H = this.H;
    const s = [Math.floor(sx), Math.floor(sz)], t = [Math.floor(tx), Math.floor(tz)];
    if (!this.passable(t[0], t[1])) return null;
    const N = W * H;
    const gScore = new Float32Array(N).fill(Infinity);
    const from = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const heap = [];
    const push = (k, f) => {
      heap.push([f, k]);
      let i = heap.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1, r = l + 1; let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
        }
      }
      return top[1];
    };
    const hfn = (x, y) => Math.hypot(x - t[0], y - t[1]);
    const sk = this.key(s[0], s[1]), tk = this.key(t[0], t[1]);
    gScore[sk] = 0; push(sk, hfn(s[0], s[1]));
    while (heap.length) {
      const k = pop();
      if (closed[k]) continue;
      closed[k] = 1;
      if (k === tk) break;
      const x = k % W, y = (k / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (!this.passable(nx, ny)) continue;
        if (dx && dy) {
          // no corner cutting, and never diagonal through door cells
          if (!this.passable(x + dx, y) || !this.passable(x, y + dy)) continue;
          const c0 = this.cell(x, y), c1 = this.cell(nx, ny);
          if (c0 === 'D' || c1 === 'D' || c0 === 'O' || c1 === 'O') continue;
        }
        const nk = this.key(nx, ny);
        const ng = gScore[k] + (dx && dy ? 1.414 : 1);
        if (ng < gScore[nk]) { gScore[nk] = ng; from[nk] = k; push(nk, ng + hfn(nx, ny)); }
      }
    }
    if (from[tk] < 0 && sk !== tk) return null;
    const path = [];
    for (let k = tk; k !== sk && k >= 0; k = from[k]) path.push({ x: (k % W) + 0.5, z: ((k / W) | 0) + 0.5 });
    return path.reverse();
  }

  // ---------- Rendering ----------
  // Loads Poly Haven textures/models and builds the level. onProgress(0..1).
  async buildMeshes(scene, onProgress = () => {}) {
    // Everything this map draws hangs off one root, so levels can be swapped without rebuilding.
    const root = (this.root = new THREE.Group());
    scene.add(root);
    // Photographed surfaces (textures.js), lit and tinted the way Breakwater paints everything else.
    const images = new Map(), waiting = [];
    const image = (name, file) => {
      const id = name + file;
      if (images.has(id)) return images.get(id);
      const t = new THREE.Texture(), img = new Image();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      if (file === 'diff') t.colorSpace = THREE.SRGBColorSpace;
      waiting.push(new Promise((done) => { img.onload = img.onerror = () => { t.image = img; t.needsUpdate = true; done(); }; }));
      img.src = CQB.textures[name][file];
      images.set(id, t);
      return t;
    };
    const pbr = (name, opts = {}) => {
      const mat = new THREE.MeshStandardMaterial({ map: image(name, 'diff'), normalMap: image(name, 'nor'), roughness: opts.rough ?? 0.82, color: opts.color ?? 0xffffff, metalness: opts.metal ?? 0 });
      mat.userData.scale = opts.scale ?? 2;
      return mat;
    };
    const flat = (color, rough = 0.7, metal = 0.05) => { const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); m.userData.scale = 1; return m; };
    const glow = (color) => new THREE.MeshBasicMaterial({ color });
    const M = {
      plaster: pbr('beige_wall_001', { scale: 2.5 }),
      brick: pbr('brick_wall_001', { scale: 2 }),
      bathWall: pbr('floor_tiles_02', { scale: 1.2 }),
      garageWall: pbr('brick_wall_001', { scale: 2, color: 0xb9b2a8 }),
      concreteWall: pbr('grey_plaster', { scale: 2.5 }),
      ceiling: pbr('grey_plaster', { scale: 3, color: 0xe6e2da }),
      fence: pbr('brown_planks_05', { scale: 2 }),
      carpet: pbr('dirty_carpet', { scale: 2 }),
      laminate: pbr('laminate_floor_02', { scale: 2 }),
      parquet: pbr('herringbone_parquet', { scale: 2 }),
      kitchenFloor: pbr('floor_tiles_06', { scale: 1.5 }),
      bathFloor: pbr('interior_tiles', { scale: 1.2 }),
      concreteFloor: pbr('concrete_floor_worn_001', { scale: 3 }),
      garageFloor: pbr('garage_floor', { scale: 3 }),
      yard: pbr('brushed_concrete', { scale: 3 }),
      grass: pbr('grass_ground', { scale: 3 }),
      door: pbr('dark_wood', { scale: 1, color: 0xc8a882 }),
      planks: pbr('brown_planks_05', { scale: 1.6, color: 0xd8c4a4 }),
      steelWall: pbr('grey_plaster', { scale: 2.5, color: 0xd3dedb, rough: 0.5 }),
      hatch: flat(0x4e5f63, 0.45, 0.15),
      // Furniture
      wood: pbr('dark_wood', { scale: 1, color: 0xd9b48c, rough: 0.6 }),
      sofa: pbr('dirty_carpet', { scale: 0.7, color: 0x6f7f86, rough: 0.95 }), sofaLight: pbr('dirty_carpet', { scale: 0.7, color: 0x8b999d, rough: 0.95 }),
      tarp: pbr('dirty_carpet', { scale: 1.4, color: 0x8a94a0, rough: 0.9 }), stone: pbr('brushed_concrete', { scale: 1, color: 0x8c8a86, rough: 0.35 }),
      grey: flat(0x626c6f, 0.55, 0.2), dark: flat(0x1d2427, 0.6, 0.15), steel: flat(0x7b8486, 0.42, 0.45), sheet: flat(0xcfcabd, 0.95), card: flat(0x9c7a52, 0.95), sand: flat(0x9c8f72, 0.8),
      red: flat(0x8a3a2c, 0.55, 0.1), blue: flat(0x34506a, 0.75), olive: flat(0x5a6046, 0.8), olivePaint: flat(0x4d553f, 0.7, 0.08), leaf: flat(0x496b38, 0.9), rust: flat(0x7a4a30, 0.75, 0.2),
      lamp: glow(0xfff0cf), lampRed: glow(0xff5a35), screen: glow(0x4fb3b0),
    };
    // Ceilings in lit rooms pick up light bounced off the floor; fake it with a little self-illumination.
    M.ceilingLit = M.ceiling.clone();
    M.ceilingLit.userData.scale = M.ceiling.userData.scale;
    M.ceilingLit.emissive = new THREE.Color(0x6a6258);
    M.ceilingLit.emissiveMap = M.ceiling.map;
    const pickMats = (names = {}) => Object.fromEntries(Object.entries(names).map(([k, v]) => [k, M[v]]));
    const WALL_BY_AREA = this.place ? pickMats(this.place.walls) : this.alder ? { Bathroom: M.bathWall, Garage: M.garageWall, Storage: M.concreteWall, Closet: M.concreteWall } : {};
    const FLOOR_BY_AREA = this.place ? pickMats(this.place.floors) : this.alder ? { Bedroom: M.carpet, Office: M.laminate, 'Living Room': M.parquet, 'Main Hall': M.laminate, Kitchen: M.kitchenFloor, Bathroom: M.bathFloor, Closet: M.concreteFloor, Storage: M.concreteFloor, Garage: M.garageFloor } : {};
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe9e5dc, roughness: 0.45 });

    // Geometry buckets per material; quads get world-space UVs so textures tile seamlessly.
    const buckets = new Map();
    const push = (mat, geo) => { if (!buckets.has(mat)) buckets.set(mat, []); buckets.get(mat).push(geo); };
    const worldUV = (geo, scale, axis) => {
      const p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if (axis === 'y') uv.setXY(i, x / scale, -z / scale);
        else if (axis === 'x') uv.setXY(i, z / scale, y / scale);
        else uv.setXY(i, x / scale, y / scale);
      }
    };
    // Baked ambient occlusion in vertex colours: darker where floors meet walls, in corners and under furniture.
    // `near` sums a soft falloff from every solid cell around (px, pz); furniture only counts below its top.
    const near = (px, pz, py, skipX, skipZ) => {
      let o = 0;
      const cx = Math.floor(px), cz = Math.floor(pz);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx, z = cz + dz;
        if (x === skipX && z === skipZ) continue;
        const c = this.cell(x, z);
        if (c !== '#' && c !== 'T') continue;
        const w = c === 'T' ? 0.75 * Math.exp(-Math.max(0, py - this.coverHeight(x, z)) / 0.25) : 1;
        const qx = Math.max(x, Math.min(px, x + 1)), qz = Math.max(z, Math.min(pz, z + 1));
        o += w * Math.exp(-Math.hypot(px - qx, pz - qz) / 0.22);
      }
      return o;
    };
    const shade = (o) => 1 - 0.5 * (1 - Math.exp(-o * 0.9));
    const paint = (g, fn) => {
      const p = g.attributes.position, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) col.fill(fn(p.getX(i), p.getY(i), p.getZ(i)), i * 3, i * 3 + 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return g;
    };
    // Subdivide a plane with rows/columns bunched toward its edges so the occlusion gradient stays tight.
    const bunch = (g, w, h, cols, rows) => {
      const p = g.attributes.position;
      const remap = (v, size, splits) => { const t = (v / size + 0.5) * (splits.length - 1), i = Math.max(0, Math.min(splits.length - 2, Math.floor(t))); return splits[i] + (splits[i + 1] - splits[i]) * (t - i) - size / 2; };
      for (let i = 0; i < p.count; i++) p.setXY(i, remap(p.getX(i), w, cols), remap(p.getY(i), h, rows));
      return g;
    };
    const COLS = [0, 0.15, 0.5, 0.85, 1];
    // Vertical quad on the face of cell (x,y) pointing along (dx,dy), from height y0 to y1.
    const wallQuad = (mat, x, y, dx, dy, y0, y1) => {
      const H = y1 - y0, e1 = Math.min(0.12, H * 0.2), e2 = Math.min(0.4, H * 0.4);
      const g = bunch(new THREE.PlaneGeometry(1, H, 4, 6), 1, H, COLS, [0, e1, e2, H / 2, H - e2, H - e1, H]);
      g.rotateY(Math.atan2(dx, dy));
      g.translate(x + 0.5 + dx * 0.5, (y0 + y1) / 2, y + 0.5 + dy * 0.5);
      worldUV(g, mat.userData.scale, dx ? 'x' : 'z');
      paint(g, (px, py, pz) => shade(near(px + dx * 0.02, pz + dy * 0.02, py, x, y) + Math.exp(-py / 0.22) + 0.6 * Math.exp(-(WALL_H - py) / 0.3)));
      push(mat, g);
    };
    const floorQuad = (mat, x, y, h = 0, down = false) => {
      const g = bunch(new THREE.PlaneGeometry(1, 1, 4, 4), 1, 1, COLS, COLS);
      g.rotateX(down ? Math.PI / 2 : -Math.PI / 2);
      g.translate(x + 0.5, h, y + 0.5);
      worldUV(g, mat.userData.scale, 'y');
      paint(g, (px, py, pz) => shade(near(px, pz, py) * (down ? 0.8 : 1)));
      push(mat, g);
    };
    const boxAt = (mat, w, h, d, x, y, z, ry = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.rotateY(ry);
      g.translate(x, y, z);
      push(mat, paint(g, () => 1));
    };
    const areaOf = (x, y) => (this.inB(x, y) ? this.area[y][x] : -1);
    const sideArea = (x, y) => {
      // Area a door/opening cell belongs to visually: first neighbouring area found.
      let a = areaOf(x, y);
      if (a >= 0) return a;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { a = areaOf(x + dx, y + dy); if (a >= 0) return a; }
      return -1;
    };
    const baseWall = M[this.wallMat] || M.plaster, baseFloor = M[this.floorMat] || M.laminate;
    const wallMatFor = (a) => (a < 0 ? baseWall : this.areas[a].kind === 'yard' ? M.brick : WALL_BY_AREA[this.areas[a].name] || baseWall);
    const floorMatFor = (a) => (a < 0 ? baseFloor : this.areas[a].kind === 'yard' ? M.yard : FLOOR_BY_AREA[this.areas[a].name] || baseFloor);
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      const c = this.g[y][x];
      if (c === '#') {
        // Fence = wall cell that only borders the yard.
        let yardOnly = true, any = false;
        for (const [dx, dy] of DIRS) {
          const n = this.cell(x + dx, y + dy);
          if (n !== '#' && this.inB(x + dx, y + dy)) { any = true; if (n !== ',') yardOnly = false; }
        }
        if (!any) continue;
        for (const [dx, dy] of DIRS) {
          const nx = x + dx, ny = y + dy;
          if (!this.inB(nx, ny)) continue;
          const n = this.g[ny][nx];
          if (n === '#') continue;
          if (yardOnly) { wallQuad(M.fence, x, y, dx, dy, 0, 2.0); continue; }
          const a = n === 'D' || n === 'O' ? sideArea(nx, ny) : areaOf(nx, ny);
          const mat = wallMatFor(a);
          wallQuad(mat, x, y, dx, dy, 0, WALL_H);
          // Baseboard on interior plaster walls.
          if (mat === M.plaster && n !== 'D' && n !== 'O') {
            const ry = Math.atan2(dx, dy);
            boxAt(trimMat, 1, 0.09, 0.016, x + 0.5 + dx * 0.508, 0.045, y + 0.5 + dy * 0.508, ry);
          }
        }
      } else {
        const isYard = c === ',';
        let a = c === 'D' || c === 'O' ? sideArea(x, y) : areaOf(x, y);
        if (isYard) {
          // Concrete paths to both doors and along the house, grass elsewhere.
          const path = this.alder ? y === 22 || (x >= 13 && x <= 16) || (x >= 36 && x <= 38) : this.layout === 'killhouse' || this.doors.some((d) => d.ns && Math.abs(d.cx - x) < 2);
          floorQuad(path ? M.yard : M.grass, x, y);
        } else {
          floorQuad(floorMatFor(a), x, y);
          floorQuad(a >= 0 && this.areas[a].lit ? M.ceilingLit : M.ceiling, x, y, WALL_H, true);
        }
        if (c === 'D' || c === 'O') {
          const ns = this.passable(x, y - 1) && this.passable(x, y + 1);
          // Lintel underside and faces.
          floorQuad(a >= 0 && this.areas[a].lit && this.areas[a].kind !== 'yard' ? M.ceilingLit : M.ceiling, x, y, DOOR_H, true);
          for (const s of [-1, 1]) {
            const [dx, dy] = ns ? [0, s] : [s, 0];
            const sa = areaOf(x + dx, y + dy);
            wallQuad(wallMatFor(sa), x, y, dx, dy, DOOR_H, WALL_H);
          }
          if (c === 'D') {
            // Door casing on both faces.
            for (const s of [-1, 1]) {
              const off = 0.5 + 0.008;
              if (ns) {
                const zf = y + 0.5 + s * off;
                boxAt(trimMat, 0.07, DOOR_H + 0.07, 0.016, x + 0.035, (DOOR_H + 0.07) / 2, zf);
                boxAt(trimMat, 0.07, DOOR_H + 0.07, 0.016, x + 0.965, (DOOR_H + 0.07) / 2, zf);
                boxAt(trimMat, 1.0, 0.07, 0.016, x + 0.5, DOOR_H + 0.035, zf);
              } else {
                const xf = x + 0.5 + s * off;
                boxAt(trimMat, 0.016, DOOR_H + 0.07, 0.07, xf, (DOOR_H + 0.07) / 2, y + 0.035);
                boxAt(trimMat, 0.016, DOOR_H + 0.07, 0.07, xf, (DOOR_H + 0.07) / 2, y + 0.965);
                boxAt(trimMat, 0.016, 0.07, 1.0, xf, DOOR_H + 0.035, y + 0.5);
              }
            }
          }
        }
      }
    }
    // Roof edge / fascia along the front of the house, seen from the yard.
    if (this.alder) boxAt(new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.8 }), this.W, 0.35, 0.3, this.W / 2, WALL_H + 0.1, 22.1);
    onProgress(0.4);
    for (const f of this.furniture) if (!f.proc) dress(f, (name, geo) => push(M[name], geo));
    this.fittings(push, M);
    const outdoors = this.areas.some((a) => a.kind === 'yard');
    // Ground outside the fence + night sky.
    if (outdoors) {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), pbr('grass_ground', { scale: 3, color: 0x4c5545 }));
    const gp = ground.geometry.attributes.position, guv = ground.geometry.attributes.uv;
    for (let i = 0; i < gp.count; i++) guv.setXY(i, gp.getX(i) / 3, gp.getZ(i) / 3);
    ground.position.set(this.W / 2, -0.03, 20);
    root.add(ground);
    root.add(makeSky());
    }

    // Doors: pivot at hinge, panel offset along local +x.
    const panelGeo = new THREE.BoxGeometry(0.9, DOOR_H - 0.02, 0.045).translate(0.45, (DOOR_H - 0.02) / 2, 0);
    worldUV(panelGeo, 1, 'z');
    const knobGeo = new THREE.SphereGeometry(0.03, 12, 8);
    const knobMat = new THREE.MeshStandardMaterial({ color: 0xb8a070, metalness: 0.9, roughness: 0.25 });
    const plateGeo = new THREE.BoxGeometry(0.04, 0.16, 0.006);
    for (const d of this.doors) {
      const pivot = new THREE.Group();
      if (d.ns) { pivot.position.set(d.cx + 0.05, 0, d.cy + 0.5); pivot.userData.base = 0; }
      else { pivot.position.set(d.cx + 0.5, 0, d.cy + 0.05); pivot.userData.base = -Math.PI / 2; }
      pivot.rotation.y = pivot.userData.base;
      const panel = new THREE.Mesh(panelGeo, this.layout === 'kestrel' ? M.hatch : M.door);
      panel.castShadow = panel.receiveShadow = true;
      pivot.add(panel);
      for (const s of [-1, 1]) {
        const k = new THREE.Mesh(knobGeo, knobMat);
        k.position.set(0.8, 1.0, s * 0.055);
        pivot.add(k);
        const pl = new THREE.Mesh(plateGeo, knobMat);
        pl.position.set(0.8, 1.0, s * 0.025);
        pivot.add(pl);
      }
      root.add(pivot);
      d.pivot = pivot;
    }

    for (const f of this.furniture) if (f.proc) { const o = makeProp(f.proc); o.position.set(f.x, 0, f.z); o.rotation.y = f.r || 0; root.add(o); }

    // Lighting: ceiling fittings in lit rooms, street lamps in the yard.
    const addLamp = (x, z, intensity, dist, color = 0xffe1b5) => {
      const l = new THREE.PointLight(color, intensity, dist, 1.6);
      l.position.set(x, WALL_H - 0.5, z);
      const tube = M['lamp' + color] ??= glow(new THREE.Color(color).multiplyScalar(1.5));
      push(M.dark, new THREE.BoxGeometry(0.62, 0.05, 0.2).translate(x, WALL_H - 0.03, z));
      push(tube, new THREE.BoxGeometry(0.54, 0.02, 0.13).translate(x, WALL_H - 0.062, z));
      tube.userData.on ??= tube.color.clone(); tube.userData.off ??= new THREE.Color(0x15191b);
      (this.power ??= []).push({ l, tube, i: intensity });
      root.add(l);
    };
    if (this.lamps) for (const [x, z] of this.lamps) addLamp(x, z, 8, 11, this.lampColor);
    if (this.place) for (const ar of this.areas) if (ar.lit && ar.kind !== 'yard') for (const [x, z, i, d] of lampSpots(ar)) addLamp(x, z, i, d, this.lampColor);
    for (const ar of this.areas) {
      if (!this.alder) break;
      if (!ar.lit || ar.kind === 'yard') continue;
      if (ar.name === 'Main Hall') {
        for (const x of [5, 15, 26, 38]) addLamp(x + 0.5, 10, 5, 7);
        addLamp(14.9, 17, 4, 6);
      } else if (ar.name === 'Living Room') {
        addLamp(31, 3, 7, 7); addLamp(40, 4.5, 8, 9);
      } else if (ar.name === 'Garage') {
        addLamp(34, 16, 9, 10, 0xd8e6ff); addLamp(41, 16, 9, 10, 0xd8e6ff);
      } else if (ar.name === 'Kitchen') {
        addLamp(6, 16, 8, 9);
      } else addLamp(ar.center.x, ar.center.z, 7, 8);
    }
    if (this.alder) for (const x of [8, 23, 38]) {
      const l = new THREE.PointLight(0xffc98a, 14, 16, 1.5);
      l.position.set(x, 3.6, 25.0);
      root.add(l);
    }
    if (this.place && outdoors) for (const [x, z] of yardLamps(this)) {
      const l = new THREE.PointLight(0xffc98a, 13, 16, 1.5);
      l.position.set(x, 3.5, z + 0.6);
      root.add(l);
      dress({ m: 'street_lamp_01', x, z, r: 0 }, (name, geo) => push(M[name], geo));
    }
    root.add(new THREE.HemisphereLight(0x6f8093, 0x3a332a, this.layout.startsWith('gb') ? 0.4 : 0.95));
    for (const [mat, geos] of buckets) {
      if (!geos.length) continue;
      mat.vertexColors = !mat.isMeshBasicMaterial;
      const mesh = new THREE.Mesh(merge(geos), mat);
      mesh.receiveShadow = true;
      mesh.castShadow = mat !== M.ceiling && !mat.isMeshBasicMaterial;
      root.add(mesh);
    }
    await Promise.all(waiting);
    // Good Boy: the red square you walk onto to leave, and Biscuit's bowl where it was.
    if (this.exit) {
      const ex = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xa8141c }));
      ex.position.set(this.exit.x, 0.012, this.exit.z);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, WALL_H, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
      col.position.set(this.exit.x, WALL_H / 2, this.exit.z);
      const l = new THREE.PointLight(0xff3020, 2.5, 5, 1.6);
      l.position.set(this.exit.x, 1.2, this.exit.z);
      root.add(ex, col, l);
      this.exitGlow = col;
    }
    if (this.bowl) { const b = makeProp('bowl'); b.position.set(this.bowl.x - 0.4, 0, this.bowl.z - 0.3); root.add(b); }
    onProgress(1);
  }

  // Cut the power: every fitting goes dark and suspects lose sight of anyone without a light.
  setDark(on) {
    for (const a of this.areas) { a.litBase ??= a.lit; a.lit = a.kind === 'yard' ? a.litBase : a.litBase && !on; }
    for (const { l, tube, i } of this.power || []) { l.intensity = on ? 0 : i; tube.color.copy(on ? tube.userData.off : tube.userData.on); }
  }

  // Skirting-level detail that belongs to the building rather than a room: pipes and cable runs below decks.
  fittings(push, M) {
    if (this.layout !== 'kestrel') return;
    const run = (mat, r, x0, x1, y, z) => push(mat, new THREE.CylinderGeometry(r, r, x1 - x0, 10).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, y, z));
    run(M.rust, 0.06, 1, 39, WALL_H - 0.14, 7.12); run(M.grey, 0.045, 1, 39, WALL_H - 0.12, 7.28); run(M.steel, 0.035, 1, 39, WALL_H - 0.3, 7.08); run(M.red, 0.04, 1, 39, WALL_H - 0.14, 8.88);
    for (let x = 3; x < 39; x += 3) push(M.dark, new THREE.BoxGeometry(0.05, 0.16, 2).translate(x, WALL_H - 0.08, 8));
    for (const z of [7.012, 8.988]) push(M.red, new THREE.BoxGeometry(38, 0.05, 0.012).translate(20, 1.15, z));
    run(M.rust, 0.11, 18, 29, WALL_H - 0.25, 10.4); run(M.grey, 0.08, 18, 29, WALL_H - 0.22, 15.6);
  }

  updateDoors(dt) {
    for (const d of this.doors) {
      const target = d.open ? 1 : 0;
      if (d.amt !== target) {
        d.amt += Math.sign(target - d.amt) * dt * (d.slam > 0 ? 9 : 2.2);
        d.slam = Math.max(0, (d.slam || 0) - dt);
        if ((target === 1 && d.amt > 1) || (target === 0 && d.amt < 0)) d.amt = target;
      }
      if (d.pivot) d.pivot.rotation.y = d.pivot.userData.base + d.swing * (Math.PI / 2) * d.amt;
    }
  }

  // Swing away from whoever opens it.
  setDoor(door, open, fromX, fromZ) {
    if (open && !door.open && fromX !== undefined) {
      if (door.ns) door.swing = fromZ < door.cy + 0.5 ? -1 : 1;
      else door.swing = fromX < door.cx + 0.5 ? 1 : -1;
    }
    door.open = open;
  }
}

// Ceiling lights spread evenly along a room's long side: [x, z, intensity, reach].
function lampSpots(ar) {
  const xs = ar.cells.map((c) => c[0]), zs = ar.cells.map((c) => c[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs) + 1, z0 = Math.min(...zs), z1 = Math.max(...zs) + 1, w = x1 - x0, d = z1 - z0;
  const n = Math.max(1, Math.round(Math.max(w, d) / (ar.kind === 'hall' ? 9 : 8))), out = [];
  for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; out.push(w >= d ? [x0 + w * k, (z0 + z1) / 2, ar.kind === 'hall' ? 6 : 8, 10] : [(x0 + x1) / 2, z0 + d * k, ar.kind === 'hall' ? 6 : 8, 10]); }
  return out;
}
function yardLamps(map) {
  const yard = map.areas.find((a) => a.kind === 'yard').cells, z = map.spawns.attack[0][1], xs = yard.filter((c) => c[1] === z).map((c) => c[0]), a = Math.min(...xs), b = Math.max(...xs);
  return [0.15, 0.5, 0.85].map((k) => [a + (b - a) * k, z + (z > map.H / 2 ? 0.9 : -0.9)]);
}

// Simple props with moving or odd shapes.
function makeProp(kind) {
  const g = new THREE.Group();
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o });
  const box = (m, w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
  if (kind === 'washer') {
    box(mat(0xe2e0d8, { roughness: 0.3 }), 0.68, 0.9, 0.66, 0, 0.45, 0);
    box(mat(0xc8c6be), 0.68, 0.12, 0.08, 0, 0.84, 0.29);
    const port = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 24).rotateX(Math.PI / 2), mat(0x1a2224, { roughness: 0.1, metalness: 0.3 }));
    port.position.set(0, 0.48, 0.335); g.add(port);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 24), mat(0x9aa0a4, { metalness: 0.8, roughness: 0.3 }));
    rim.position.set(0, 0.48, 0.345); g.add(rim);
  } else if (kind === 'meat') {
    const steel = mat(0x8a9094, { metalness: 0.9, roughness: 0.35 });
    box(steel, 0.02, 0.5, 0.02, 0, WALL_H - 0.25, 0);
    box(mat(0x7c2420, { roughness: 0.45 }), 0.42, 1.25, 0.3, 0, 1.55, 0);
    box(mat(0xd9bfa6, { roughness: 0.6 }), 0.38, 0.22, 0.32, 0, 2.2, 0);
    box(mat(0xd9bfa6, { roughness: 0.6 }), 0.14, 0.7, 0.16, 0.16, 1.25, 0.06);
    box(mat(0x5e1714, { roughness: 0.4 }), 0.3, 0.5, 0.31, -0.03, 1.0, 0);
  } else if (kind === 'bowl') {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.07, 20), mat(0xa0261c, { roughness: 0.25 }));
    bowl.position.y = 0.035; g.add(bowl);
    box(mat(0x2d5f8a), 0.22, 0.012, 0.08, 0.32, 0.006, 0.12).rotation.y = 0.6; // the leash, cut
  }
  return g;
}

// Night sky: gradient dome with stars.
function makeSky() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#02040a'); gr.addColorStop(0.45, '#0a1220'); gr.addColorStop(0.5, '#1a2230'); gr.addColorStop(1, '#0a0c10');
  x.fillStyle = gr; x.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 900; i++) {
    const sy = Math.random() * 250, a = Math.random() * 0.8 * (1 - sy / 260);
    x.fillStyle = `rgba(255,255,255,${a})`;
    x.fillRect(Math.random() * 1024, sy, Math.random() < 0.1 ? 2 : 1, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.position.set(23, 0, 13);
  return sky;
}
return { WALL_H, DOOR_H, GameMap };
})();
