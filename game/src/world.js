// SHAKE THE GLOBE — village data for the twin snow globes.
// Six globes sit on the shelf, four scenes inside each one. Every scene
// is a little winter village drawn from the same kit of parts: cottages,
// pines, lamps, stalls, sleds and villagers. The last scene of each
// globe is its Blizzard boss, where the snow settles twice as fast and
// two things can land wrong in a single shake.

const GLOBE_SHELF = [
  { name: 'Pine Hollow', sky: ['#16294d', '#3d5a8a'], roof: '#b8452e', glow: '#ffd98a', ground: '#eef3fb' },
  { name: 'Lantern Row', sky: ['#241a4a', '#5a3d8a'], roof: '#2e7d6b', glow: '#ffe9a8', ground: '#f2eefb' },
  { name: 'Frostmarket', sky: ['#0f3040', '#2e6b7d'], roof: '#c98a2d', glow: '#fff3c4', ground: '#eaf6f4' },
  { name: 'Bell Tower Hill', sky: ['#3a1f3d', '#7d3d5a'], roof: '#4a5ab8', glow: '#ffd9ec', ground: '#f7eef5' },
  { name: 'Sledding Green', sky: ['#14351f', '#2e6b45'], roof: '#a83d5a', glow: '#eaffd9', ground: '#eef7ee' },
  { name: 'The Blizzard Globe', sky: ['#0a1428', '#27406b'], roof: '#d9d9e8', glow: '#cfe8ff', ground: '#ffffff' },
];

const SCENE_TITLES = [
  'First Snow', 'The Baker Wakes', 'Chimney Smoke', 'Boss: Whiteout Hollow',
  'Paper Lanterns', 'The Night Market', 'Carol Singers', 'Boss: Lantern Storm',
  'Market Morning', 'The Toy Stall', 'Mulled Everything', 'Boss: Frost Fair Frenzy',
  'Bells at Dusk', 'The Clockmaker', 'Rooftop Cats', 'Boss: The Long Peal',
  'Sled Hill', 'The Frozen Pond', 'Snowman Contest', 'Boss: Avalanche Hour',
  'Into the Blizzard', 'The Last Lamp', 'Footprints Everywhere', 'Final Boss: The Great Shake',
];

// Villagers who might have nudged something while the snow was falling.
// Each leaves boot prints in their own colour — that is the clue when
// the game asks you to name who did it.
const VILLAGERS = [
  { name: 'Marta the baker', coat: '#c0392b', boot: '#e74c3c', hat: '#f5d76e' },
  { name: 'Old Fenwick', coat: '#2471a3', boot: '#2e86c1', hat: '#aeb6bf' },
  { name: 'Pippa the postie', coat: '#229954', boot: '#27ae60', hat: '#f39c12' },
  { name: 'The clockmaker', coat: '#7d3c98', boot: '#9b59b6', hat: '#2c3e50' },
  { name: 'Sled-racer Jo', coat: '#d35400', boot: '#e67e22', hat: '#ecf0f1' },
  { name: 'Auntie Nocturne', coat: '#154360', boot: '#f1c40f', hat: '#884ea0' },
];

const ACHIEVEMENTS = [
  { id: 'first-shake', label: 'First Shake', hint: 'Shake a globe for the first time' },
  { id: 'sharp-eyes', label: 'Sharp Eyes', hint: 'Spot a change with snow still falling' },
  { id: 'decoy-proof', label: 'Decoy-Proof', hint: 'Call "nothing moved" correctly 3 times' },
  { id: 'streak-5', label: 'On a Roll', hint: 'Five correct calls in a row' },
  { id: 'streak-10', label: 'Snow Whisperer', hint: 'Ten correct calls in a row' },
  { id: 'culprit', label: 'Name Who Did It', hint: 'Accuse the right villager from their footprints' },
  { id: 'blizzard', label: 'Blizzard Tamer', hint: 'Clear any Blizzard boss scene' },
  { id: 'double', label: 'Double Landing', hint: 'Find both changes from one boss shake' },
  { id: 'ghost', label: 'Echo Reader', hint: 'Use the ghost echo and still spot the change' },
  { id: 'no-hint', label: 'Unaided', hint: 'Clear a scene without the magnifier' },
  { id: 'shelf-1', label: 'One Globe Done', hint: 'Finish all four scenes of a globe' },
  { id: 'shelf-all', label: 'The Whole Shelf', hint: 'Finish all 24 scenes' },
  { id: 'endless-10', label: 'Endless Winter', hint: 'Survive 10 shakes in Endless mode' },
  { id: 'daily', label: 'Today\u2019s Globe', hint: 'Finish the daily globe' },
  { id: 'speedy', label: 'Before It Settles', hint: 'Spot a change in under two seconds' },
  { id: 'perfect', label: 'Not a Flake Wrong', hint: 'Clear a scene with no wrong clicks' },
  { id: 'tilt', label: 'Glued Down', hint: 'Tilt the globe and catch what refused to slide' },
];

