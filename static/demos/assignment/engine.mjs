// Fictional participants and complete random assignment. No trait matching.
export const YEARS = ['First-year', 'Sophomore', 'Junior', 'Senior'];
export const SIZES = [40, 80, 120, 200, 400, 800, 1600, 3200];
export const COUNTS = [2, 4, 8];

export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let x = state;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function freshSeed() {
  const value = new Uint32Array(1);
  globalThis.crypto.getRandomValues(value);
  return value[0];
}

export function createParticipants(count = 3200, seed = 3321007) {
  if (!Number.isInteger(count) || count < 1 || count > 3200) throw new RangeError('Invalid participant count');
  const rng = seededRandom(seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  return Array.from({ length: count }, (_, index) => {
    const yearDraw = rng();
    const year = yearDraw < .30 ? 0 : yearDraw < .56 ? 1 : yearDraw < .78 ? 2 : 3;
    // Invented, varied traits. None is used by the assignment algorithm.
    const minutes = Math.round(Math.min(360, Math.max(0, 105 + normal() * 65)) * 10) / 10;
    const trust = Math.round(Math.min(10, Math.max(0, 5 + normal() * 2.2)) * 10) / 10;
    return Object.freeze({ id: index + 1, year, minutes, trust });
  });
}

export function assign(count, conditions, rng) {
  if (!Number.isInteger(count) || count < conditions || count % conditions || !COUNTS.includes(conditions)) throw new RangeError('Use a sample divisible by 2, 4, or 8');
  const order = Array.from({ length: count }, (_, index) => index);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const assignment = new Uint8Array(count);
  const perCondition = count / conditions;
  order.forEach((person, rank) => { assignment[person] = Math.floor(rank / perCondition); });
  return assignment;
}

export function valueFor(person, trait = 'year', category = 0) {
  if (trait === 'year') return person.year === Number(category) ? 100 : 0;
  if (trait === 'minutes' || trait === 'trust') return person[trait];
  throw new RangeError('Unknown trait');
}

export function summarize(people, assignment, conditions, trait = 'year', category = 0) {
  if (assignment && assignment.length !== people.length) throw new RangeError('Assignment size does not match participants');
  const groups = Array.from({ length: conditions }, () => ({ n: 0, sum: 0, years: [0, 0, 0, 0], ids: [] }));
  let sum = 0;
  const years = [0, 0, 0, 0];
  people.forEach((person, i) => {
    const value = valueFor(person, trait, category);
    sum += value;
    years[person.year]++;
    if (assignment) {
      const group = groups[assignment[i]];
      if (!group) throw new RangeError('Invalid condition');
      group.n++;
      group.sum += value;
      group.years[person.year]++;
      group.ids.push(i);
    }
  });
  groups.forEach(group => { group.mean = group.n ? group.sum / group.n : null; });
  return {
    n: people.length, mean: sum / people.length, years, groups,
    difference: assignment ? groups[0].mean - groups[1].mean : null,
  };
}

export function difference(people, assignment, trait, category) {
  let a = 0, b = 0, na = 0, nb = 0;
  people.forEach((person, i) => {
    if (assignment[i] === 0) { a += valueFor(person, trait, category); na++; }
    if (assignment[i] === 1) { b += valueFor(person, trait, category); nb++; }
  });
  return a / na - b / nb;
}
