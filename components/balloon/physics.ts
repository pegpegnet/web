import { Euler, Matrix3, Matrix4, Quaternion, Vector3 } from 'three';

/**
 * A foil balloon in the shape of a lowercase "p": two sheets sealed at the outline and inflated, so
 * every stroke has a lens-shaped cross-section. It is simulated as one rigid body: gravity and
 * buoyancy (which keep it upright), air drag on every patch of its surface (so it flutters, glides
 * edge-on and spins when pushed off-centre), soft contacts with the room, and a squash that wobbles
 * after each impact. The renderer (shader.ts) draws the same letter from the same numbers.
 *
 * Units: 1 ≈ 39 cm, so the letter stands about 90 cm tall. y is up and the floor is y = 0.
 */

// The letter in its own frame: x right, y up, z out of its face. Its outline is the "p" of the
// pegpeg.net logo (public/pegpeg-logo.png): ultra-heavy, square-shouldered, with a slit for a counter.
// Shapes are given in the logo's pixels, centred on the x-height, then scaled by PX.
export const PX = 0.06;
export const HALF = 0.3; // how far in from the seam the foil reaches full height
export const THICK = 0.3; // = HALF: a round, fully puffed cross-section // half the thickness, fully inflated
// The cross-section near the seam: two circular arcs of radius LENS_R whose centres sit LENS_D behind the middle.
export const LENS_R = (HALF * HALF + THICK * THICK) / (2 * THICK);
export const LENS_D = LENS_R - THICK;
// The outline's bounding box, in letter units.
export const LEFT = -16 * PX;
export const RIGHT = 14 * PX;
export const TOP = 14.5 * PX;
export const BOTTOM = -22.5 * PX;