// How far each kind of furniture slides downhill when you TILT the
// globe mid-hunt. Sleds and barrels roll; cottages barely budge. The
// one thing the culprit touched does not slide at all — they glued it
// down where they left it, so it cannot roll back and give them away.
// That is the tell: tilt, and everything moves except the guilty thing.
const SLIDE_WEIGHT = {
  sled: 0.17, barrel: 0.15, cat: 0.13, snowman: 0.1, stall: 0.08,
  wreath: 0.08, pine: 0.06, signpost: 0.05, lamp: 0.04, cottage: 0.03,
};

// Deterministic little random source so a scene always builds the same
// village for the same seed (the daily globe depends on this).
function seededRandom(seedText) {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return function next() {
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h ^= h >>> 13;
    h = Math.imul(h, 3266489917);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

// The 24 scenes: globe index, position on the shelf, how crowded the
// village is, and how many shakes it takes to clear. The accuse-the-
// culprit verb is in play from the very first shake of scene one:
// shake, spot what landed wrong, then name who did it from the boot
// prints they left in the snow.
const SCENES = SCENE_TITLES.map((title, i) => {
  const globe = Math.floor(i / 4);
  const slot = i % 4;
  const boss = slot === 3;
  return {
    index: i,
    title,
    globe,
    boss,
    objects: 26 + globe * 3 + slot * 4 + (boss ? 6 : 0),
    shakesToClear: boss ? 6 : 5,
    accuse: true,
    settleMs: boss ? 5200 - globe * 250 : 9000 - globe * 500 - slot * 400,
    decoyChance: boss ? 0.3 : 0.18 + globe * 0.02,
  };
});

// Ten kinds of village furniture, each drawn from plain canvas shapes.
const PART_KINDS = ['cottage', 'pine', 'lamp', 'snowman', 'stall', 'sled', 'wreath', 'barrel', 'signpost', 'cat'];
const PART_COLOURS = ['#e74c3c', '#f39c12', '#27ae60', '#2980b9', '#8e44ad', '#e91e63', '#16a085', '#d35400'];

// Lay out one village inside a unit circle: x/y in [-1, 1], y down.
// Rows get denser toward the front so the village reads with depth.
function buildVillage(sceneIndex, seedText) {
  const scene = SCENES[sceneIndex];
  const rnd = seededRandom(seedText + ':' + sceneIndex);
  const parts = [];
  const rows = [
    { y: -0.52, spread: 0.62, scale: 0.62 },
    { y: -0.24, spread: 0.8, scale: 0.8 },
    { y: 0.06, spread: 0.88, scale: 1.0 },
    { y: 0.38, spread: 0.84, scale: 1.18 },
    { y: 0.66, spread: 0.66, scale: 1.34 },
  ];
  let id = 0;
  let attempts = 0;
  while (parts.length < scene.objects) {
    attempts++;
    // Crowded boss villages relax the spacing rather than loop forever.
    const gap = attempts > 900 ? 0.09 : attempts > 450 ? 0.12 : 0.17;
    const row = rows[Math.floor(rnd() * rows.length)];
    const x = (rnd() * 2 - 1) * row.spread;
    const y = row.y + (rnd() - 0.5) * 0.14;
    if (x * x + y * y > 0.86) continue;
    if (parts.some(p => Math.abs(p.x - x) < gap && Math.abs(p.y - y) < gap * 0.88)) continue;
    const kind = PART_KINDS[Math.floor(rnd() * PART_KINDS.length)];
    parts.push({
      id: id++,
      kind,
      x, y,
      scale: row.scale * (0.85 + rnd() * 0.35),
      colour: PART_COLOURS[Math.floor(rnd() * PART_COLOURS.length)],
      tilt: 0,
      lit: rnd() > 0.35,
      gone: false,
    });
  }
  parts.sort((a, b) => a.y - b.y);
  parts.forEach((p, i) => { p.id = i; });
  return parts;
}
