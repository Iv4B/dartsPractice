export const rings = ['S', 'D', 'T'];
export const numbers = Array.from({ length: 20 }, (_, index) => index + 1);
export const darts = Object.fromEntries([
  ...rings.flatMap((ring, index) => numbers.map(number => [
    ring + number, { points: number * (index + 1), double: ring === 'D' },
  ])),
  ['25', { points: 25, double: false }],
  ['Bull', { points: 50, double: true }],
  ['Miss', { points: 0, double: false }],
]);

export const points = visit => visit.reduce((total, dart) => total + darts[dart].points, 0);

export function checkout(target, visit) {
  let remaining = target;
  for (const [index, dart] of visit.entries()) {
    remaining -= darts[dart].points;
    if (remaining === 0 && darts[dart].double) {
      return { result: 'Checkout', used: index + 1 };
    }
    if (remaining < 2) return { result: 'Bust', used: index + 1 };
  }
  return { result: 'Missed checkout', used: visit.length };
}

const setupDarts = [
  ...[...numbers].reverse().map(number => 'T' + number),
  ...[...numbers].reverse().map(number => 'S' + number),
  '25', 'Bull', ...numbers.map(number => 'D' + number),
];
const doubles = [16, 20, 18, 12, 10, 8, 4, ...numbers].map(number => 'D' + number);
doubles.push('Bull');

export const routes = new Map();
for (const setups of [[], ...setupDarts.map(dart => [dart]),
  ...setupDarts.flatMap(first => setupDarts.map(second => [first, second]))]) {
  for (const double of doubles) {
    const route = [...setups, double];
    const total = points(route);
    if (!routes.has(total)) routes.set(total, route);
  }
}

export const checkoutTargets = [...routes.keys()].sort((first, second) => first - second);
export const scoringTargets = [60, 80, 100, 60, 80, 100, 80, 100, 120, 100];
