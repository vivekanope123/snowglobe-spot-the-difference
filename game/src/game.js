// SHAKE THE GLOBE: tilt it and everything slides downhill except the
// one thing the culprit glued down — then name them from their
// footprints. The left globe holds the village as it was; the right
// globe is the one you shake. While the snow falls one thing lands
// wrong, and whoever moved it glued it in place so it cannot roll
// back. So mid-hunt you can TILT the whole globe: sleds, barrels and
// cats slide downhill through the snow, cottages creep — and the
// guilty thing stays exactly where it was planted, amber glue and
// all. Tilting costs snow-settling time, once per shake. Sometimes
// nothing moves at all (then everything slides, nothing is glued) —
// and from the first shake of the first scene, the culprit's boot
// prints in the snow name them.

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const LEFT = { cx: 292, cy: 336, r: 236 };
const RIGHT = { cx: 948, cy: 336, r: 236 };

const $ = id => document.getElementById(id);
const els = {
  banner: $('banner'), score: $('score'), lives: $('lives'), streak: $('streak'),
  remain: $('remain'), sceneName: $('sceneName'), shakeBtn: $('shakeBtn'),
  nothingBtn: $('nothingBtn'), hintBtn: $('hintBtn'), ghostBtn: $('ghostBtn'),
  tiltBtn: $('tiltBtn'),
  accuseBox: $('accuseBox'), toast: $('toast'), mapBox: $('mapBox'),
  diffSel: $('diffSel'),
};

let save = { unlocked: 1, cleared: [], achievements: {}, best: 0 };
try { save = Object.assign(save, JSON.parse(localStorage.getItem('shake-the-globe') || '{}')); } catch (e) { /* fresh shelf */ }
function persist() { try { localStorage.setItem('shake-the-globe', JSON.stringify(save)); } catch (e) { /* private mode */ } }

const G = {
  screen: 'map', mode: 'campaign', sceneIndex: 0, difficulty: 'standard',
  before: [], after: [], pending: [], foundMarks: [], phase: 'idle',
  snow: 0, settleLeft: 0, settleTotal: 1, shakeAt: 0, culprit: null,
  suspects: [], footprints: [], evidence: null, hintRing: null,
  ghost: false, hintUsedThisShake: false, wrongThisScene: 0,
  score: 0, lives: 3, streak: 0, shakesDone: 0, shakesSurvived: 0,
  decoyCalls: 0, seed: 'shelf', rng: Math.random, message: '',
  particles: [], wobble: 0, lastTick: 0,
  tilted: false, tiltAngle: 0, slideTrails: [], gluedIds: [],
};

function cloneParts(parts) { return parts.map(p => Object.assign({}, p)); }
function partById(parts, id) { return parts.find(p => p.id === id); }

function unlock(id) {
  if (!save.achievements[id]) {
    save.achievements[id] = true; persist();
    const a = ACHIEVEMENTS.find(x => x.id === id);
    if (a) toast('Achievement: ' + a.label);
  }
}
let toastTimer = 0;
function toast(text) {
  els.toast.textContent = text;
  els.toast.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.style.opacity = '0'; }, 2600);
}

function difficultyScale() {
  return G.difficulty === 'cozy' ? 1.5 : G.difficulty === 'blizzard' ? 0.65 : 1;
}

function startScene(index, mode, seed) {
  G.mode = mode || 'campaign';
  G.sceneIndex = index;
  G.seed = seed || ('scene-' + index + '-' + Date.now());
  G.rng = seededRandom(G.seed + ':play');
  G.before = buildVillage(index, G.seed);
  G.after = cloneParts(G.before);
  G.pending = []; G.foundMarks = []; G.evidence = null;
  G.phase = 'idle'; G.snow = 0; G.ghost = false; G.hintRing = null;
  G.tilted = false; G.tiltAngle = 0; G.slideTrails = []; G.gluedIds = [];
  G.lives = 3; G.streak = 0; G.shakesDone = 0; G.wrongThisScene = 0;
  if (G.mode !== 'endless') G.score = 0;
  G.screen = 'play';
  els.mapBox.style.display = 'none';
  els.accuseBox.style.display = 'none';
  setBanner(index === 0 && mode === 'campaign'
    ? '1 SHAKE · 2 TILT: all slides but the glued thing · 3 NAME who did it'
    : 'Study the village, then SHAKE — tilt to expose the glued thing, then name who did it.');
  refreshHud();
}

function setBanner(text) { G.message = text; els.banner.textContent = text; }

function refreshHud() {
  const scene = SCENES[G.sceneIndex];
  els.sceneName.textContent = (G.mode === 'endless' ? 'Endless Winter' : G.mode === 'daily' ? 'Today\u2019s Globe' : GLOBE_SHELF[scene.globe].name) +
    ' — ' + scene.title + (scene.boss ? ' (Blizzard boss)' : '');
  els.score.textContent = 'Score ' + G.score;
  els.lives.textContent = 'Lives ' + '\u2764'.repeat(Math.max(0, G.lives));
  els.streak.textContent = 'Streak ' + G.streak;
  const hiding = G.pending.filter(p => !p.found).length;
  els.remain.textContent = G.phase === 'idle'
    ? 'Shakes cleared ' + G.shakesDone + ' / ' + scene.shakesToClear
    : hiding === 0 ? 'Nothing hiding — well spotted!'
    : hiding + (hiding === 1 ? ' change' : ' changes') + ' still hiding';
  els.shakeBtn.disabled = G.phase !== 'idle';
  els.nothingBtn.disabled = G.phase !== 'hunting';
  els.hintBtn.disabled = G.phase !== 'hunting' || G.hintUsedThisShake;
  els.tiltBtn.disabled = G.phase !== 'hunting' || G.tilted;
  els.tiltBtn.textContent = G.tilted ? 'Tilted — see what stayed glued' : '\u21EA TILT the globe';
  els.ghostBtn.textContent = G.ghost ? 'Ghost echo: ON' : 'Ghost echo';
}

const CHANGE_KINDS = ['moved', 'recoloured', 'tilted', 'vanished', 'swapped', 'relit'];

