// The drawing uses 600 × 400 map units. Distances (0.1 km) and weights
// (0.1 kg) are integers, so the displayed totals and the optimum always agree.
export const cityCounts = [5, 8, 12, 16, 20];
export const itemCounts = [6, 8, 12, 16, 20];
export const dailyLevel = 2;
export const dayKey = (time = Date.now()) => new Date(time + 8 * 3600000).toISOString().slice(0, 10);

export function dailySeed(kind, day) {
  let h = 2166136261;
  for (const char of kind + '/' + day) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return h >>> 0;
}

function randomSource(seed) {
  let state = seed >>> 0;
  return n => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state * n / 4294967296);
  };
}

function shuffled(source, rand) {
  const list = source.slice();
  for (let i = list.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function makeTour(level, seed) {
  const rand = randomSource(seed);
  const count = cityCounts[level];
  const min = [160, 123, 103, 91, 86][level];
  // First use rejection sampling. On dense maps, separate nearby pairs
  // rather than forcing the last few cities into a regular grid.
  const point = () => ({x:45+rand(511), y:45+rand(311)});
  let cities = [];
  for (let i = 0; i < 240 && cities.length < count; i++) {
    const p = point();
    if (cities.every(c => (p.x-c.x)**2 + (p.y-c.y)**2 >= min**2)) cities.push(p);
  }
  if (cities.length < count) {
    while (cities.length < count) cities.push(point());
    for (let pass = 0; pass < 120; pass++) {
      let changed = false;
      for (let i = 0; i < count; i++) for (let j = 0; j < i; j++) {
        const a = cities[i], b = cities[j];
        const dx = a.x-b.x, dy = a.y-b.y, distance = Math.sqrt(dx*dx+dy*dy);
        if (distance >= min+1.5) continue;
        if (!distance) { cities[j] = point(); changed = true; continue; }
        const step = (min+2-distance)/(2*distance);
        for (const [c, sign] of [[a,1],[b,-1]]) {
          c.x = Math.max(45,Math.min(555,c.x + dx*step*sign));
          c.y = Math.max(45,Math.min(355,c.y + dy*step*sign));
        }
        changed = true;
      }
      if (!changed) break;
    }
    cities = cities.map(c => ({x:Math.round(c.x), y:Math.round(c.y)}));
  }
  // Bounded fallback keeps even an unlucky seed playable on a 320px screen.
  if (cities.some((a,i) => cities.slice(0,i).some(b => (a.x-b.x)**2+(a.y-b.y)**2 < 86**2))) {
    cities = shuffled(Array.from({length:20}, (_,i) => ({
      x: 45 + i%5 * 120 + rand(31), y: 45 + Math.floor(i/5) * 100 + rand(11)
    })), rand).slice(0, count);
  }
  const distances = cities.map(a => cities.map(b => Math.round(Math.hypot(a.x-b.x, a.y-b.y))));
  return {cities, distances};
}

export function tourLength(distances, order) {
  let distance = 0;
  for (let i = 1; i < order.length; i++) distance += distances[order[i-1]][order[i]];
  if (order.length === distances.length) distance += distances[order.at(-1)][order[0]];
  return distance;
}

// Held–Karp. Fix the first vertex and encode only the remaining n-1 vertices.
// 20 cities need 19 MiB of DP storage. Even 20 full diagonals total < 65535.
export function solveTour(distances) {
  const m = distances.length - 1;
  const full = (1 << m) - 1;
  const dp = new Uint16Array((full+1) * m);
  for (let mask = 1; mask <= full; mask++) {
    for (let todo = mask; todo; todo &= todo - 1) {
      const bit = todo & -todo;
      const j = 31 - Math.clz32(bit);
      const rest = mask ^ bit, row = distances[j+1];
      let cost = rest ? 65535 : row[0];
      const offset = rest * m;
      for (let k = rest; k; k &= k - 1) {
        const i = 31 - Math.clz32(k & -k);
        const candidate = dp[offset+i] + row[i+1];
        if (candidate < cost) cost = candidate;
      }
      dp[mask*m+j] = cost;
    }
  }
  // Walk the optimum backwards, using symmetry to avoid a predecessor table.
  const order = [0];
  let value;
  for (let mask = full; mask;) {
    const row = distances[order.at(-1)];
    let cost = Infinity, best;
    for (let bits = mask; bits; bits &= bits - 1) {
      const i = 31 - Math.clz32(bits & -bits);
      const candidate = dp[mask*m+i] + row[i+1];
      if (candidate < cost) { cost = candidate; best = i; }
    }
    if (mask === full) value = cost;
    order.push(best + 1);
    mask ^= 1 << best;
  }
  return {order, value};
}

// Each unique item has plausible minimum and maximum weights in tenths of a kg.
const catalogue = [
  ['camera', 6, 14], ['book', 3, 8], ['bottle', 5, 13], ['tent', 16, 26],
  ['laptop', 11, 20], ['phones', 2, 5], ['boots', 7, 15], ['torch', 2, 6],
  ['sleep', 9, 18], ['kit', 3, 8], ['radio', 4, 9], ['binoculars', 5, 12],
  ['jacket', 4, 11], ['umbrella', 3, 7], ['battery', 3, 6], ['food', 5, 12],
  ['tripod', 7, 16], ['flask', 4, 10], ['ball', 3, 6], ['mat', 5, 12]
];

export function makePack(level, seed) {
  const rand = randomSource(seed);
  const items = shuffled(catalogue, rand).slice(0, itemCounts[level]).map(([id,min,max]) => {
    const weight = min + rand(max-min+1);
    return {id, weight, value: 5 + weight*2 + rand(18)};
  });
  const total = items.reduce((s,i) => s + i.weight, 0);
  const capacity = Math.max(...items.map(i => i.weight), Math.floor(total * (42 + rand(10)) / 100));
  return {items, capacity};
}

export function packTotals(items, order) {
  return order.reduce((r,i) => ({
    weight:r.weight+items[i].weight, value:r.value+items[i].value
  }), {weight:0, value:0});
}

// 0/1 knapsack. Each row sees only previous items, so an item cannot repeat.
export function solvePack({items, capacity}) {
  const dp = [new Uint16Array(capacity + 1)];
  items.forEach(({weight, value}, i) => {
    const row = dp[i].slice();
    for (let c = weight; c <= capacity; c++) row[c] = Math.max(row[c], dp[i][c-weight]+value);
    dp.push(row);
  });
  const order = [];
  let remaining = capacity;
  for (let i = items.length; i > 0; i--) {
    if (dp[i][remaining] > dp[i-1][remaining]) {
      order.push(i-1);
      remaining -= items[i-1].weight;
    }
  }
  return {order:order.reverse(), value:dp[items.length][capacity]};
}

export function starCount(score) {
  return score === 100 ? 3 : score >= 90 ? 2 : 1;
}

export function grade(kind, value, optimum) {
  const score = kind === 'tour' ? Math.floor(optimum * 100 / value) : Math.floor(value * 100 / optimum);
  return {score, stars:starCount(score)};
}

export function validSelection(puzzle, order) {
  const count = (puzzle.cities || puzzle.items).length;
  return Array.isArray(order) && order.length <= count &&
    order.every(i => Number.isInteger(i) && i >= 0 && i < count) &&
    new Set(order).size === order.length &&
    (!puzzle.items || packTotals(puzzle.items, order).weight <= puzzle.capacity);
}
