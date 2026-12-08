'use client';

import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Quality } from '@/lib/quality';
import { BOUND_R, BOUND_Y, Balloon } from './physics';
import { fragmentShader, vertexShader } from './shader';

const FOV = 30; // a portrait lens, as for a product photo: little distortion
const LOOK = new THREE.Vector3(0, 1.75, 0);
const UP = new THREE.Vector3(0, 1, 0);

type Camera = { pos: THREE.Vector3; right: THREE.Vector3; up: THREE.Vector3; fwd: THREE.Vector3; tan: number; aspect: number };

/**
 * Frames the studio so the balloon always has room to move, then fits the room's walls to the view.
 * In a corner, the view is wider (so the balloon is smaller) and its home is the top-left of the picture.
 */
function frame(cam: Camera, sim: Balloon, corner: boolean) {
  const planes = sim.planes;
  // In a corner, no wider than 4.4: in a tall window more width would show the ceiling.
  const [h, w] = corner ? [7, 4.4] : [3.9, 4.2];
  const dist = Math.max(h / 2 / cam.tan, w / 2 / (cam.tan * cam.aspect));
  if (corner) {
    const half = dist * cam.tan;
    sim.home.set(-half * cam.aspect + 1.7, LOOK.y + half - 1.2, 0);
  }
  cam.pos.set(0, LOOK.y + 0.3, dist);
  cam.fwd.subVectors(LOOK, cam.pos).normalize();
  cam.right.crossVectors(cam.fwd, UP).normalize();
  cam.up.crossVectors(cam.right, cam.fwd);
  // Floor, an invisible pane in front and one well before the paper, then the edges of the picture.
  const edge = (i: number, dir: THREE.Vector3, side: THREE.Vector3) => {
    const p = planes[i]!;
    p.n.crossVectors(side, dir).normalize();
    p.d = p.n.dot(cam.pos) + 0.02;
  };
  const th = cam.tan * cam.aspect;
  edge(3, cam.fwd.clone().addScaledVector(cam.right, th), cam.up);
  edge(4, cam.fwd.clone().addScaledVector(cam.right, -th), cam.up.clone().negate());
  edge(5, cam.fwd.clone().addScaledVector(cam.up, cam.tan), cam.right.clone().negate());
}