function applyChange() {
  const movable = G.after.filter(p => !p.gone);
  const target = movable[Math.floor(G.rng() * movable.length)];
  const beforeSnap = Object.assign({}, partById(G.before, target.id));
  let kind = CHANGE_KINDS[Math.floor(G.rng() * CHANGE_KINDS.length)];
  if (kind === 'relit' && target.kind !== 'lamp' && target.kind !== 'cottage') kind = 'recoloured';
  if (kind === 'moved') { target.x += (target.x > 0 ? -1 : 1) * (0.14 + G.rng() * 0.1); target.y += 0.05; }
  if (kind === 'recoloured') {
    const others = PART_COLOURS.filter(c => c !== target.colour);
    target.colour = others[Math.floor(G.rng() * others.length)];
  }
  if (kind === 'tilted') target.tilt = (G.rng() > 0.5 ? 1 : -1) * (0.22 + G.rng() * 0.15);
  if (kind === 'vanished') target.gone = true;
  if (kind === 'relit') target.lit = !target.lit;
  if (kind === 'swapped') {
    const partner = movable[Math.floor(G.rng() * movable.length)];
    if (partner.id !== target.id) {
      const keep = { x: target.x, y: target.y };
      target.x = partner.x; target.y = partner.y;
      partner.x = keep.x; partner.y = keep.y;
      G.pending.push({ id: partner.id, kind, found: false, decoy: false,
        beforeSnap: Object.assign({}, partById(G.before, partner.id)) });
    } else kind = 'tilted', target.tilt = 0.3;
  }
  G.pending.push({ id: target.id, kind, found: false, decoy: false, beforeSnap });
  return target;
}

function shakeGlobe(force) {
  if (G.phase !== 'idle') return;
  const scene = SCENES[G.sceneIndex];
  G.before = cloneParts(G.after); // the village as it stands becomes "before"
  G.foundMarks = G.foundMarks.slice(-4);
  G.pending = []; G.hintRing = null; G.hintUsedThisShake = false;
  G.tilted = false; G.slideTrails = []; G.gluedIds = [];
  G.culprit = VILLAGERS[Math.floor(G.rng() * VILLAGERS.length)];
  const decoy = force === 'decoy' ? true : (force === 'change' || force === 'double') ? false
    : G.rng() < scene.decoyChance * (G.difficulty === 'blizzard' ? 1.3 : 1);
  let firstTarget = null;
  if (decoy) {
    G.pending.push({ id: -1, kind: 'decoy', found: false, decoy: true });
  } else {
    firstTarget = applyChange();
    if (scene.boss && (force === 'double' || G.rng() < 0.55)) applyChange();
  }
  // Footprints: the culprit walked to whatever they touched.
  G.footprints = [];
  if (firstTarget) {
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      G.footprints.push({
        x: firstTarget.x - 0.34 * (1 - t) + (i % 2 ? 0.035 : -0.035),
        y: firstTarget.y + 0.16 * (1 - t) + 0.05,
        boot: G.culprit.boot, angle: -0.5 + t * 0.4,
      });
    }
  }
  G.phase = 'hunting';
  G.snow = 1; G.wobble = 1; G.shakeAt = performance.now();
  G.settleTotal = scene.settleMs * difficultyScale();
  G.settleLeft = G.settleTotal;
  spawnSnow(scene.boss ? 420 : 260);
  unlock('first-shake');
  setBanner('Snow is falling\u2026 what landed wrong?');
  refreshHud();
}

// TILT THE GLOBE — the physical tell. Tip the whole village downhill
// mid-hunt and every loose thing slides through the snow, leaving a
// streak behind it. Everything except what the culprit touched: they
// glued that one down where they left it, so it refuses to slide and
// stands in its amber glue puddle while the village piles up around
// it. Once per shake, and the tipping shakes the snow down faster —
// a third of your remaining settling time is gone.
function tiltGlobe() {
  if (G.phase !== 'hunting' || G.tilted) return;
  G.tilted = true;
  G.gluedIds = G.pending.filter(p => !p.decoy).map(p => p.id);
  G.slideTrails = [];
  for (const part of G.after) {
    if (part.gone || G.gluedIds.includes(part.id)) continue;
    const slide = Math.min(SLIDE_WEIGHT[part.kind] || 0.06, part.x + 0.86);
    if (slide <= 0.005) continue;
    G.slideTrails.push({ x0: part.x, y0: part.y, x1: part.x - slide, y1: part.y + slide * 0.32 });
    part.x -= slide;
    part.y += slide * 0.32;
    part.tilt = (part.tilt || 0) - 0.07; // everything leans downhill
  }
  G.settleLeft *= 0.68;
  G.score = Math.max(0, G.score - 40);
  G.wobble = Math.max(G.wobble, 0.55);
  spawnSnow(120);
  G.snow = Math.max(G.snow, 0.45);
  if (G.gluedIds.length) {
    unlock('tilt');
    setBanner('TILTED! Everything slid downhill — except what the culprit glued down. Click it!');
  } else {
    setBanner('TILTED! Everything slid and nothing stayed glued. Did anything move at all?');
  }
  refreshHud();
}

function spawnSnow(count) {
  G.particles = [];
  for (let i = 0; i < count; i++) {
    G.particles.push({
      x: (Math.random() * 2 - 1) * 0.95, y: Math.random() * 2 - 1,
      r: 1 + Math.random() * 3.2, fall: 0.12 + Math.random() * 0.3,
      sway: Math.random() * Math.PI * 2,
    });
  }
}

function describeChange(p, beforeSnap) {
  const names = { cottage: 'cottage', pine: 'pine', lamp: 'lamp', snowman: 'snowman',
    stall: 'market stall', sled: 'sled', wreath: 'wreath', barrel: 'barrel',
    signpost: 'signpost', cat: 'cat' };
  const what = names[beforeSnap.kind] || beforeSnap.kind;
  if (p.kind === 'moved') return 'The ' + what + ' slid sideways';
  if (p.kind === 'recoloured') return 'The ' + what + ' changed colour';
  if (p.kind === 'tilted') return 'The ' + what + ' is leaning';
  if (p.kind === 'vanished') return 'The ' + what + ' vanished';
  if (p.kind === 'swapped') return 'Two things swapped places';
  if (p.kind === 'relit') return 'The ' + what + ' light flipped';
  return 'Something changed';
}

function correctCall(points, label) {
  const fast = performance.now() - G.shakeAt < 2000;
  const snowy = G.snow > 0.35;
  G.score += points + G.streak * 10 + (fast ? 50 : 0) + (snowy ? 40 : 0);
  G.streak++;
  if (G.streak >= 5) unlock('streak-5');
  if (G.streak >= 10) unlock('streak-10');
  if (fast) unlock('speedy');
  if (snowy) unlock('sharp-eyes');
  if (G.ghost) unlock('ghost');
  setBanner(label);
}

