CQB.goodboy = (() => {
// Good Boy: a four-level revenge campaign on Threshold's engine. The maps are Good Boy's own, drawn in 2 m cells
// (map.js turns each cell into 2×2 of Threshold's 1 m cells). In this mode you move each leg yourself, work every
// step of a reload by hand and have to blink.
//
// # wall  . floor  D door  P start  X exit  L ceiling lamp (rooms without one are dark)
// props: T table  C crates  W washers  M hanging meat  K couch  b dog bowl (decoration)
// suspects: e gunman (pistol)  E heavy (shotgun, soft vest)  Z Vance (rifle, plates, helmet)
// pickups: a 9mm magazine  s / r rifle magazine  h aid kit  g M4 carbine  v plate carrier

const GB_LEVELS = [
  { name: '4B', place: 'Halloway Apartments, 3:12 a.m.',
    story: 'The men who did it are still in the building. You can hear them laughing two doors down.',
    obj: 'Clear the floor. Find the red exit.',
    wall: 'plaster', floor: 'carpet', lamp: 0xffc890,
    map: [
      '############################',
      '#P.b#.........#............#',
      '#...#....T....D.....e....a.#',
      '#...D.........#............#',
      '#.L.#..e....L.#####D########',
      '#...#.........#.......D....#',
      '##D########D###...e...#..h.#',
      '#..........................#',
      '#..L....C..........L....e..#',
      '#.......e......C...........#',
      '#####D############D#########',
      '#.......#..........#.......#',
      '#..e....D....L.e...D....X..#',
      '#..a....#..........#..e....#',
      '############################',
    ] },
  { name: 'SUDS', place: 'Kessler Street Laundromat, open 24 hours',
    story: 'Vance launders his money through a laundromat on Kessler Street. It never closes and nobody ever washes anything.',
    obj: 'There is a rifle somewhere in the back. Then find the exit.',
    wall: 'bathWall', floor: 'kitchenFloor', lamp: 0xe0fff4,
    map: [
      '##############################',
      '#P......#.........W.W.W.W....#',
      '#.......D....................#',
      '#...L...#....e.....L......e..#',
      '#.......#....................#',
      '####D####.W.W.W.W...C.C......#',
      '#.......#................e...#',
      '#...g...#########D############',
      '#..s....#........#...........#',
      '#.L.....D....e...D.....L...s.#',
      '#.......#........#...........#',
      '#####D###..C..L..#...E.......#',
      '#.......#........#.......e...#',
      '#..e....#..e.....#####D#######',
      '#.......D........#.....h.....#',
      '#..L....#..a.....D..e.....X..#',
      '##############################',
    ] },
  { name: 'COLD STORAGE', place: 'Riverside Meat Co., loading dock 3',
    story: 'The man at the laundromat talked before he stopped talking. Vance keeps a meat locker by the river for things he wants gone.',
    obj: 'Someone left a plate carrier in the first locker. Then the exit.',
    wall: 'concreteWall', floor: 'concreteFloor', lamp: 0xcfe2ff, lampModel: 'hanging_industrial_lamp',
    map: [
      '################################',
      '#P.....#...M...M...M...#.......#',
      '#......D...............D...e...#',
      '#..L...#...M...M...M...#...L...#',
      '#......#.......e.......#.......#',
      '#..v...#...M...M...M...###D#####',
      '#..r...#.......L.......#.......#',
      '###D########D###########...E...#',
      '#........#.........#...........#',
      '#..e..L..D...C.C...D...e...r...#',
      '#........#.........#...........#',
      '#...e....#....L....####D########',
      '#........#..E......#...........#',
      '####D#####.........D....e...X..#',
      '#..h..s..#....e....#.....L.....#',
      '################################',
    ] },
  { name: 'PENTHOUSE', place: 'The Arden, 31st floor',
    story: 'Top floor of the Arden. Vance is throwing a party. He told everyone it was a business dinner.',
    obj: 'Kill Vance. The exit stays shut until he is dead.', needBoss: true,
    wall: 'plaster', floor: 'parquet', lamp: 0xffdcb0,
    map: [
      '##########################',
      '#P...#...........#.......#',
      '#....D....e......D...e...#',
      '#.L..#.....L.....#...L...#',
      '#..a.#..K....K...#...s...#',
      '###D######D#######...h...#',
      '#........#.......###D#####',
      '#..e..L..D...E...#.......#',
      '#........#.......D...e...#',
      '#####D####..s.r..#.......#',
      '#........######D##########',
      '#....e...................#',
      '#..K..........L.......K..#',
      '#.....E.......Z..........#',
      '#..L...h..............L..#',
      '#.......e.........X......#',
      '##########################',
    ] },
];

const GB_INTRO = 'You owed Vance four thousand dollars and you were two weeks late. Tonight you came home to an open door, the TV on, and Biscuit lying next to his bowl. They left a note on the fridge: PAID IN FULL. It isn\'t.';
const GB_ENDING = 'You go home and sit on the kitchen floor next to the red bowl for a long time. The TV is still on. Good boy.';

// Suspect kinds → Threshold bot options. Nobody in Vance's crew surrenders.
const GB_SUSPECTS = {
  e: { weapon: 'pistol', armor: 'none', helmet: 'none' },
  E: { weapon: 'shotgun', armor: 'soft', helmet: 'none' },
  Z: { weapon: 'rifle', armor: 'plate3', helmet: 'ballistic', boss: true },
};

// You start with what was in the apartment: a Glock and two spare magazines.
const GB_KIT = { primary: 'pistol', shield: 'none', m4Mag: 30, m4Mags: 0, glockMag: 17, glockMags: 2, armor: 'none', helmet: 'none', ears: 'none', flash: 1, aid: 1 };
return { GB_LEVELS, GB_INTRO, GB_ENDING, GB_SUSPECTS, GB_KIT };
})();
