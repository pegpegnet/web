// Drops the balloon into a box-shaped room and checks it behaves: lands and bounces without passing
// through the floor, settles upright near home facing the viewer, survives a hard throw, and never
// produces NaN. Run with: node scripts/check-balloon.ts   (Node 22.18+ strips the types)
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Balloon, CENTRE, sdLetter } from '../components/balloon/physics.ts';

const room = [
  { n: new Vector3(0, 1, 0), d: 0 },
  { n: new Vector3(0, -1, 0), d: -4.2 },
  { n: new Vector3(1, 0, 0), d: -3.2 },
  { n: new Vector3(-1, 0, 0), d: -3.2 },
  { n: new Vector3(0, 0, 1), d: -2.5 },
  { n: new Vector3(0, 0, -1), d: -2 },
];
const b = new Balloon(false);
b.planes = room;

// The lowest point of the letter: the stem's foot, when upright.
const lowest = () => {
  let y = Infinity;
  for (let i = 0; i < 400; i++) {
    const p = new Vector3(Math.cos(i) * 0.8, -1.6 + (i % 40) * 0.06, Math.sin(i * 1.3) * 0.2);
    if (sdLetter(p.x, p.y, p.z) < 0) y = Math.min(y, p.sub(CENTRE).applyQuaternion(b.q).add(b.x).y);
  }
  return y;
};
const run = (seconds: number, log = false) => {
  let floor = Infinity;
  for (let i = 0; i < seconds * 60; i++) {
    b.advance(1 / 60);
    assert(Number.isFinite(b.x.x + b.x.y + b.x.z + b.q.w + b.w.x), 'state stays finite');
    if (i % 3 === 0) floor = Math.min(floor, lowest());
    if (log && i % 15 === 0) console.log(`${(i / 60).toFixed(1)}s  x ${b.x.toArray().map((n) => n.toFixed(2)).join(' ')}  v ${b.v.length().toFixed(2)}  w ${b.w.length().toFixed(2)}  squash ${b.squash.toFixed(3)}`);
  }
  return floor;
};

const landing = run(20, process.argv.includes('--log'));
assert(landing > -0.15, `presses at most a little into the floor (lowest point ${landing.toFixed(3)})`);
assert(b.x.distanceTo(b.home) < 0.9, `drifts back near home (${b.x.distanceTo(b.home).toFixed(2)} away)`);
assert(new Vector3(0, 1, 0).applyQuaternion(b.q).y > 0.85, 'stands upright');
assert(new Vector3(0, 0, 1).applyQuaternion(b.q).z > 0.7, 'faces the viewer');

b.v.set(1.5, -9, -2);
b.w.set(4, -3, 2);
const thrown = run(6);
assert(thrown > -0.25, `a hard throw doesn't go through the floor (lowest point ${thrown.toFixed(3)})`);
for (const p of room) assert(p.n.dot(b.x) - p.d > 0, 'stays in the room');

console.log('ok  balloon: lands, rights itself, faces the viewer, survives a throw');