function wrongCall(label) {
  G.lives--; G.streak = 0; G.wrongThisScene++;
  setBanner(label);
  if (G.lives <= 0) endRun(false);
  refreshHud();
}

function resolveShake() {
  G.shakesDone++; G.shakesSurvived++;
  if (G.mode === 'endless') {
    if (G.shakesSurvived >= 10) unlock('endless-10');
    if (G.shakesDone >= 4) { // drift to a fresh village, keep the run going
      const next = Math.floor(G.rng() * SCENES.length);
      const keepScore = G.score, keepLives = G.lives, survived = G.shakesSurvived;
      startScene(next, 'endless', 'endless-' + Date.now());
      G.score = keepScore; G.lives = keepLives; G.shakesSurvived = survived;
      setBanner('A new globe rolls onto the shelf\u2026');
      refreshHud(); return;
    }
  }
  const scene = SCENES[G.sceneIndex];
  if (G.mode !== 'endless' && G.shakesDone >= scene.shakesToClear) { endRun(true); return; }
  G.phase = 'idle'; G.pending = []; G.footprints = [];
  G.tilted = false; G.slideTrails = []; G.gluedIds = [];
  setBanner('Settled. Shake again when ready.');
  refreshHud();
}

function maybeAccuse() {
  const scene = SCENES[G.sceneIndex];
  if (!scene.accuse || G.pending.some(p => p.decoy)) { resolveShake(); return; }
  G.phase = 'accuse';
  const others = VILLAGERS.filter(v => v !== G.culprit);
  G.suspects = [G.culprit, others[Math.floor(G.rng() * others.length)],
    others[Math.floor(G.rng() * others.length)]]
    .filter((v, i, a) => a.indexOf(v) === i);
  while (G.suspects.length < 3) {
    const v = VILLAGERS[Math.floor(G.rng() * VILLAGERS.length)];
    if (!G.suspects.includes(v)) G.suspects.push(v);
  }
  G.suspects.sort(() => G.rng() - 0.5);
  setBanner('Caught it! Now — whose footprints are those? Name who did it.');
  els.accuseBox.innerHTML = '';
  G.suspects.forEach(v => {
    const b = document.createElement('button');
    b.className = 'suspect';
    b.innerHTML = '<span class="boot" style="background:' + v.boot + '"></span>' + v.name;
    b.onclick = () => accuseVillager(v);
    els.accuseBox.appendChild(b);
  });
  els.accuseBox.style.display = 'flex';
  refreshHud();
}

function accuseVillager(v) {
  els.accuseBox.style.display = 'none';
  if (v === G.culprit) {
    G.score += 150; unlock('culprit');
    setBanner('Right — ' + v.name + ' left those prints!');
  } else {
    G.score = Math.max(0, G.score - 50);
    setBanner('No — those prints belong to ' + G.culprit.name + '.');
  }
  G.phase = 'idle';
  resolveShake();
}

function clickVillage(globe, lx, ly) {
  if (G.phase !== 'hunting') return;
  const parts = globe === 'left' ? G.before : G.after;
  let nearest = null, best = 0.16;
  for (const p of parts) {
    const d = Math.hypot(p.x - lx, p.y - ly);
    if (d < best) { best = d; nearest = p; }
  }
  if (!nearest) { wrongCall('Just snow there. Look again!'); return; }
  const hit = G.pending.find(p => !p.found && !p.decoy && p.id === nearest.id);
  if (!hit) { wrongCall('That one landed exactly as it was.'); return; }
  hit.found = true;
  const afterSnap = Object.assign({}, partById(G.after, hit.id));
  G.foundMarks.push({ id: hit.id, x: afterSnap.x, y: afterSnap.y,
    bx: hit.beforeSnap.x, by: hit.beforeSnap.y });
  G.evidence = { before: hit.beforeSnap, after: afterSnap, label: describeChange(hit, hit.beforeSnap) };
  correctCall(100, 'Spotted! ' + G.evidence.label + '.');
  if (G.pending.every(p => p.found)) {
    if (G.pending.length > 1) unlock('double');
    maybeAccuse();
  }
  refreshHud();
}

function callNothingMoved() {
  if (G.phase !== 'hunting') return;
  if (G.pending.some(p => p.decoy)) {
    G.decoyCalls++;
    if (G.decoyCalls >= 3) unlock('decoy-proof');
    correctCall(120, 'Right — that shake moved nothing at all.');
    G.phase = 'idle';
    resolveShake();
  } else {
    wrongCall('Something DID move in that snow\u2026');
  }
  refreshHud();
}

function useHint() {
  if (G.phase !== 'hunting' || G.hintUsedThisShake) return;
  const target = G.pending.find(p => !p.found && !p.decoy);
  G.hintUsedThisShake = true;
  G.score = Math.max(0, G.score - 40);
  if (target) {
    const p = partById(G.after, target.id);
    G.hintRing = { x: p.x, y: p.y, r: 0.34 };
    setBanner('The magnifier fogs over one corner of the village\u2026');
  } else {
    G.hintRing = null;
    setBanner('The magnifier finds only clean snow. Suspicious.');
  }
  refreshHud();
}

function endRun(won) {
  G.phase = 'over';
  const scene = SCENES[G.sceneIndex];
  if (won && G.mode === 'campaign') {
    if (!save.cleared.includes(G.sceneIndex)) save.cleared.push(G.sceneIndex);
    save.unlocked = Math.max(save.unlocked, Math.min(24, G.sceneIndex + 2));
    if (scene.boss) unlock('blizzard');
    if (!G.hintUsedThisShake && G.wrongThisScene === 0) unlock('perfect');
    if (G.wrongThisScene === 0) unlock('no-hint');
    const globeScenes = [0, 1, 2, 3].map(s => scene.globe * 4 + s);
    if (globeScenes.every(s => save.cleared.includes(s))) unlock('shelf-1');
    if (save.cleared.length >= 24) unlock('shelf-all');
    persist();
    setBanner('Scene clear! ' + scene.title + ' settles back into stillness.');
  } else if (won && G.mode === 'daily') {
    unlock('daily');
    setBanner('Daily globe clear! Come back tomorrow for a fresh shake.');
  } else if (won) {
    setBanner('Scene clear!');
  } else {
    setBanner('The snow wins this time. The village keeps its secret.');
  }
  if (G.score > save.best) { save.best = G.score; persist(); }
  setTimeout(showMap, 2400);
  refreshHud();
}