function Studio({ quality, corner, onTap }: { quality: Quality; corner: boolean; onTap?: () => void }) {
  const gl = useThree((s) => s.gl);
  const sim = useMemo(() => {
    const b = new Balloon(quality.still);
    b.planes = [
      { n: new THREE.Vector3(0, 1, 0), d: 0 },
      { n: new THREE.Vector3(0, 0, -1), d: -2 },
      { n: new THREE.Vector3(0, 0, 1), d: -2.5 },
      { n: new THREE.Vector3(), d: 0 },
      { n: new THREE.Vector3(), d: 0 },
      { n: new THREE.Vector3(), d: 0 },
    ];
    return b;
  }, [quality.still]);
  const cam = useMemo<Camera>(
    () => ({ pos: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3(), fwd: new THREE.Vector3(), tan: Math.tan((FOV * Math.PI) / 360), aspect: 1 }),
    [],
  );
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        defines: quality.tier === 'high' ? { STEPS: 110, SELF: 56, SHADOW: 40 } : { STEPS: 72, SHADOW: 18 },
        uniforms: {
          uRes: { value: new THREE.Vector2() },
          uCam: { value: cam.pos },
          uRight: { value: cam.right },
          uUp: { value: cam.up },
          uFwd: { value: cam.fwd },
          uTan: { value: cam.tan },
          uInv: { value: new THREE.Matrix4() },
          uScale: { value: 1 },
          uBound: { value: new THREE.Vector4() },
          uTime: { value: 0 },
        },
        depthTest: false,
        depthWrite: false,
      }),
    [quality.tier, cam],
  );
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    return g;
  }, []);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const tap = useRef(onTap);
  tap.current = onTap;
  // Touch: hover shows a hand, press grabs, a quick tap bats it, a sweep past it pushes air.
  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = 'none';
    const ro = new THREE.Vector3();
    const rd = new THREE.Vector3();
    const at = new THREE.Vector3();
    const last = new THREE.Vector3();
    let lastTime = -1;
    let depth = 0;
    let down: { x: number; y: number; time: number; point: THREE.Vector3; dir: THREE.Vector3 } | null = null;
    const aim = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = 1 - ((e.clientY - r.top) / r.height) * 2;
      ro.copy(cam.pos);
      rd.copy(cam.fwd).addScaledVector(cam.right, x * cam.tan * cam.aspect).addScaledVector(cam.up, y * cam.tan).normalize();
    };
    // Where the pointer is, on a plane facing the camera at the given depth.
    const onPlane = (d: number) => at.copy(rd).multiplyScalar(d / rd.dot(cam.fwd)).add(ro);
    const move = (e: PointerEvent) => {
      aim(e);
      if (sim.grab) {
        sim.grab.target.copy(onPlane(depth));
        return;
      }
      onPlane(at.subVectors(sim.x, cam.pos).dot(cam.fwd));
      if (lastTime >= 0 && e.timeStamp > lastTime) {
        const v = last.sub(at).multiplyScalar(-1000 / (e.timeStamp - lastTime));
        sim.hand.v.lerp(v.clampLength(0, 8), 0.5);
        sim.hand.from.copy(ro);
        sim.hand.dir.copy(rd);
      }
      last.copy(at);
      lastTime = e.timeStamp;
      if (e.pointerType === 'mouse') el.style.cursor = sim.pick(ro, rd) ? (tap.current ? 'pointer' : 'grab') : '';
    };
    const press = (e: PointerEvent) => {
      aim(e);
      const hit = sim.pick(ro, rd);
      if (!hit) return;
      el.setPointerCapture(e.pointerId);
      depth = at.subVectors(hit.point, cam.pos).dot(cam.fwd);
      sim.grab = { r: sim.toBody(hit.point), target: hit.point.clone() };
      sim.hand.v.set(0, 0, 0);
      down = { x: e.clientX, y: e.clientY, time: e.timeStamp, point: hit.point, dir: rd.clone() };
      el.style.cursor = 'grabbing';
    };
    const release = (e: PointerEvent) => {
      if (!down) return;
      sim.grab = null;
      // A tap rather than a drag: follow the link if it is one, else bat it away and up, spinning it if hit off-centre.
      if (e.timeStamp - down.time < 300 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) {
        if (tap.current) tap.current();
        else sim.poke(down.point, down.dir.addScaledVector(UP, 0.7).setLength(2.6));
      }
      down = null;
      el.style.cursor = '';
    };
    const leave = () => sim.hand.v.set(0, 0, 0);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', press);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerdown', press);
      el.removeEventListener('pointerup', release);
      el.removeEventListener('pointercancel', release);
      el.removeEventListener('pointerleave', leave);
    };
  }, [gl, sim, cam]);

  const centre = useMemo(() => new THREE.Vector3(), []);
  const placed = useMemo(() => ({ done: !corner }), [corner, sim]);
  const frames = useRef(0);
  useFrame((state, dt) => {
    // The canvas is opaque black until the shader has compiled and drawn: show it from the second frame.
    if (++frames.current === 2) gl.domElement.closest<HTMLElement>('.balloon-stage')!.style.opacity = '1';
    const u = material.uniforms;
    gl.getDrawingBufferSize(u.uRes!.value);
    cam.aspect = u.uRes!.value.x / u.uRes!.value.y;
    frame(cam, sim, corner);
    if (!placed.done) {
      // Its home is only known once the picture's size is: start there (or drop in just above it).
      placed.done = true;
      sim.x.copy(sim.home);
      if (!quality.still) sim.x.y += 3.5;
    }
    sim.toward.set(cam.pos.x - sim.home.x, 0, cam.pos.z - sim.home.z).normalize();
    sim.hand.v.multiplyScalar(Math.exp(-dt * 10));
    sim.advance(Math.min(dt, 1 / 20));
    const m = sim.matrix(u.uInv!.value);
    centre.set(0, BOUND_Y, 0).applyMatrix4(m);
    u.uBound!.value.set(centre.x, centre.y, centre.z, BOUND_R * sim.scaleMax);
    m.invert();
    u.uScale!.value = sim.scaleMin;
    u.uTime!.value = state.clock.elapsedTime;
  });

  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

/** The balloon in its studio, filling its parent. */
export default function BalloonCanvas({ quality, corner, onLost, onTap }: { quality: Quality; corner: boolean; onLost: () => void; onTap?: () => void }) {
  return (
    <Canvas
      className="balloon-stage !absolute inset-0 opacity-0 transition-opacity duration-500"
      dpr={quality.dpr}
      flat
      gl={{ antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' }}
      aria-hidden="true"
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          onLost();
        });
      }}
    >
      <Studio quality={quality} corner={corner} onTap={onTap} />
    </Canvas>
  );
}
