// Places drawn in 1 m cells, one character each: # wall, . floor, , yard, D door, O open doorway.
// `rooms` names the region around a cell; anything unnamed is a hall. `spec` overrides the head count.
CQB.places = (() => {
  const Q = Math.PI / 2, yard = '#' + ','.repeat(24) + '#'
  const PLACES = {
    killhouse: {
      name: 'Harbour Kill House', title: 'Dynamic entry',
      brief: 'A training block on the north quay, built for speed. Long corridors link small rooms, so you sprint, plant, clear and sprint again.\n\nLive suspects are inside. Move fast through the doors: a crew that is still turning round can’t shoot straight.',
      wall: 'planks', floor: 'concreteFloor', lampColor: 0xe6efff, spawnYaw: 0,
      map: [
        '############################################',
        '#.......#............#........#............#',
        '#.......#............#........#............#',
        '#.......D............D........D............#',
        '#.......#............#........#............#',
        '#.......#............#........#............#',
        '#.......#............#........#............#',
        '####D##########D##########D##########D######',
        '#..........................................#',
        '#..........................................#',
        '##D#########D###########D###########D#######',
        '#.....#...........#............#...........#',
        '#.....#...........#............#...........#',
        '#.....#...........O............D...........#',
        '#.....#...........#............#...........#',
        '#.....#...........#............#...........#',
        '#.....#...........#............#...........#',
        '###D#################################D######',
        '#' + ','.repeat(42) + '#', '#' + ','.repeat(42) + '#', '#' + ','.repeat(42) + '#', '#' + ','.repeat(42) + '#',
        '############################################',
      ],
      rooms: [['Room 1', 1, 1], ['Room 2', 9, 1], ['Room 3', 22, 1], ['Room 4', 31, 1], ['Long Hall', 1, 8, 'hall'], ['Room 5', 1, 11], ['Room 6', 7, 11], ['Room 7', 19, 11], ['Room 8', 32, 11], ['Yard', 1, 18, 'yard']],
      dark: ['Room 3', 'Room 6'],
      attack: [[3, 20], [4, 21], [2, 21], [5, 20], [1, 20], [6, 21]], defend: [[4, 3], [17, 3], [27, 3], [39, 3], [9, 12], [27, 14]],
      furniture: [
        ['wooden_crate_02', 5, 2, 1, 1, 0.92], ['wooden_crate_02', 13, 5, 1, 1, 0.92, 2], ['Barrel_01', 18, 2, 1, 1, 0.88], ['dining_table', 24, 4, 2, 2, 0.88], ['metal_office_desk', 35, 4, 2, 1, 0.79], ['steel_frame_shelves_02', 41, 1, 1, 1, 2.14],
        ['wooden_military_crate', 14, 8, 2, 1, 0.92], ['Barrel_01', 29, 9, 1, 1, 0.88], ['wooden_crate_02', 1, 15, 1, 1, 0.92], ['Sofa_01', 9, 14, 2, 1, 0.8], ['steel_frame_shelves_02', 16, 16, 1, 1, 2.14], ['wooden_military_crate', 23, 14, 2, 1, 0.92], ['wooden_crate_02', 28, 11, 1, 1, 0.92], ['dining_table', 34, 13, 2, 2, 0.88], ['drawer_cabinet', 40, 16, 2, 1, 1.88],
        ['wooden_military_crate', 14, 19, 2, 1, 0.92], ['Barrel_01', 23, 20, 1, 1, 0.88], ['wooden_crate_02', 31, 19, 1, 1, 0.92],
      ],
      spec: { hostiles: 5, hostages: 0, civilians: 1, grace: 0.5 },
    },
    kestrel: {
      name: 'Kestrel, Below Decks', title: 'Ship raid',
      brief: 'The flight deck is ours, but part of the boarding crew has sealed itself in below. Two of Kestrel’s engineers are being held somewhere along the main passage.\n\nObjectives: free the engineers, then arrest or neutralize everyone who took the ship. You come down the ladderwell on the port side. The passage runs the whole length of the ship and every compartment opens onto it.',
      wall: 'steelWall', floor: 'garageFloor', lampColor: 0xffd3a0, spawnYaw: 0,
      map: [
        '########################################',
        '#.......#.......#......#.......#.......#',
        '#.......#.......#......#.......#.......#',
        '#.......#.......O......#.......D.......#',
        '#.......#.......#......#.......#.......#',
        '#.......#.......#......#.......#.......#',
        '####D#######D######D#######D#######D####',
        '#......................................#',
        '#......................................#',
        '###D########D##########D##########D#####',
        '#......#.........#...........#.........#',
        '#......#.........#...........#.........#',
        '#......#.........D...........O.........#',
        '#......#.........#...........#.........#',
        '#......#.........#...........#.........#',
        '#......#.........#...........#.........#',
        '########################################',
      ],
      rooms: [['Berthing', 1, 1], ['Mess', 9, 1], ['Galley', 17, 1], ['Armoury', 24, 1], ['Radio Room', 32, 1], ['Main Passage', 1, 7, 'hall'], ['Ladderwell', 1, 10, 'hall'], ['Engine Control', 8, 10], ['Engine Room', 18, 10], ['Machine Shop', 30, 10]],
      dark: ['Berthing', 'Engine Room'],
      attack: [[3, 13], [2, 14], [4, 14], [5, 13], [1, 13], [3, 15]], defend: [[4, 3], [13, 2], [36, 3], [36, 14], [24, 14], [13, 12]],
      furniture: [
        ['bunk', 1, 1, 1, 2, 1.7], ['bunk', 6, 1, 1, 2, 1.7], ['bunk', 1, 4, 1, 2, 1.7], ['dining_table', 10, 2, 2, 2, 0.88], ['dining_table', 13, 4, 2, 1, 0.88], ['painted_wooden_cabinet', 20, 1, 2, 1, 1.18], ['metal_office_desk', 18, 4, 2, 1, 0.79],
        ['steel_frame_shelves_02', 24, 1, 1, 1, 2.14], ['steel_frame_shelves_02', 26, 1, 1, 1, 2.14], ['wooden_military_crate', 28, 4, 2, 1, 0.92], ['console', 34, 1, 3, 1, 1.25], ['console', 38, 4, 1, 1, 1.25],
        ['console', 10, 14, 4, 1, 1.25], ['locker', 8, 10, 1, 1, 1.95], ['engine', 20, 12, 3, 2, 1.55], ['engine', 25, 12, 3, 2, 1.55], ['Barrel_01', 28, 10, 1, 1, 0.88], ['tool_cart', 31, 15, 1, 1, 0.96], ['metal_office_desk', 34, 12, 2, 1, 0.79], ['wooden_crate_02', 38, 10, 1, 1, 0.92, 2], ['wooden_crate_02', 20, 7, 1, 1, 0.92], ['Barrel_01', 33, 8, 1, 1, 0.88],
      ],
      spec: { hostiles: 8, hostages: 2, civilians: 0, grace: 1.5 },
    },
    house: {
      name: 'Marlow Street House', title: 'Hostage taking',
      brief: 'An armed crew forced their way into a family house this morning and is holding the people inside. They have refused to talk. You are at the back of the garden, out of sight of the front windows.\n\nObjectives: free the hostages, arrest or neutralize every suspect, and secure anyone else you find. The left door opens into the family room and the right one into the dining room, with the kitchen between them. A hallway links everything behind, so clear it before someone uses it to get around you. If you wait too long, they will start shooting hostages.',
      wall: 'plaster', floor: 'laminate', lampColor: 0xffe1b5, spawnYaw: Math.PI,
      map: [
        '##########################', yard, yard, yard, yard,
        '####D###########D####,,,,#',
        '#......#......#.....#,,,,#',
        '#......#......#.....#,,,,#',
        '#......O......O.....#,,,,#',
        '#......#......#.....#,,,,#',
        '#......#......#.....#,,,,#',
        '#......####D###.....#,,,,#',
        '#......#......#.....#,,,,#',
        '#......D......D.....#,,,,#',
        '##D#####......#.....#,,,,#',
        '#...#..#......###D###,,,,#',
        '#...D..#......#.....#,,,,#',
        '#...#..#......D.....#,,,,#',
        '#...#####D#####.....#,,,,#',
        '#...D.........#.....#,,,,#',
        '#...#.........O.....#,,,,#',
        '#...#.........#.....#,,,,#',
        '#########D########D##,,,,#',
        yard, yard,
        '##########################',
      ],
      rooms: [['Garden', 1, 1, 'yard'], ['Family Room', 1, 6], ['Kitchen', 8, 6], ['Dining Room', 15, 6], ['Hallway', 8, 12, 'hall'], ['Side Hall', 1, 15, 'hall'], ['Closet', 5, 15], ['Entry', 5, 19], ['Living Room', 15, 16]],
      dark: ['Closet'],
      floors: { 'Family Room': 'carpet', Kitchen: 'kitchenFloor', 'Dining Room': 'parquet', 'Living Room': 'parquet', Entry: 'bathFloor', Closet: 'concreteFloor' },
      attack: [[4, 2], [5, 1], [3, 1], [6, 2], [2, 2], [7, 1]], defend: [[17, 21], [7, 20], [2, 17], [11, 14], [12, 7], [3, 10]],
      furniture: [
        ['Sofa_01', 2, 9, 2, 1, 0.8], ['CoffeeTable_01', 3, 7, 2, 1, 0.52], ['modern_wooden_cabinet', 1, 12, 1, 1, 0.68], ['ArmChair_01', 6, 12, 1, 1, 1.0], ['counter', 9, 6, 4, 1, 0.92], ['counter', 13, 10, 1, 1, 0.92], ['dining_table', 17, 8, 2, 2, 0.88], ['drawer_cabinet', 18, 14, 2, 1, 1.88],
        ['painted_wooden_cabinet', 13, 15, 1, 1, 1.18], ['cardboard_box_01', 6, 15, 1, 1, 0.5], ['painted_wooden_cabinet', 12, 21, 2, 1, 1.18], ['wooden_bookshelf_worn', 19, 17, 1, 2, 2.06], ['Sofa_01', 16, 19, 2, 1, 0.8], ['CoffeeTable_01', 16, 17, 1, 1, 0.52], ['planter_box_01', 13, 4, 2, 1, 0.55],
      ],
      spec: { civilians: 2, grace: 1 },
    },
    apartment: {
      name: 'Riverside Apartments 12C', title: 'Hostage taking',
      brief: 'Neighbours reported shouting and a gunshot from a one-bedroom apartment. At least three armed suspects are inside and one of them is holding a hostage at gunpoint. There may be another resident in there too.\n\nObjectives: free the hostage, arrest or neutralize every suspect, and secure anyone else you find. You come in from the landing through the kitchen. The bedroom and bathroom connect at the back, so watch for someone circling behind you. If you wait too long, he will shoot the hostage.',
      wall: 'plaster', floor: 'laminate', lampColor: 0xffdcab, spawnYaw: 0,
      map: [
        '#################',
        '#......#........#',
        '#......#........#',
        '#......D........#',
        '#......#........#',
        '#......#........#',
        '##D#####........#',
        '#...#######O#####',
        '#...#....#......#',
        '#...D....#......#',
        '#...#....D......#',
        '#...#....#......#',
        '#####....#......#',
        '############D####',
        '#...............#',
        '#...............#',
        '#################',
      ],
      rooms: [['Bedroom', 1, 1], ['Living Room', 8, 1], ['Passage', 1, 7, 'hall'], ['Bathroom', 5, 8], ['Kitchen', 10, 8], ['Landing', 1, 14, 'hall']],
      dark: ['Passage'],
      floors: { Bedroom: 'carpet', 'Living Room': 'parquet', Bathroom: 'bathFloor', Kitchen: 'kitchenFloor', Landing: 'concreteFloor' },
      walls: { Bathroom: 'bathWall', Landing: 'brick' },
      attack: [[12, 15], [11, 15], [10, 14], [9, 15], [8, 14], [7, 15]], defend: [[13, 4], [5, 3], [2, 10], [7, 11]],
      furniture: [['GothicBed_01', 2, 1, 2, 2, 0.6], ['ClassicNightstand_01', 4, 1, 1, 1, 0.7], ['painted_wooden_cabinet', 1, 5, 1, 1, 1.18], ['Sofa_01', 11, 3, 2, 1, 0.8], ['CoffeeTable_01', 11, 1, 2, 1, 0.52], ['wooden_bookshelf_worn', 15, 4, 1, 2, 2.06], ['counter', 15, 8, 1, 3, 0.92], ['locker', 8, 12, 1, 1, 1.4]],
      spec: { hostiles: 3, hostages: 1, civilians: 1, grace: 1.5 },
    },
  }

  function layout(key) {
    const L = PLACES[key], H = L.map.length, W = L.map[0].length
    const g = L.map.map((r) => [...r]), area = g.map((r) => r.map(() => -1)), areas = []
    if (g.some((r) => r.length !== W)) throw Error(key + ': uneven rows')
    const fill = (x0, y0, a) => {
      const q = [[x0, y0]]
      area[y0][x0] = a.id
      while (q.length) {
        const [x, y] = q.pop()
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const c = g[y + dy]?.[x + dx]
          if ((c !== '.' && c !== ',') || area[y + dy][x + dx] >= 0) continue
          area[y + dy][x + dx] = a.id
          q.push([x + dx, y + dy])
        }
      }
    }
    const make = (name, x, y, kind = 'room') => { const a = { id: areas.length, name, lit: !(L.dark || []).includes(name), kind, cells: [], entries: [], samples: [] }; areas.push(a); fill(x, y, a) }
    for (const r of L.rooms) make(...r)
    g.forEach((r, y) => r.forEach((c, x) => { if ((c === '.' || c === ',') && area[y][x] < 0) make(c === ',' ? 'Yard' : 'Hall', x, y, c === ',' ? 'yard' : 'hall') }))
    const furniture = [], coverH = new Map()
    for (const [m, x, y, w, d, h, stack] of L.furniture) {
      const cells = []
      for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
        if (g[y + j][x + i] !== '.' && g[y + j][x + i] !== ',') throw Error(`${key}: ${m} at ${x},${y} is in a wall`)
        cells.push([x + i, y + j])
      }
      for (const [i, j] of cells) { g[j][i] = 'T'; coverH.set(j * W + i, h) }
      furniture.push({ m, x: x + w / 2, z: y + d / 2, r: d > w ? Q : 0, cells, h, stack, len: Math.max(w, d), wide: Math.min(w, d) })
    }
    return { W, H, g, area, areas, spawns: { attack: L.attack, defend: L.defend }, furniture, coverH, spec: L.spec, spawnYaw: L.spawnYaw, place: L, wallMat: L.wall, floorMat: L.floor, lampColor: L.lampColor }
  }
  return { PLACES, layout }
})()
