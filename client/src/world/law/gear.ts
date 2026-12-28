// What the law carries: a guard's peaked cap and shoulder radio, the pit boss's earpiece and
// tablet. Each piece is a few turned and boxed shapes merged into one vertex-coloured mesh and hung
// on a bone of the character once its model has loaded, placed in the character's own frame (x to
// its left, y up, z forward), so it rides the head or the chest or the hand from then on. All of it
// shares one material (one per quality).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Person } from '../characters.ts';
import { capFrame } from '../wearables.ts';

const shared: { low?: THREE.Material; high?: THREE.Material } = {};

function material(high: boolean): THREE.Material {
  if (!high) return (shared.low ??= new THREE.MeshLambertMaterial({ vertexColors: true, name: 'law-gear' }));
  return (shared.high ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, name: 'law-gear' }));
}

/** A geometry painted one colour (vertex colours), for merging. */
function paint(g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  if (geo !== g) g.dispose();
  geo.deleteAttribute('uv');
  const c = new THREE.Color(hex);
  const n = geo.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number, hex: string): THREE.BufferGeometry {
  return paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
}

function merged(parts: THREE.BufferGeometry[]): THREE.Mesh {
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, material(false));
  m.frustumCulled = false;
  m.castShadow = true;
  return m;
}

/** How far across the guards' cap is at its band (its radius), before it is sized to a head. */
const CAP_BAND = 0.1;

/**
 * A security guard's peaked cap: a navy crown wider than its band and higher at the front, piped
 * round the edge, a glossy black peak curving down over the brow and a brass badge. Its band's
 * lower edge is at 0, its middle over the origin.
 */
export function guardCap(): THREE.Mesh {
  const turned = (pts: [number, number][], hex: string) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40);
  const b = CAP_BAND;
  /** The crown stands up at the front and falls away behind. */
  const lifted = (g: THREE.BufferGeometry) => {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const k = Math.max(0, (y - 0.034) / 0.05);
      p.setY(i, y + k * (0.012 + 0.016 * (p.getZ(i) / b)));
      p.setZ(i, p.getZ(i) + k * 0.004);
    }
    g.computeVertexNormals();
    return g;
  };
  const crown = paint(lifted(turned([[b + 0.002, 0.034], [b + 0.012, 0.045], [b + 0.027, 0.064], [b + 0.031, 0.072], [b + 0.027, 0.078], [b + 0.01, 0.082], [b - 0.03, 0.083], [0.0005, 0.081]], '')), '#1a2236');
  const piping = paint(lifted(new THREE.TorusGeometry(b + 0.0305, 0.0022, 6, 48).rotateX(Math.PI / 2).translate(0, 0.0725, 0)), '#0c1120');
  const band = paint(turned([[b - 0.004, 0], [b + 0.002, 0.0005], [b + 0.003, 0.004], [b + 0.003, 0.032], [b + 0.001, 0.036]], ''), '#0b0d13');
  // the peak: a crescent out from the band, bent down at the sides and away to the front
  const N = 28;
  const W = 5;
  const pos: number[] = [];
  const index: number[] = [];
  for (const under of [0, 1]) {
    for (let i = 0; i <= N; i++) {
      const a = (i / N - 0.5) * 2.5;
      const reach = 0.052 * Math.cos((a / 1.25) * (Math.PI / 2)) ** 0.7;
      for (let j = 0; j <= W; j++) {
        const t = j / W;
        const r = b - 0.001 + (Number.isFinite(reach) ? reach : 0) * t;
        pos.push(Math.sin(a) * r, 0.007 - 0.02 * t - 0.012 * t * t - 0.012 * Math.sin(a) ** 2 - under * 0.0025, Math.cos(a) * r);
      }
    }
  }
  const row = W + 1;
  for (const under of [0, 1]) {
    const o = under * (N + 1) * row;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < W; j++) {
        const q = [o + i * row + j, o + i * row + j + 1, o + (i + 1) * row + j + 1, o + (i + 1) * row + j] as const;
        if (under) index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
        else index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      }
      // the edge between the two faces
      const e = i * row + W;
      const u = e + (N + 1) * row;
      index.push(e, u, e + row, u, u + row, e + row);
    }
  }
  const peak = new THREE.BufferGeometry();
  peak.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  peak.setIndex(index);
  peak.computeVertexNormals();
  // the badge: a brass shield on the front of the crown, and the cord over the peak
  const badge = paint(new THREE.CylinderGeometry(0.015, 0.008, 0.028, 6, 1).scale(1, 1, 0.28).rotateX(0.32).translate(0, 0.053, b + 0.019), '#c29a45');
  const cord = paint(new THREE.TorusGeometry(b + 0.0045, 0.0022, 6, 32, 2.3).rotateZ(Math.PI / 2 - 1.15).rotateX(Math.PI / 2).translate(0, 0.009, 0), '#b08a3c');
  return merged([crown, piping, band, paint(peak, '#060607'), badge, cord]);
}