/** Signed distance to a box centred (cx, cy) with half-size (hx, hy) and corner radius r. */
function box(x: number, y: number, cx: number, cy: number, hx: number, hy: number, r: number) {
  const qx = Math.abs(x - cx) - hx + r;
  const qy = Math.abs(y - cy) - hy + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/** Signed distance to the flat outline (negative inside). Keep in step with outline() in shader.ts. */
export function outline(x: number, y: number) {
  const X = x / PX;
  const Y = y / PX;
  const stem = box(X, Y, -9.5, -4, 6.5, 18.5, 5); // corners no tighter than HALF, or the foil folds along the mitre
  const bowl = box(X, Y, 2, -0.5, 12, 15, X > 2 ? (Y > -0.5 ? 6 : 7) : 0);
  const counter = box(X, Y, -1, 0, 2, 9.5, 1.5);
  // Where the bowl meets the stem, top and bottom, the logo has a small notch.
  const notch = Math.min(Math.hypot(X + 1.5, Y - 15.3), Math.hypot(X + 1.5, Y + 16.3)) - 2.2;
  return Math.max(Math.min(stem, bowl), -counter, -notch) * PX;
}

/** Distance from a point (z across the thickness, s = how far short of full height) to the surface. */
function lens(z: number, s: number) {
  const x = Math.abs(z);
  const y = Math.abs(s);
  return (y - HALF) * LENS_D > x * HALF ? Math.hypot(x, y - HALF) : Math.hypot(x + LENS_D, y) - LENS_R;
}

/** Signed distance to the letter, in its own frame (without the creases, which only the renderer draws). */
export function sdLetter(x: number, y: number, z: number) {
  return lens(z, Math.max(HALF + outline(x, y), 0));
}

/** Bounding sphere of the letter (in its own frame, centred on x = 0), with room for the seam and creases. */
export const BOUND_Y = (TOP + BOTTOM) / 2;
export const BOUND_R = Math.hypot(Math.max(-LEFT, RIGHT), (TOP - BOTTOM) / 2) + 0.08;

type Sample = { r: Vector3; n: Vector3; w: number };

/** Points over the surface, each with its outward normal and the area it stands for. */
function sampleSurface(): Sample[] {
  const out: Sample[] = [];
  const grad = (x: number, y: number, z: number) => {
    const e = 1e-4;
    return new Vector3(
      sdLetter(x + e, y, z) - sdLetter(x - e, y, z),
      sdLetter(x, y + e, z) - sdLetter(x, y - e, z),
      sdLetter(x, y, z + e) - sdLetter(x, y, z - e),
    ).normalize();
  };
  // Both faces, on a grid.
  const h = 1.8 * PX;
  for (let x = LEFT + h / 2; x < RIGHT; x += h) {
    for (let y = BOTTOM + h / 2; y < TOP; y += h) {
      const d = outline(x, y);
      if (d >= 0) continue;
      const s = Math.max(HALF + d, 0);
      const z = Math.sqrt(LENS_R * LENS_R - s * s) - LENS_D;
      for (const side of [1, -1]) {
        const n = grad(x, y, z * side);
        out.push({ r: new Vector3(x, y, z * side), n, w: (h * h) / Math.max(Math.abs(n.z), 0.3) });
      }
    }
  }
  // The seam all round, on a finer grid: what touches first when it lands on an edge.
  const g = h / 3;
  for (let x = LEFT - g; x < RIGHT + g; x += g) {
    for (let y = BOTTOM - g; y < TOP + g; y += g) {
      const d = outline(x, y);
      if (Math.abs(d) >= g / 2) continue;
      const n = grad(x, y, 0);
      out.push({ r: new Vector3(x - n.x * d, y - n.y * d, 0), n, w: g * 0.05 });
    }
  }
  return out;
}

const SAMPLES = sampleSurface();
const AREA = SAMPLES.reduce((a, s) => a + s.w, 0);
/** The centre of the letter (in its own frame): the body's origin, where buoyancy acts. */
export const CENTRE = SAMPLES.reduce((c, s) => c.addScaledVector(s.r, s.w / AREA), new Vector3());
for (const s of SAMPLES) s.r.sub(CENTRE);
const TO_CENTRE = new Matrix4().makeTranslation(-CENTRE.x, -CENTRE.y, -CENTRE.z);

// Mass 1 (foil, the air inside and the air it carries along), spread over the surface.
const MASS = 1;
const INERTIA = new Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0);
for (const { r, w } of SAMPLES) {
  const m = (MASS * w) / AREA;
  const e = INERTIA.elements;
  const rr = r.lengthSq();
  const c = [r.x, r.y, r.z];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) e[i * 3 + j]! += m * ((i === j ? rr : 0) - c[i]! * c[j]!);
}
const INERTIA_INV = INERTIA.clone().invert();

// Air: pressure drag on each patch along its normal (linear and quadratic), and a little skin friction.
const BROADSIDE = SAMPLES.reduce((a, s) => a + s.w * s.n.z * s.n.z, 0);
const DRAG_LIN = 1.6 / BROADSIDE;
const DRAG_QUAD = 0.6 / BROADSIDE;
const SKIN = 0.04 / AREA;
// The air it carries along whichever way it moves: the body is puffy, not a flat sheet.
const BODY_DRAG = 0.3;
// Weight hangs at the valve, just under the centre; buoyancy lifts at the centre. Nearly neutral overall.
const WEIGHT = 3;
const VALVE = new Vector3(-0.03, -0.24, 0);
const SINK = 0.006;
// The ribbon's torsion turns the face back toward whoever is looking.
const TWIST = 0.12;
const TWIST_DAMP = 0.12;
// Contact: stiffer the deeper it presses (more foil touches), damped, with friction.
const CONTACT = 900;
const CONTACT_DAMP = 14;
const CONTACT_MAX = 250;
const FRICTION = 0.3;
// Grabbing: a spring from the grabbed point to the pointer.
const GRAB = 40;
const GRAB_DAMP = 5;
const GRAB_MAX = 30;
// The squash the renderer shows: a spring chasing how deep the balloon presses into a surface.
const SQUASH = 700;
const SQUASH_DAMP = 9;

