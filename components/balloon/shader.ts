import { HALF, LENS_D, LENS_R, PX } from './physics';

const f = (n: number) => n.toFixed(5);

export const vertexShader = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/**
 * The whole picture, ray traced per pixel: the balloon is a signed distance field (the letter from
 * physics.ts plus the creases foil gets when inflated, its crimped seam and soft dents), lit only by
 * what it reflects. Reflections are traced too: back into the balloon itself (stem in bowl), then
 * out into a photo studio built analytically (a paper sweep in a dark room with softboxes), where the
 * balloon's own soft shadows and contact darkening fall on the paper.
 *
 * Quality comes from defines: STEPS (primary march), SELF (steps for self-reflection, if any),
 * SHADOW (steps per shadow ray).
 */
export const fragmentShader = /* glsl */ `
uniform vec2 uRes;
uniform vec3 uCam;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uFwd;
uniform float uTan;
uniform mat4 uInv;    // world → letter
uniform float uScale; // letter-frame distances × this ≤ world distances (the squash)
uniform vec4 uBound;  // world bounding sphere
uniform float uTime;

#define PI 3.14159265
#define PX ${f(PX)}
#define HALF ${f(HALF)}
#define LENS_R ${f(LENS_R)}
#define LENS_D ${f(LENS_D)}
#define SEAM 0.022

// The studio. Paper floor curving up into the back wall (radius RC), black walls and ceiling.
#define ZB -6.0
#define RC 3.0
#define XW 10.0
#define YC 9.0
#define ZF 16.0
const vec3 PAPER = vec3(0.5, 0.68, 1.0);    // light grey-blue paper (albedo × extra exposure); Balloon.tsx's page colour matches it
const vec3 FOIL = vec3(0.004, 0.04, 0.26);  // aluminium under a dark blue lacquer
// Softboxes: a big key overhead, two strips behind the camera, one on each side.
const vec3 KEY = vec3(0.0, YC, 1.0);
const vec2 KEY_H = vec2(3.0, 2.2);
const vec3 FL = vec3(-3.4, 3.8, ZF);
const vec3 FR = vec3(3.6, 3.8, ZF);
const vec2 F_H = vec2(0.9, 3.0);
const vec3 SL = vec3(-XW, 3.4, 0.5);
const vec3 SR = vec3(XW, 3.4, -1.0);
const vec2 S_H = vec2(1.6, 3.2);
#define KEY_L 6.0
#define FL_L 5.0
#define FR_L 3.5
#define SL_L 4.5
#define SR_L 2.5
#define CARD_L 0.9
const vec3 WALL = vec3(0.1, 0.1, 0.11);     // grey walls: light enough to stay cheerful, dark enough to give the foil depth
const vec3 CEIL = vec3(0.55, 0.52, 0.48);   // warm white ceiling
const vec3 GEL_L = vec3(1.0, 0.8, 0.35);    // side softboxes gelled sunny yellow
const vec3 GEL_R = vec3(0.4, 0.9, 1.0);     // and sky cyan

// The cross-section near the seam: two arcs of foil meeting there. p = (through the thickness, how far short of full height).
float lens(vec2 p) {
  p = abs(p);
  return (p.y - HALF) * LENS_D > p.x * HALF ? length(p - vec2(0.0, HALF)) : length(p + vec2(LENS_D, 0.0)) - LENS_R;
}

float box(vec2 p, vec2 c, vec2 h, float r) {
  vec2 q = abs(p - c) - h + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// The flat outline: the "p" of the pegpeg.net logo, in its pixels. Keep in step with outline() in physics.ts.
float outline(vec2 p) {
  p /= PX;
  float stem = box(p, vec2(-9.5, -4.0), vec2(6.5, 18.5), 5.0);
  float bowl = box(p, vec2(2.0, -0.5), vec2(12.0, 15.0), p.x > 2.0 ? (p.y > -0.5 ? 6.0 : 7.0) : 0.0);
  float counter = box(p, vec2(-1.0, 0.0), vec2(2.0, 9.5), 1.5);
  float notch = min(length(p - vec2(-1.5, 15.3)), length(p - vec2(-1.5, -16.3))) - 2.2;
  return max(max(min(stem, bowl), -counter), -notch) * PX;
}

// The flat outline, inflated: full height from HALF in, falling to the seam along the lens.
float letterBase(vec3 p) {
  return lens(vec2(p.z, max(HALF + outline(p.xy), 0.0)));
}

float hash(float n) {
  return fract(sin(n * 127.1) * 43758.5453);
}

// Foil can't stretch, so near the seam it gathers into folds: uneven in spacing, height and how far in
// they run, a little slanted. u runs along the stroke, e across it (1 at the seam), side picks the sheet.
float creases(float u, float e, float side) {
  const float W = 0.055;
  float c = floor(u / W);
  float sum = 0.0;
  for (int i = -1; i <= 1; i++) {
    float id = c + float(i) + side * 71.0;
    float h1 = hash(id);
    float h2 = hash(id + 13.7);
    float h3 = hash(id + 31.1);
    float at = (c + float(i) + 0.1 + 0.8 * h1) * W + (1.0 - e) * (h2 - 0.5) * 0.12;
    float b = max(1.0 - abs(u - at) / (0.012 + 0.012 * h3), 0.0);
    // Most folds are short and shallow; now and then one runs well in.
    float reach = h2 * h2 * 0.55;
    sum += h3 * h3 * b * b * smoothstep(0.78 - reach, 1.0, e);
  }
  return 0.006 * sum;
}

float letter(vec3 p) {
  float o = outline(p.xy);
  float s = max(HALF + o, 0.0);
  float d = lens(vec2(p.z, s));
  if (d > 0.06) return d - 0.025; // far away: a safe bound, without the detail
  // Along the nearest stretch of seam: position projected on the outline's tangent.
  const vec2 e = vec2(0.002, 0.0);
  vec2 g = normalize(vec2(outline(p.xy + e.xy) - outline(p.xy - e.xy), outline(p.xy + e.yx) - outline(p.xy - e.yx)) + 1e-6);
  float u = dot(p.xy, vec2(-g.y, g.x));
  d -= creases(u, s / HALF, p.z > 0.0 ? 1.0 : -1.0);
  // Nothing inflated is perfectly smooth.
  d += 0.0035 * (sin(p.x * 7.1 + sin(p.y * 5.3)) * sin(p.y * 6.7 + p.z * 9.0) + 0.5 * sin(p.z * 11.0 + p.x * 4.0 + p.y * 3.0));
  // The seam: both sheets pressed flat and crimped, just outside the inflated part.
  float seam = max(abs(p.z) - 0.0025 - 0.0004 * sin(u * 320.0), o - SEAM);
  return min(d, seam);
}

vec3 letterNormal(vec3 o) {
  const vec2 k = vec2(1.0, -1.0);
  const float h = 0.001;
  return k.xyy * letter(o + k.xyy * h) + k.yyx * letter(o + k.yyx * h) + k.yxy * letter(o + k.yxy * h) + k.xxx * letter(o + k.xxx * h);
}

vec3 worldNormal(vec3 p) {
  return normalize(transpose(mat3(uInv)) * letterNormal((uInv * vec4(p, 1.0)).xyz));
}

vec2 sphere(vec3 ro, vec3 rd, vec4 s) {
  vec3 oc = ro - s.xyz;
  float b = dot(oc, rd);
  float h = b * b - dot(oc, oc) + s.w * s.w;
  if (h < 0.0) return vec2(-1.0);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

// Distance along a world ray to the balloon, or -1.
float march(vec3 ro, vec3 rd, float t, float tmax, int steps) {
  vec3 o = (uInv * vec4(ro, 1.0)).xyz;
  vec3 d = mat3(uInv) * rd;
  for (int i = 0; i < 160; i++) {
    if (i >= steps || t > tmax) break;
    float h = letter(o + d * t) * uScale;
    if (h < 0.0006 + 0.0003 * t) return t;
    t += h * 0.85;
  }
  return -1.0;
}

// Soft shadow of the balloon toward a light; k sets how soft (big lights, soft shadows).
float shadow(vec3 ro, vec3 rd, float k, int steps) {
  vec2 b = sphere(ro, rd, vec4(uBound.xyz, uBound.w + 0.5));
  if (b.y < 0.0) return 1.0;
  vec3 o = (uInv * vec4(ro, 1.0)).xyz;
  vec3 d = mat3(uInv) * rd;
  float res = 1.0;
  float t = max(b.x, 0.02);
  for (int i = 0; i < 64; i++) {
    if (i >= steps || t > b.y) break;
    float h = letterBase(o + d * t) * uScale;
    res = min(res, k * h / t);
    if (res < 0.002) break;
    t += clamp(h, 0.02, 0.3);
  }
  res = clamp(res, 0.0, 1.0);
  return res * res * (3.0 - 2.0 * res);
}

// How much the balloon crowds the light reaching p (darkens the paper right under it).
float occlusion(vec3 p, vec3 n) {
  vec3 o = (uInv * vec4(p, 1.0)).xyz;
  vec3 dn = mat3(uInv) * n;
  float occ = 0.0;
  float w = 1.0;
  for (int i = 1; i <= 5; i++) {
    float h = 0.12 * float(i);
    occ += max(h - letterBase(o + dn * h) * uScale, 0.0) * w;
    w *= 0.65;
  }
  return clamp(1.0 - 1.1 * occ, 0.0, 1.0);
}

// Light from a softbox (centre c, facing nl, area a) on a matte surface at p facing n.
float softbox(vec3 p, vec3 n, vec3 c, vec3 nl, float a) {
  vec3 l = c - p;
  float d2 = dot(l, l);
  l *= inversesqrt(d2);
  return a * max(dot(n, l), 0.0) * max(dot(nl, -l), 0.0) / (PI * d2 + a);
}

vec3 paper(vec3 p, vec3 n, bool primary) {
  float sk = 1.0;
  float sf = 1.0;
  float ao = 1.0;
  if (distance(p, uBound.xyz) < uBound.w + 4.0) {
    sk = shadow(p + n * 0.003, normalize(KEY - p), 9.0, primary ? SHADOW : SHADOW / 3);
    sf = shadow(p + n * 0.003, normalize(vec3(0.0, 3.8, ZF) - p), 14.0, primary ? SHADOW : SHADOW / 3);
    ao = occlusion(p, n);
  }
  float key = KEY_L * softbox(p, n, KEY, vec3(0.0, -1.0, 0.0), 4.0 * KEY_H.x * KEY_H.y);
  float front = (FL_L * softbox(p, n, FL, vec3(0.0, 0.0, -1.0), 4.0 * F_H.x * F_H.y)
              + FR_L * softbox(p, n, FR, vec3(0.0, 0.0, -1.0), 4.0 * F_H.x * F_H.y)
              + CARD_L * softbox(p, n, vec3(0.0, 3.5, ZF), vec3(0.0, 0.0, -1.0), 91.0));
  vec3 sides = GEL_L * SL_L * softbox(p, n, SL, vec3(1.0, 0.0, 0.0), 4.0 * S_H.x * S_H.y)
             + GEL_R * SR_L * softbox(p, n, SR, vec3(-1.0, 0.0, 0.0), 4.0 * S_H.x * S_H.y);
  float bounce = 0.16; // light thrown back by the paper itself
  return PAPER * (key * sk + front * sf + sides * mix(1.0, ao, 0.5) + bounce * ao) * mix(0.55, 1.0, ao);
}

float panel(vec2 q, vec2 h, float soft) {
  vec2 d = abs(q) - h;
  vec2 r = q / h;
  return (1.0 - smoothstep(-soft, soft, max(d.x, d.y))) * (1.0 - 0.2 * dot(r, r));
}

// What a ray sees in the studio. rough widens the reflection of the softboxes' edges.
vec3 room(vec3 ro, vec3 rd, float rough, bool primary) {
  float t = 1e6;
  int id = 0;
  vec3 n = vec3(0.0);
  if (rd.y < 0.0) {
    float tt = -ro.y / rd.y;
    if (ro.z + rd.z * tt >= ZB + RC) { t = tt; id = 1; n = vec3(0.0, 1.0, 0.0); }
  }
  if (rd.z < 0.0) {
    float tt = (ZB - ro.z) / rd.z;
    if (ro.y + rd.y * tt >= RC && tt < t) { t = tt; id = 1; n = vec3(0.0, 0.0, 1.0); }
  }
  {
    // The sweep: the inside of a cylinder along x.
    vec2 o = ro.yz - vec2(RC, ZB + RC);
    vec2 d = rd.yz;
    float a = dot(d, d);
    float b = dot(o, d);
    float h = b * b - a * (dot(o, o) - RC * RC);
    if (a > 1e-7 && h > 0.0) {
      float tt = (-b + sqrt(h)) / a;
      vec3 p = ro + rd * tt;
      if (tt > 0.0 && tt < t && p.y < RC && p.z < ZB + RC) { t = tt; id = 1; n = vec3(0.0, normalize(vec2(RC, ZB + RC) - p.yz)); }
    }
  }
  if (rd.y > 0.0) {
    float tt = (YC - ro.y) / rd.y;
    if (tt < t) { t = tt; id = 2; }
  }
  if (abs(rd.x) > 1e-5) {
    float tt = (sign(rd.x) * XW - ro.x) / rd.x;
    if (tt < t) { t = tt; id = 3; }
  }
  if (rd.z > 0.0) {
    float tt = (ZF - ro.z) / rd.z;
    if (tt < t) { t = tt; id = 4; }
  }
  vec3 p = ro + rd * t;
  if (id == 1) return paper(p, n, primary);
  float soft = 0.03 + rough * t;
  vec3 c = id == 2 ? CEIL : WALL;
  if (id == 2) c += KEY_L * panel(p.xz - KEY.xz, KEY_H, soft);
  else if (id == 3) c += p.x < 0.0 ? GEL_L * SL_L * panel(p.zy - SL.zy, S_H, soft) : GEL_R * SR_L * panel(p.zy - SR.zy, S_H, soft);
  else if (id == 4) {
    c += CARD_L * panel(p.xy - vec2(0.0, 3.5), vec2(6.5, 3.5), soft * 3.0 + 0.3);
    c += FL_L * panel(p.xy - FL.xy, F_H, soft) + FR_L * panel(p.xy - FR.xy, F_H, soft);
  }
  return c;
}

// Reflectance of lacquered aluminium foil at an angle (cos). The lacquer is a thin film, so its
// colour slides a little with the angle: a hint of rainbow sheen toward the edges.
vec3 fresnel(float c) {
  float f5 = pow(1.0 - c, 5.0);
  float lacquer = 0.04 + 0.96 * f5;
  vec3 film = 0.5 + 0.5 * cos(6.2832 * (c * 1.3 + vec3(0.0, 0.33, 0.67)));
  vec3 tint = mix(FOIL, film, 0.12 * (1.0 - c));
  return lacquer + (1.0 - lacquer) * (tint + (1.0 - tint) * f5);
}

vec3 foil(vec3 p, vec3 n, vec3 rd, float rough) {
  vec3 r = reflect(rd, n);
  vec3 F = fresnel(clamp(dot(n, -rd), 0.0, 1.0));
  vec3 o = p + n * 0.003;
#ifdef SELF
  vec2 b = sphere(o, r, uBound);
  float t = b.y > 0.0 ? march(o, r, 0.0, b.y, SELF) : -1.0;
  if (t > 0.0) {
    vec3 p2 = o + r * t;
    vec3 n2 = worldNormal(p2);
    return F * fresnel(clamp(dot(n2, -r), 0.0, 1.0)) * room(p2 + n2 * 0.003, reflect(r, n2), rough + 0.03, false);
  }
#endif
  return F * room(o, r, rough, false);
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes * 2.0 - 1.0;
  vec3 rd = normalize(uFwd + uRight * (uv.x * uTan * uRes.x / uRes.y) + uUp * (uv.y * uTan));
  vec3 col;
  vec2 b = sphere(uCam, rd, uBound);
  float t = b.y > 0.0 ? march(uCam, rd, max(b.x, 0.0), b.y, STEPS) : -1.0;
  if (t > 0.0) {
    vec3 p = uCam + rd * t;
    vec3 o = (uInv * vec4(p, 1.0)).xyz;
    vec3 n = normalize(transpose(mat3(uInv)) * letterNormal(o));
    // The flat crimped seam is duller than the inflated foil.
    col = foil(p, n, rd, outline(o.xy) > -0.003 ? 0.12 : 0.05);
  } else {
    col = room(uCam, rd, 0.0, true);
  }
  col = aces(col * 1.35);
  col *= 1.0 - 0.16 * dot(uv * vec2(0.7, 1.0), uv * vec2(0.7, 1.0)); // the lens darkens its corners
  col = pow(col, vec3(1.0 / 2.2));
  col += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;