/** A radio clipped to the chest, its stubby aerial up by the shoulder. */
export function radio(): THREE.Mesh {
  return merged([box(0.052, 0.085, 0.028, 0, 0, 0, '#141416'), box(0.012, 0.055, 0.012, 0.012, 0.068, 0, '#0b0b0c'), box(0.03, 0.012, 0.004, 0, 0.02, 0.016, '#4a5260')]);
}

/** An earpiece: a bud in the ear and its clear coil curling down behind to the collar. */
export function earpiece(): THREE.Mesh {
  const parts = [paint(new THREE.SphereGeometry(0.012, 8, 6), '#1c1c1c')];
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const k = i / 24;
    pts.push(new THREE.Vector3(-0.004 * k, -0.02 - 0.15 * k, -0.02 - 0.035 * Math.sin(k * Math.PI)));
  }
  parts.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.0035, 5), '#d8d4c8'));
  return merged(parts);
}

/** A tablet in a black rubber case, carried screen-in at the side. */
export function tablet(): THREE.Mesh {
  return merged([box(0.012, 0.29, 0.21, 0, 0, 0, '#101012'), box(0.002, 0.25, 0.17, -0.007, 0, 0, '#1e3a52')]);
}

const _root = new THREE.Matrix4();
const _bone = new THREE.Matrix4();
const _want = new THREE.Matrix4();
const _v = new THREE.Vector3();

/** Hangs a piece on its person; to call each frame (it does nothing while the piece is on their current model). */
export type Hang = () => void;

/** `put` once per model: a change of quality gives a person new bones. */
function hanger(person: Person, piece: THREE.Mesh, put: () => boolean): Hang {
  let on: unknown = null;
  piece.matrixAutoUpdate = false;
  return () => {
    const tpl = person.model3d;
    if (!tpl || tpl === on) return;
    if (!put()) return;
    on = tpl;
    piece.material = material(tpl.quality === 'high');
  };
}

const boneOf = (person: Person, bone: string) => person.root.getObjectByName(bone) ?? person.root.getObjectByName(bone.replace('.', ''));

/**
 * `piece` on bone `bone` of `person`: at `place` (given the bone's own position, both in the
 * character's frame as they stand when it's hung), turned by `turn` (character frame).
 */
export function hangOn(person: Person, bone: string, piece: THREE.Mesh, place: (at: THREE.Vector3) => THREE.Vector3, turn = new THREE.Euler()): Hang {
  return hanger(person, piece, () => {
    const b = boneOf(person, bone);
    if (!b) return false;
    person.root.updateMatrixWorld(true);
    _root.copy(person.root.matrixWorld);
    const inv = _root.clone().invert();
    const at = b.getWorldPosition(_v).applyMatrix4(inv);
    const p = place(at.clone());
    _want.compose(p, new THREE.Quaternion().setFromEuler(turn), new THREE.Vector3(1, 1, 1));
    _want.premultiply(_root);
    _bone.copy(b.matrixWorld).invert();
    piece.matrix.multiplyMatrices(_bone, _want);
    b.add(piece);
    piece.updateMatrixWorld(true);
    return true;
  });
}

/** A cap on `person`'s head, sized to go round it. */
export function wearCap(person: Person, cap: THREE.Mesh): Hang {
  return hanger(person, cap, () => {
    const tpl = person.model3d!;
    const body = person.root.getObjectByName('body') as THREE.SkinnedMesh | undefined;
    const head = boneOf(person, 'Head');
    const frame = capFrame(tpl, person.currentLook.body === 'f', CAP_BAND);
    const i = body?.skeleton?.bones.indexOf(head as THREE.Bone) ?? -1;
    if (!head || !frame || i < 0) return false;
    cap.matrix.multiplyMatrices(body!.skeleton.boneInverses[i]!, body!.bindMatrix).multiply(frame);
    head.add(cap);
    cap.updateMatrixWorld(true);
    return true;
  });
}