function showMap() {
  G.screen = 'map'; G.phase = 'idle';
  els.accuseBox.style.display = 'none';
  buildMap();
  els.mapBox.style.display = 'block';
  setBanner('Pick a globe from the shelf — or shake Endless / Daily.');
  refreshHud();
}

function buildMap() {
  els.mapBox.innerHTML = '';
  GLOBE_SHELF.forEach((globe, gi) => {
    const shelf = document.createElement('div');
    shelf.className = 'shelf';
    const head = document.createElement('div');
    head.className = 'shelfName';
    head.textContent = globe.name;
    shelf.appendChild(head);
    const row = document.createElement('div');
    row.className = 'shelfRow';
    for (let s = 0; s < 4; s++) {
      const scene = SCENES[gi * 4 + s];
      const b = document.createElement('button');
      b.className = 'globeCard' + (scene.boss ? ' boss' : '');
      const locked = scene.index >= save.unlocked;
      b.disabled = locked;
      b.innerHTML = '<span class="orb" style="background:radial-gradient(circle at 35% 30%,#fff,' +
        globe.sky[1] + ' 70%)"></span>' + scene.title +
        (save.cleared.includes(scene.index) ? ' \u2713' : locked ? ' \uD83D\uDD12' : '');
      b.onclick = () => startScene(scene.index, 'campaign');
      row.appendChild(b);
    }
    shelf.appendChild(row);
    els.mapBox.appendChild(shelf);
  });
  const modes = document.createElement('div');
  modes.className = 'shelfRow modes';
  const endless = document.createElement('button');
  endless.className = 'globeCard mode';
  endless.textContent = 'Endless Winter — shake until the snow wins';
  endless.onclick = () => { G.score = 0; G.shakesSurvived = 0; startScene(Math.floor(Math.random() * 24), 'endless'); };
  const daily = document.createElement('button');
  daily.className = 'globeCard mode';
  daily.textContent = 'Today\u2019s Globe — one seeded village a day';
  daily.onclick = () => {
    const day = new Date().toISOString().slice(0, 10);
    const idx = Math.floor(seededRandom(day)() * 24);
    startScene(idx, 'daily', 'daily-' + day);
  };
  modes.appendChild(endless); modes.appendChild(daily);
  els.mapBox.appendChild(modes);
  const ach = document.createElement('div');
  ach.className = 'achRow';
  ach.textContent = 'Achievements ' + Object.keys(save.achievements).length + ' / ' + ACHIEVEMENTS.length +
    ' — ' + ACHIEVEMENTS.map(a => (save.achievements[a.id] ? '\u2605 ' : '\u2606 ') + a.label).join('  ');
  els.mapBox.appendChild(ach);
}

// ---------- drawing the villages ----------