const STEP = 1 / 480;

export type Plane = { n: Vector3; d: number }; // the room is where n·p ≥ d
export type Hit = { point: Vector3; normal: Vector3 };

// Scratch space, so a step allocates nothing.
const R = new Matrix3();
const Rt = new Matrix3();
const Iinv = new Matrix3();
const Iw = new Matrix3();
const M4 = new Matrix4();
const F = new Vector3();
const T = new Vector3();
const ri = new Vector3();
const ni = new Vector3();
const pi = new Vector3();
const vi = new Vector3();
const air = new Vector3();
const fi = new Vector3();
const a = new Vector3();
const b = new Vector3();
const dq = new Quaternion();
const contactAt: Vector3[] = [];
const contactSum: number[] = [];
const contactMax: number[] = [];
const reach: number[] = [];

export class Balloon {
  readonly x = new Vector3();
  readonly q = new Quaternion();
  readonly v = new Vector3();
  readonly w = new Vector3();
  /** Where the room's air currents bring it back to. */
  readonly home = new Vector3(-0.12, 1.85, 0);
  /** The horizontal direction its face turns to. */
  readonly toward = new Vector3(0, 0, 1);
  planes: Plane[] = [];
  /** Room air currents. Off when the visitor prefers reduced motion: then it only moves when touched. */
  drafts: boolean;
  grab: { r: Vector3; target: Vector3 } | null = null;
  /** A pointer sweeping past stirs the air: a ray and how fast it moves at the balloon's depth. */
  readonly hand = { from: new Vector3(), dir: new Vector3(0, 0, -1), v: new Vector3() };
  /** How squashed it looks (negative: stretched) and along which world direction. */
  squash = 0;
  readonly squashN = new Vector3(0, 1, 0);
  private squashV = 0;
  private armed: boolean[] = [];
  private time = 0;
  private left = 0;

  constructor(still: boolean) {
    this.drafts = !still;
    this.x.copy(this.home);
    if (!still) {
      // Dropped in from above, tumbling.
      this.x.set(0.6, 5.4, -0.3);
      this.v.set(-0.3, -8.5, 0.4);
      this.w.set(0.6, 1.6, -0.7);
      this.q.setFromEuler(new Euler(0.3, -0.7, 0.25));
    }
  }

  /** Runs the simulation forward by dt seconds, in fixed steps. */
  advance(dt: number) {
    this.left += dt;
    let n = 0;
    while (this.left >= STEP && n++ < 40) {
      this.step(STEP);
      this.left -= STEP;
    }
    if (n > 40) this.left = 0;
  }

  /** The room's air at p: slow drafts that drift it about and bring it home, plus any passing hand. */
  private airAt(p: Vector3, out: Vector3) {
    out.set(0, 0, 0);
    if (this.drafts) {
      const t = this.time;
      const { x, home } = this;
      out.set(
        0.14 * Math.sin(0.31 * t + 0.9 * p.y) + 0.08 * Math.sin(0.17 * t + 1.7 * p.z) - 0.22 * (x.x - home.x),
        0.1 * Math.sin(0.23 * t + 1.1 * p.x) + 0.05 * Math.sin(0.41 * t + 0.7 * p.z) - 0.3 * (x.y - home.y),
        0.08 * Math.sin(0.19 * t + 1.3 * p.x) - 0.18 * (x.z - home.z),
      );
    }
    const { hand } = this;
    if (hand.v.lengthSq() > 1e-6) {
      const d = b.subVectors(p, hand.from).cross(hand.dir).length();
      if (d < 0.7) out.addScaledVector(hand.v, (1 - d / 0.7) ** 2);
    }
    return out;
  }

  private rotation() {
    R.setFromMatrix4(M4.makeRotationFromQuaternion(this.q));
    Rt.copy(R).transpose();
    Iinv.copy(R).multiply(INERTIA_INV).multiply(Rt);
    Iw.copy(R).multiply(INERTIA).multiply(Rt);
  }

  private step(h: number) {
    const { x, v, w, q, planes } = this;
    this.rotation();
    F.set(0, -SINK, 0);
    T.copy(a.copy(VALVE).applyMatrix3(R)).cross(b.set(0, -WEIGHT, 0));
    // Ribbon torsion, about the vertical.
    const face = a.set(0, 0, 1).applyMatrix3(R);
    const g = this.toward;
    const yaw = Math.atan2(face.z * g.x - face.x * g.z, face.x * g.x + face.z * g.z);
    T.y += TWIST * yaw * Math.hypot(face.x, face.z) - TWIST_DAMP * w.y;
    F.add(this.airAt(x, air).sub(v).multiplyScalar(BODY_DRAG));

    for (let k = 0; k < planes.length; k++) {
      (contactAt[k] ??= new Vector3()).set(0, 0, 0);
      contactSum[k] = 0;
      contactMax[k] = 0;
      reach[k] = 0;
    }
    for (const s of SAMPLES) {
      ri.copy(s.r).applyMatrix3(R);
      ni.copy(s.n).applyMatrix3(R);
      pi.addVectors(x, ri);
      vi.crossVectors(w, ri).add(v);
      const rel = this.airAt(pi, air).negate().add(vi);
      const vn = rel.dot(ni);
      fi.copy(ni).multiplyScalar(-s.w * (DRAG_LIN * vn + DRAG_QUAD * vn * Math.abs(vn)));
      fi.addScaledVector(rel.addScaledVector(ni, -vn), -SKIN * s.w);
      F.add(fi);
      T.add(a.crossVectors(ri, fi));
      for (let k = 0; k < planes.length; k++) {
        const pl = planes[k]!;
        const pen = pl.d - pl.n.dot(pi);
        reach[k] = Math.max(reach[k]!, -pl.n.dot(ri));
        if (pen <= 0) continue;
        contactAt[k]!.addScaledVector(pi, pen);
        contactSum[k]! += pen;
        contactMax[k] = Math.max(contactMax[k]!, pen);
      }
    }

    // One contact per surface, where it presses in (on average), so a flat landing and an edge landing
    // are equally firm and a rocking balloon feels its weight shift.
    let pressed = 0;
    for (let k = 0; k < planes.length; k++) {
      // A wall holds the balloon in only once it's wholly inside, so it can drop in from above the view.
      if (!this.armed[k]) {
        this.armed[k] = !contactSum[k];
        continue;
      }
      if (!contactSum[k]) continue;
      const n = planes[k]!.n;
      const pen = contactMax[k]!;
      const rc = contactAt[k]!.divideScalar(contactSum[k]!).sub(x);
      vi.crossVectors(w, rc).add(v);
      const vn = vi.dot(n);
      const fn = Math.min(CONTACT_MAX, Math.max(0, CONTACT * pen * (1 + 25 * pen) - CONTACT_DAMP * vn));
      fi.copy(n).multiplyScalar(fn);
      const slip = vi.addScaledVector(n, -vn);
      const sl = slip.length();
      if (sl > 1e-5) fi.addScaledVector(slip, -Math.min(FRICTION * fn, 20 * sl) / sl);
      F.add(fi);
      T.add(a.crossVectors(rc, fi));
      const amount = pen / Math.max(reach[k]!, 0.1);
      if (amount > pressed) {
        pressed = amount;
        this.squashN.copy(n);
      }
    }

    if (this.grab) {
      ri.copy(this.grab.r).applyMatrix3(R);
      vi.crossVectors(w, ri).add(v);
      fi.subVectors(this.grab.target, pi.addVectors(x, ri)).multiplyScalar(GRAB).addScaledVector(vi, -GRAB_DAMP);
      if (fi.length() > GRAB_MAX) fi.setLength(GRAB_MAX);
      F.add(fi);
      T.add(a.crossVectors(ri, fi));
    }

    v.addScaledVector(F, h / MASS);
    T.sub(a.crossVectors(w, b.copy(w).applyMatrix3(Iw)));
    w.add(T.applyMatrix3(Iinv).multiplyScalar(h));
    x.addScaledVector(v, h);
    dq.set(w.x, w.y, w.z, 0).multiply(q);
    q.set(q.x + 0.5 * h * dq.x, q.y + 0.5 * h * dq.y, q.z + 0.5 * h * dq.z, q.w + 0.5 * h * dq.w).normalize();

    this.squashV += (SQUASH * (Math.min(pressed, 0.22) - this.squash) - SQUASH_DAMP * this.squashV) * h;
    this.squash = Math.max(-0.2, Math.min(0.3, this.squash + this.squashV * h));
    this.time += h;
  }