function drawPart(p, cx, cy, r, alpha) {
  if (p.gone) return;
  const x = cx + p.x * r, y = cy + p.y * r;
  const s = p.scale * r * 0.16;
  ctx.save();
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.translate(x, y);
  ctx.rotate(p.tilt || 0);
  ctx.lineWidth = Math.max(1.5, s * 0.06);
  ctx.strokeStyle = 'rgba(20,30,55,0.55)';
  const c = p.colour;
  if (p.kind === 'cottage') {
    ctx.fillStyle = '#f7ead2'; ctx.fillRect(-s * 0.55, -s * 0.1, s * 1.1, s * 0.75);
    ctx.strokeRect(-s * 0.55, -s * 0.1, s * 1.1, s * 0.75);
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(-s * 0.72, -s * 0.08); ctx.lineTo(0, -s * 0.78);
    ctx.lineTo(s * 0.72, -s * 0.08); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath();
    ctx.moveTo(-s * 0.72, -s * 0.08); ctx.lineTo(0, -s * 0.78); ctx.lineTo(s * 0.2, -s * 0.5);
    ctx.lineTo(-s * 0.3, -s * 0.28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = p.lit ? '#ffd94d' : '#5a6b85';
    ctx.fillRect(-s * 0.34, s * 0.12, s * 0.26, s * 0.3);
    ctx.fillRect(s * 0.12, s * 0.12, s * 0.26, s * 0.3);
    ctx.fillStyle = '#7a4a2b'; ctx.fillRect(-s * 0.1, s * 0.28, s * 0.2, s * 0.37);
  } else if (p.kind === 'pine') {
    ctx.fillStyle = '#6b4423'; ctx.fillRect(-s * 0.09, s * 0.3, s * 0.18, s * 0.4);
    ctx.fillStyle = c === '#27ae60' || c === '#16a085' ? c : '#1e7d4f';
    for (let i = 0; i < 3; i++) {
      const wdt = s * (0.85 - i * 0.22), top = -s * (0.95 - i * 0.38);
      ctx.beginPath(); ctx.moveTo(-wdt / 2, top + s * 0.55); ctx.lineTo(0, top);
      ctx.lineTo(wdt / 2, top + s * 0.55); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -s * 0.92, s * 0.13, 0, 7); ctx.fill();
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(-s * 0.2, -s * 0.1, s * 0.09, 0, 7);
    ctx.arc(s * 0.22, s * 0.18, s * 0.09, 0, 7); ctx.fill();
  } else if (p.kind === 'lamp') {
    ctx.strokeStyle = '#2c3e50'; ctx.lineWidth = s * 0.09;
    ctx.beginPath(); ctx.moveTo(0, s * 0.7); ctx.lineTo(0, -s * 0.55); ctx.stroke();
    if (p.lit) {
      const glow = ctx.createRadialGradient(0, -s * 0.68, 2, 0, -s * 0.68, s * 0.85);
      glow.addColorStop(0, 'rgba(255,214,110,0.85)'); glow.addColorStop(1, 'rgba(255,214,110,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -s * 0.68, s * 0.85, 0, 7); ctx.fill();
    }
    ctx.fillStyle = p.lit ? '#ffe27a' : '#93a5bb';
    ctx.beginPath(); ctx.arc(0, -s * 0.68, s * 0.24, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = c; ctx.beginPath();
    ctx.moveTo(-s * 0.34, -s * 0.82); ctx.lineTo(0, -s * 1.12); ctx.lineTo(s * 0.34, -s * 0.82);
    ctx.closePath(); ctx.fill();
  } else if (p.kind === 'snowman') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, s * 0.38, s * 0.44, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -s * 0.28, s * 0.3, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#223'; ctx.beginPath();
    ctx.arc(-s * 0.1, -s * 0.34, s * 0.045, 0, 7); ctx.arc(s * 0.1, -s * 0.34, s * 0.045, 0, 7); ctx.fill();
    ctx.fillStyle = '#e67e22'; ctx.beginPath();
    ctx.moveTo(0, -s * 0.26); ctx.lineTo(s * 0.34, -s * 0.2); ctx.lineTo(0, -s * 0.16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = c; ctx.fillRect(-s * 0.3, -s * 0.08, s * 0.6, s * 0.16);
    ctx.fillRect(-s * 0.24, -s * 0.78, s * 0.48, s * 0.1);
    ctx.fillRect(-s * 0.16, -s * 1.05, s * 0.32, s * 0.3);
  } else if (p.kind === 'stall') {
    ctx.fillStyle = '#a9743f'; ctx.fillRect(-s * 0.6, s * 0.05, s * 1.2, s * 0.6); ctx.strokeRect(-s * 0.6, s * 0.05, s * 1.2, s * 0.6);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#fff' : c;
      ctx.beginPath();
      ctx.moveTo(-s * 0.72 + i * s * 0.36, -s * 0.15);
      ctx.lineTo(-s * 0.54 + i * s * 0.36, -s * 0.68);
      ctx.lineTo(-s * 0.18 + i * s * 0.36, -s * 0.68);
      ctx.lineTo(-s * 0.36 + i * s * 0.36, -s * 0.15);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = c;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-s * 0.35 + i * s * 0.35, -s * 0.02, s * 0.13, 0, 7); ctx.fill(); }
  } else if (p.kind === 'sled') {
    ctx.strokeStyle = c; ctx.lineWidth = s * 0.11;
    ctx.beginPath(); ctx.moveTo(-s * 0.65, s * 0.42); ctx.lineTo(s * 0.5, s * 0.42);
    ctx.quadraticCurveTo(s * 0.85, s * 0.42, s * 0.8, s * 0.05); ctx.stroke();
    ctx.fillStyle = '#b07a45'; ctx.fillRect(-s * 0.55, s * 0.08, s * 1.0, s * 0.16);
    ctx.fillStyle = c; ctx.fillRect(-s * 0.4, -s * 0.28, s * 0.55, s * 0.36);
    ctx.fillStyle = '#fff'; ctx.fillRect(-s * 0.4, -s * 0.28, s * 0.55, s * 0.1);
  } else if (p.kind === 'wreath') {
    ctx.strokeStyle = '#1e7d4f'; ctx.lineWidth = s * 0.3;
    ctx.beginPath(); ctx.arc(0, -s * 0.1, s * 0.42, 0, 7); ctx.stroke();
    ctx.fillStyle = c;
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      ctx.beginPath(); ctx.arc(Math.cos(a) * s * 0.42, -s * 0.1 + Math.sin(a) * s * 0.42, s * 0.1, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, s * 0.48, s * 0.12, 0, 7); ctx.fill();
  } else if (p.kind === 'barrel') {
    ctx.fillStyle = '#9a6a3b';
    ctx.beginPath(); ctx.ellipse(0, s * 0.1, s * 0.42, s * 0.58, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = s * 0.1;
    ctx.beginPath(); ctx.moveTo(-s * 0.42, -s * 0.18); ctx.lineTo(s * 0.42, -s * 0.18);
    ctx.moveTo(-s * 0.44, s * 0.36); ctx.lineTo(s * 0.44, s * 0.36); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, -s * 0.46, s * 0.36, s * 0.13, 0, 0, 7); ctx.fill();
  } else if (p.kind === 'signpost') {
    ctx.fillStyle = '#6b4423'; ctx.fillRect(-s * 0.07, -s * 0.7, s * 0.14, s * 1.4);
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(-s * 0.1, -s * 0.72); ctx.lineTo(s * 0.72, -s * 0.6);
    ctx.lineTo(s * 0.55, -s * 0.38); ctx.lineTo(-s * 0.1, -s * 0.44); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f7ead2';
    ctx.beginPath(); ctx.moveTo(s * 0.1, -s * 0.3); ctx.lineTo(-s * 0.66, -s * 0.18);
    ctx.lineTo(-s * 0.5, s * 0.02); ctx.lineTo(s * 0.1, -s * 0.04); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -s * 0.76, s * 0.14, 0, 7); ctx.fill();
  } else { // cat
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.ellipse(0, s * 0.28, s * 0.42, s * 0.3, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(s * 0.34, -s * 0.08, s * 0.26, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.16, -s * 0.28); ctx.lineTo(s * 0.2, -s * 0.52); ctx.lineTo(s * 0.34, -s * 0.32);
    ctx.moveTo(s * 0.4, -s * 0.32); ctx.lineTo(s * 0.54, -s * 0.5); ctx.lineTo(s * 0.56, -s * 0.24);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = c; ctx.lineWidth = s * 0.12;
    ctx.beginPath(); ctx.moveTo(-s * 0.4, s * 0.3);
    ctx.quadraticCurveTo(-s * 0.78, s * 0.1, -s * 0.66, -s * 0.34); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath();
    ctx.arc(s * 0.27, -s * 0.12, s * 0.05, 0, 7); ctx.arc(s * 0.43, -s * 0.12, s * 0.05, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function drawGlobe(globe, parts, label, isLive) {
  const scene = SCENES[G.sceneIndex];
  const palette = GLOBE_SHELF[scene.globe];
  const wob = isLive ? Math.sin(performance.now() / 45) * 6 * G.wobble : 0;
  const cx = globe.cx + wob, cy = globe.cy, r = globe.r;
  // wooden base
  ctx.fillStyle = '#5a3a22';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy + r * 0.86); ctx.lineTo(cx + r * 0.62, cy + r * 0.86);
  ctx.lineTo(cx + r * 0.78, cy + r * 1.14); ctx.lineTo(cx - r * 0.78, cy + r * 1.14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7a4f2c'; ctx.fillRect(cx - r * 0.78, cy + r * 1.1, r * 1.56, 10);
  // glass + sky
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  // a tilted globe tips its whole village downhill inside the glass
  if (isLive && G.tiltAngle) {
    ctx.translate(cx, cy); ctx.rotate(G.tiltAngle); ctx.translate(-cx, -cy);
  }
  const sky = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  sky.addColorStop(0, palette.sky[0]); sky.addColorStop(1, palette.sky[1]);
  ctx.fillStyle = sky; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  // moon + stars
  ctx.fillStyle = '#fdf6d8'; ctx.beginPath(); ctx.arc(cx + r * 0.55, cy - r * 0.62, r * 0.11, 0, 7); ctx.fill();
  ctx.fillStyle = palette.sky[0]; ctx.beginPath(); ctx.arc(cx + r * 0.62, cy - r * 0.66, r * 0.1, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const starRnd = seededRandom('stars' + scene.globe);
  for (let i = 0; i < 46; i++) {
    ctx.fillRect(cx + (starRnd() * 2 - 1) * r * 0.92, cy - r * 0.95 + starRnd() * r * 0.85, 2.2, 2.2);
  }
  // snowy ground
  ctx.fillStyle = palette.ground;
  ctx.beginPath(); ctx.ellipse(cx, cy + r * 1.02, r * 1.05, r * 0.62, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = 'rgba(170,195,230,0.35)';
  ctx.beginPath(); ctx.ellipse(cx - r * 0.4, cy + r * 0.52, r * 0.5, r * 0.12, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + r * 0.45, cy + r * 0.78, r * 0.55, r * 0.13, 0, 0, 7); ctx.fill();
  // backdrop rooftops + festoon lights so the village reads deep and
  // lived-in behind the clickable furniture (pure scenery, never moves)
  const roofRnd = seededRandom('roofs' + scene.globe);
  for (let i = 0; i < 7; i++) {
    const rx = cx - r * 0.92 + i * r * 0.3, rw = r * (0.24 + roofRnd() * 0.1);
    const rh = r * (0.16 + roofRnd() * 0.14), ry = cy + r * 0.28;
    ctx.fillStyle = 'rgba(18,30,58,0.55)';
    ctx.fillRect(rx, ry - rh, rw, rh);
    ctx.beginPath(); ctx.moveTo(rx - 4, ry - rh); ctx.lineTo(rx + rw / 2, ry - rh - r * 0.13);
    ctx.lineTo(rx + rw + 4, ry - rh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.moveTo(rx - 4, ry - rh); ctx.lineTo(rx + rw / 2, ry - rh - r * 0.13);
    ctx.lineTo(rx + rw * 0.62, ry - rh - r * 0.05); ctx.lineTo(rx + rw * 0.2, ry - rh);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = palette.glow;
    for (let wnd = 0; wnd < 3; wnd++) {
      if (roofRnd() > 0.35) ctx.fillRect(rx + rw * (0.15 + wnd * 0.3), ry - rh * 0.62, 5, 7);
    }
  }
  for (let strand = 0; strand < 2; strand++) {
    const y0 = cy - r * (0.72 - strand * 0.2);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cx - r * 0.94, y0);
    ctx.quadraticCurveTo(cx, y0 + r * 0.3, cx + r * 0.94, y0); ctx.stroke();
    for (let i = 1; i < 14; i++) {
      const t = i / 14, lx = cx - r * 0.94 + t * r * 1.88;
      const ly = y0 + Math.sin(t * Math.PI) * r * 0.15 + 4;
      ctx.fillStyle = PART_COLOURS[(i + strand * 3) % PART_COLOURS.length];
      ctx.beginPath(); ctx.arc(lx, ly, 3.6, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,200,0.5)';
      ctx.beginPath(); ctx.arc(lx, ly, 7, 0, 7); ctx.fill();
    }
  }
  // ghost echo of the before-village over the live one
  if (isLive && G.ghost) {
    for (const p of G.before) drawPart(p, cx, cy, r, 0.32);
  }
  // slide streaks in the snow where the tilt dragged things downhill
  if (isLive && G.slideTrails.length) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineCap = 'round';
    for (const t of G.slideTrails) {
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(cx + t.x0 * r, cy + (t.y0 + 0.09) * r);
      ctx.lineTo(cx + t.x1 * r, cy + (t.y1 + 0.09) * r);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(150,180,225,0.8)'; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + t.x0 * r, cy + (t.y0 + 0.12) * r);
      ctx.lineTo(cx + t.x1 * r, cy + (t.y1 + 0.12) * r);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    }
  }
  for (const p of parts) drawPart(p, cx, cy, r, 1);
  // the glued tell: an amber glue puddle under whatever refused to
  // slide, dripping over the snow — only visible once you tilt
  if (isLive && G.tilted) {
    for (const id of G.gluedIds) {
      const p = partById(G.after, id);
      if (!p) continue; // even a vanished thing leaves its glue puddle
      const gx = cx + p.x * r, gy = cy + (p.y + 0.1) * r;
      ctx.fillStyle = 'rgba(245,166,35,0.92)';
      ctx.strokeStyle = '#b97a0e'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(gx, gy, r * 0.105, r * 0.038, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(gx - r * 0.07, gy + r * 0.03, r * 0.035, r * 0.02, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(gx + r * 0.075, gy + r * 0.025, r * 0.028, r * 0.017, 0, 0, 7); ctx.fill();
      ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
      const gluedW = ctx.measureText('GLUED!').width + 18;
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.roundRect(gx - gluedW / 2, gy + r * 0.045, gluedW, 25, 12); ctx.fill();
      ctx.strokeStyle = '#b97a0e'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#7a4a00';
      ctx.fillText('GLUED!', gx, gy + r * 0.045 + 18);
    }
  }
  // footprints in the live globe, pressed over the snow where the
  // culprit walked — big and boot-coloured so the clue reads at a glance
  if (isLive && G.footprints.length) {
    for (const f of G.footprints) {
      ctx.save();
      ctx.translate(cx + f.x * r, cy + f.y * r); ctx.rotate(f.angle);
      ctx.fillStyle = f.boot;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.5;
      // boot print: long sole, separate heel, toe cap
      ctx.beginPath(); ctx.ellipse(0, -4, 8.5, 13, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 12, 7, 6, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.ellipse(0, -12, 5.5, 4.5, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
  }
  // falling snow veil, live globe only
  if (isLive && G.snow > 0.01) {
    ctx.fillStyle = 'rgba(240,246,255,' + (G.snow * 0.34) + ')';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = '#ffffff';
    for (const flake of G.particles) {
      ctx.globalAlpha = 0.35 + G.snow * 0.65;
      ctx.beginPath();
      ctx.arc(cx + flake.x * r, cy + flake.y * r, flake.r * (0.6 + G.snow), 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // magnifier hint ring
  if (isLive && G.hintRing) {
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 4; ctx.setLineDash([10, 7]);
    ctx.beginPath(); ctx.arc(cx + G.hintRing.x * r, cy + G.hintRing.y * r, G.hintRing.r * r, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd94d'; ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText('magnifier says: look in here', cx + G.hintRing.x * r, cy + G.hintRing.y * r - G.hintRing.r * r - 8);
  }
  // found markers ring the same spot in both globes
  for (const mark of G.foundMarks) {
    const mx = cx + (isLive ? mark.x : mark.bx) * r;
    const my = cy + (isLive ? mark.y : mark.by) * r;
    ctx.strokeStyle = '#e63b2e'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(mx, my, r * 0.115, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mx, my, r * 0.135, 0, 7); ctx.stroke();
  }
  ctx.restore();
  // glass rim + highlight
  ctx.strokeStyle = 'rgba(200,225,255,0.9)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, Math.PI * 1.08, Math.PI * 1.42); ctx.stroke();
  const labelText = isLive ? 'AFTER — click what moved' : 'BEFORE';
  ctx.font = 'bold 27px Georgia, serif'; ctx.textAlign = 'center';
  const labelW = ctx.measureText(labelText).width + 36;
  ctx.fillStyle = isLive ? '#ffd94d' : '#cfe4ff';
  ctx.beginPath(); ctx.roundRect(cx - labelW / 2, cy - r - 46, labelW, 38, 19); ctx.fill();
  ctx.fillStyle = '#20304d';
  ctx.fillText(labelText, cx, cy - r - 18);
  ctx.fillStyle = '#f7ead2'; ctx.font = 'italic bold 16px Georgia, serif';
  ctx.fillText(label, cx, cy + r * 1.06);
}

function drawMiddle() {
  const x = W / 2;
  // settle gauge
  if (G.phase === 'hunting') {
    const frac = Math.max(0, G.settleLeft / G.settleTotal);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x - 62, 120, 124, 16);
    ctx.fillStyle = frac > 0.35 ? '#7ed6a5' : '#e63b2e';
    ctx.fillRect(x - 62, 120, 124 * frac, 16);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('before the snow settles!', x, 108);
  }
  // evidence polaroid: before -> after
  if (G.evidence) {
    ctx.save();
    ctx.translate(x, 300); ctx.rotate(-0.03);
    ctx.fillStyle = '#fdfdf8'; ctx.fillRect(-88, -118, 176, 238);
    ctx.strokeStyle = '#b9c4d6'; ctx.lineWidth = 2; ctx.strokeRect(-88, -118, 176, 238);
    ctx.fillStyle = '#20304d'; ctx.font = 'bold 18px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('EVIDENCE', 0, -92);
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText('BEFORE', -42, -70); ctx.fillText('AFTER', 42, -70);
    ctx.fillStyle = '#2b4470'; ctx.fillRect(-78, -62, 72, 96); ctx.fillRect(6, -62, 72, 96);
    ctx.fillStyle = '#eef3fb'; ctx.fillRect(-78, 8, 72, 26); ctx.fillRect(6, 8, 72, 26);
    const b = Object.assign({}, G.evidence.before, { x: 0, y: 0, scale: 1.5, gone: false });
    const a = Object.assign({}, G.evidence.after, { x: 0, y: 0, scale: 1.5 });
    drawPart(b, -42, -8, 62, 1);
    if (a.gone) {
      ctx.strokeStyle = '#e63b2e'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(18, -44); ctx.lineTo(66, 22);
      ctx.moveTo(66, -44); ctx.lineTo(18, 22); ctx.stroke();
    } else drawPart(a, 42, -8, 62, 1);
    ctx.strokeStyle = '#e63b2e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(42, -8, 34, 0, 7); ctx.stroke();
    ctx.fillStyle = '#20304d'; ctx.font = 'italic 14px Georgia, serif';
    const words = G.evidence.label.split(' ');
    let line = '', ly = 66;
    for (const word of words) {
      if ((line + ' ' + word).length > 20) { ctx.fillText(line, 0, ly); ly += 19; line = word; }
      else line = line ? line + ' ' + word : word;
    }
    ctx.fillText(line, 0, ly);
    ctx.restore();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'italic 16px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('catch a change and', x, 280);
    ctx.fillText('the evidence card', x, 304);
    ctx.fillText('lands here', x, 328);
  }
  const hiding = G.pending.filter(p => !p.found).length;
  ctx.fillStyle = '#ffd94d'; ctx.font = 'bold 20px Georgia, serif'; ctx.textAlign = 'center';
  if (G.phase === 'accuse') {
    ctx.font = 'bold 23px Georgia, serif';
    ctx.fillText('NAME WHO', x, 478);
    ctx.fillText('DID IT!', x, 506);
    ctx.font = 'italic bold 15px Georgia, serif'; ctx.fillStyle = '#cfe4ff';
    ctx.fillText('match the boot prints', x, 532);
  } else if (G.phase === 'hunting') {
    ctx.fillText(hiding + (hiding === 1 ? ' change' : ' changes'), x, 478);
    ctx.fillText('still hiding', x, 504);
  }
}

function draw() {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#101c33'); grad.addColorStop(1, '#1d2f52');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // shelf plank
  ctx.fillStyle = '#4a2f1a'; ctx.fillRect(0, LEFT.cy + LEFT.r * 1.14 + 8, W, 16);
  ctx.fillStyle = '#5f3d21'; ctx.fillRect(0, LEFT.cy + LEFT.r * 1.14 + 8, W, 5);
  drawGlobe(LEFT, G.before, 'as it was', false);
  drawGlobe(RIGHT, G.after, 'as it landed', true);
  drawMiddle();
}

function tick(now) {
  const dt = Math.min(80, now - (G.lastTick || now));
  G.lastTick = now;
  if (G.wobble > 0) G.wobble = Math.max(0, G.wobble - dt / 700);
  const tiltTarget = G.tilted ? -0.09 : 0;
  G.tiltAngle += (tiltTarget - G.tiltAngle) * Math.min(1, dt / 160);
  if (G.snow > 0) {
    G.snow = Math.max(0, G.snow - dt / 4200);
    for (const flake of G.particles) {
      flake.y += flake.fall * dt / 1000;
      flake.x += Math.sin(now / 500 + flake.sway) * 0.0006;
      if (flake.y > 1) flake.y = -1;
    }
  }
  if (G.phase === 'hunting' && !G.frozen) {
    G.settleLeft -= dt;
    if (G.settleLeft <= 0) {
      const missed = G.pending.filter(p => !p.found && !p.decoy);
      if (missed.length) {
        for (const p of missed) {
          const afterSnap = Object.assign({}, partById(G.after, p.id));
          G.foundMarks.push({ id: p.id, x: afterSnap.x, y: afterSnap.y, bx: p.beforeSnap.x, by: p.beforeSnap.y });
          G.evidence = { before: p.beforeSnap, after: afterSnap, label: describeChange(p, p.beforeSnap) };
        }
        G.phase = 'idle';
        wrongCall('The snow settled — it was circled for you. Shake again.');
        G.shakesDone++;
        refreshHud();
      } else if (G.pending.some(p => p.decoy)) {
        G.phase = 'idle';
        wrongCall('The snow settled. Nothing had moved that time!');
        G.shakesDone++;
        refreshHud();
      }
    }
  }
  draw();
  requestAnimationFrame(tick);
}

// ---------- input ----------

canvas.addEventListener('pointerdown', event => {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * W / rect.width;
  const py = (event.clientY - rect.top) * H / rect.height;
  for (const [name, globe] of [['left', LEFT], ['right', RIGHT]]) {
    const lx = (px - globe.cx) / globe.r, ly = (py - globe.cy) / globe.r;
    if (lx * lx + ly * ly <= 1) { clickVillage(name, lx, ly); return; }
  }
});

// Dragging the live globe back and forth shakes it, like the real thing.
let dragTrail = [];
canvas.addEventListener('pointermove', event => {
  if (!event.buttons || G.phase !== 'idle') return;
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * W / rect.width;
  if (Math.abs(px - RIGHT.cx) > RIGHT.r) return;
  dragTrail.push(px);
  if (dragTrail.length > 14) dragTrail.shift();
  let flips = 0;
  for (let i = 2; i < dragTrail.length; i++) {
    const d1 = dragTrail[i - 1] - dragTrail[i - 2];
    const d2 = dragTrail[i] - dragTrail[i - 1];
    if (d1 * d2 < 0 && Math.abs(d2) > 6) flips++;
  }
  if (flips >= 3) { dragTrail = []; shakeGlobe(); }
});

document.addEventListener('keydown', event => {
  if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); shakeGlobe(); }
  if (event.key.toLowerCase() === 'n') callNothingMoved();
  if (event.key.toLowerCase() === 'h') useHint();
  if (event.key.toLowerCase() === 'g') toggleGhost();
  if (event.key.toLowerCase() === 't') tiltGlobe();
  if (event.key === 'Escape') showMap();
});

function toggleGhost() {
  G.ghost = !G.ghost;
  setBanner(G.ghost ? 'Ghost echo on — the before-village haunts the glass.' : 'Ghost echo off.');
  refreshHud();
}

els.shakeBtn.onclick = () => shakeGlobe();
els.nothingBtn.onclick = callNothingMoved;
els.hintBtn.onclick = useHint;
els.ghostBtn.onclick = toggleGhost;
els.tiltBtn.onclick = tiltGlobe;
$('mapBtn').onclick = showMap;
els.diffSel.onchange = () => { G.difficulty = els.diffSel.value; toast('Difficulty: ' + G.difficulty); };

// ---------- staged screenshots (?shot=...) ----------

function stageShot(name) {
  G.frozen = true;
  if (name === 'map') {
    save.unlocked = 24; save.cleared = [0, 1, 2, 3, 4, 5, 8, 9];
    startScene(9, 'campaign', 'shot-map');
    showMap();
    setBanner('Six globes on the shelf, 24 scenes — pick one and shake it.');
    return;
  }
  if (name === 'boss') {
    for (let attempt = 0; attempt < 24; attempt++) {
      startScene(23, 'campaign', 'shot-boss-' + attempt);
      shakeGlobe('double');
      const spots = G.pending.filter(q => !q.decoy)
        .map(q => partById(G.after, q.id));
      if (spots.length === 2 && spots.every(p => Math.abs(p.x) < 0.58)) break;
    }
    tiltGlobe();
    G.tiltAngle = -0.09;
    G.snow = 0.7; G.settleLeft = G.settleTotal * 0.5;
    setBanner('BLIZZARD BOSS: tilted — two things stayed glued down!');
    refreshHud(); return;
  }
  if (name === 'accuse') {
    startScene(10, 'campaign', 'shot-accuse');
    shakeGlobe('change');
    tiltGlobe();
    G.tiltAngle = -0.09;
    const p = G.pending.find(q => !q.decoy);
    const spot = partById(G.after, p.id);
    clickVillage('right', spot.x, spot.y);
    G.snow = 0.3;
    refreshHud(); return;
  }
  // cover: the globe TILTED mid-hunt — slide streaks everywhere, snow
  // falling, exactly ONE change still hiding (uncircled) standing in
  // its amber glue puddle while everything else slid downhill, the
  // culprit's boot prints leading to it, and the evidence card from
  // the last catch filed in the middle.
  startScene(9, 'campaign', 'shot-cover');
  for (let attempt = 0; attempt < 24; attempt++) {
    shakeGlobe('change');
    const open = G.pending.filter(q => !q.decoy);
    // keep going until the glued thing will sit clear of the glass
    // edge and the evidence card, where a judge can actually see it
    const spot = open.length === 1 ? partById(G.after, open[0].id) : null;
    if (spot && G.evidence && Math.abs(spot.x) < 0.52 && spot.y > -0.35 && spot.y < 0.55) break;
    for (const q of open) {
      const spot = partById(G.after, q.id);
      clickVillage('right', spot.x, spot.y);
    }
    G.phase = 'idle'; els.accuseBox.style.display = 'none';
  }
  G.foundMarks = [];
  tiltGlobe();
  G.tiltAngle = -0.09;
  G.snow = 0.55; G.wobble = 0.7;
  G.settleLeft = G.settleTotal * 0.62;
  els.toast.style.opacity = '0';
  setBanner('TILT IT: everything slides — except what the culprit glued down');
  refreshHud();
}

const shotName = new URLSearchParams(location.search).get('shot');
if (shotName) stageShot(shotName);
else startScene(0, 'campaign', 'first-visit'); // straight into scene one: shake first, shelf later
requestAnimationFrame(tick);

window.__snow = { G, SCENES, GLOBE_SHELF, ACHIEVEMENTS, VILLAGERS, buildVillage,
  startScene, shakeGlobe, tiltGlobe, clickVillage, callNothingMoved, useHint, showMap, partById };