  /** Letter frame → world, squash included. */
  matrix(out: Matrix4) {
    const s = this.squash;
    const n = this.squashN;
    const along = 1 - s;
    const across = 1 + s / 2;
    const k = along - across;
    M4.set(
      across + k * n.x * n.x, k * n.x * n.y, k * n.x * n.z, 0,
      k * n.y * n.x, across + k * n.y * n.y, k * n.y * n.z, 0,
      k * n.z * n.x, k * n.z * n.y, across + k * n.z * n.z, 0,
      0, 0, 0, 1,
    );
    out.makeRotationFromQuaternion(this.q).multiply(TO_CENTRE).premultiply(M4);
    out.elements[12]! += this.x.x;
    out.elements[13]! += this.x.y;
    out.elements[14]! += this.x.z;
    return out;
  }

  /** The smallest and largest stretch of the squash: distances in the letter's frame scale by these. */
  get scaleMin() {
    return Math.min(1 - this.squash, 1 + this.squash / 2);
  }
  get scaleMax() {
    return Math.max(1 - this.squash, 1 + this.squash / 2);
  }

  /** Where a world ray first meets the balloon, if it does. */
  pick(from: Vector3, dir: Vector3): Hit | null {
    const inv = this.matrix(new Matrix4()).invert();
    const o = from.clone().applyMatrix4(inv);
    const d = dir.clone().applyMatrix3(new Matrix3().setFromMatrix4(inv));
    const scale = this.scaleMin;
    let t = 0;
    for (let i = 0; i < 160 && t < 60; i++) {
      const p = b.copy(d).multiplyScalar(t).add(o);
      const h = sdLetter(p.x, p.y, p.z) * scale;
      if (h < 0.002) {
        const e = 0.002;
        const nl = new Vector3(
          sdLetter(p.x + e, p.y, p.z) - sdLetter(p.x - e, p.y, p.z),
          sdLetter(p.x, p.y + e, p.z) - sdLetter(p.x, p.y - e, p.z),
          sdLetter(p.x, p.y, p.z + e) - sdLetter(p.x, p.y, p.z - e),
        );
        const normal = nl.applyMatrix3(new Matrix3().setFromMatrix4(inv).transpose()).normalize();
        return { point: dir.clone().multiplyScalar(t).add(from), normal };
      }
      t += h;
    }
    return null;
  }

  /** A world point, in the body's frame (where a grab holds on). */
  toBody(p: Vector3) {
    return p.clone().sub(this.x).applyQuaternion(this.q.clone().invert());
  }

  /** A tap: an impulse at a point on the balloon. */
  poke(point: Vector3, impulse: Vector3) {
    this.rotation();
    this.v.addScaledVector(impulse, 1 / MASS);
    this.w.add(a.subVectors(point, this.x).cross(impulse).applyMatrix3(Iinv));
  }
}
