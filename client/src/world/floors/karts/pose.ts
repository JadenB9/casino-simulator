// How a body sits in a kart (gestures.ts has the format): low, leaning back, the knees up either
// side of the wheel, a hand on each side of its rim that goes round with it, the head up and turned
// into the corner.

import * as THREE from 'three';
import type { Pose, Vec } from '../../gestures.ts';
import type { Person } from '../../characters.ts';
import { SEAT, WHEEL_AT } from './kart.ts';

const SIN = Math.sin(WHEEL_AT.lean);
const COS = Math.cos(WHEEL_AT.lean);
/** Which way a fist on the rim points, and how far its middle is from the wrist. */
const FINGERS: Vec = [0.3, 0.18, 0.937];
const FIST = 0.082;

/** One driver's pose, its numbers moved in place from frame to frame. */
export class AtTheWheel {
  private readonly right: Vec = [0, 0, 0];
  private readonly left: Vec = [0, 0, 0];
  private readonly torso: Vec = [-0.02, 0, 0];
  private readonly head: Vec = [0.14, 0, 0];
  readonly pose: Pose;

  constructor() {
    this.pose = {
      bodyAt: [0, SEAT.y + 0.1, SEAT.z + 0.01],
      hips: [-0.2, 0, 0],
      torso: this.torso,
      head: this.head,
      handR: { place: this.right, elbow: [-0.75, -0.75, -0.2], palm: [0.9, -0.3, -0.25], fingers: FINGERS, fist: 0.85 },
      handL: { place: this.left, elbow: [-0.75, -0.75, -0.2], palm: [0.9, -0.3, -0.25], fingers: FINGERS, fist: 0.85 },
      footR: { at: [-0.17, 0.15, 0.5], toe: 0.1, knee: [-0.35, 1, 0.2], free: 1 },
      footL: { at: [-0.17, 0.15, 0.5], toe: 0.1, knee: [-0.35, 1, 0.2], free: 1 },
      legs: 1,
    };
    this.turn(0, 0);
  }

  /** The front wheels' angle (+ to the left), and how hard it corners (m/s², + pushing the body to the left). */
  turn(steer: number, side: number): Pose {
    const a = Math.max(-1.15, Math.min(1.15, steer * 2.3));
    const c = Math.cos(a) * (WHEEL_AT.r + 0.012);
    const s = Math.sin(a) * (WHEEL_AT.r + 0.012);
    // the rim's left point is at +c across and s down the wheel's face; the wrist a fist's length short of it
    const put = (v: Vec, x: number, along: number) => {
      v[0] = x - FINGERS[0]! * FIST;
      v[1] = WHEEL_AT.y + along * SIN - FINGERS[1]! * FIST;
      v[2] = WHEEL_AT.z + along * COS - FINGERS[2]! * FIST;
    };
    // (both are given as a right hand's: the left one's x is mirrored for it)
    put(this.right, -c, s);
    put(this.left, -c, -s);
    const lean = Math.max(-0.16, Math.min(0.16, side * 0.011));
    this.torso[2] = -lean;
    this.head[1] = Math.max(-0.5, Math.min(0.5, steer * 0.9));
    this.head[2] = lean * 0.8;
    return this.pose;
  }
}

/** Where a body's head is, for the helmet on it. */
export class Helmeted {
  private head: THREE.Object3D | null = null;
  private at = -1e9;
  /** The head bone's turn as the body was modelled, undone; and how big the body is. */
  private readonly rest = new THREE.Quaternion();
  private size = 1;
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly up = new THREE.Vector3();

  private find(body: Person): void {
    this.head = body.root.getObjectByName('Head') ?? null;
    if (!this.head) return;
    body.root.traverse((o) => {
      const bones = (o as THREE.SkinnedMesh).isSkinnedMesh ? (o as THREE.SkinnedMesh).skeleton : null;
      const i = bones ? bones.bones.indexOf(this.head as THREE.Bone) : -1;
      if (i >= 0) bones!.boneInverses[i]!.decompose(this.p, this.rest, this.s);
    });
    const crown = body.part('crown', this.up);
    if (crown) this.size = body.root.localToWorld(crown).distanceTo(this.head.getWorldPosition(this.p)) / Math.hypot(0.15, 0.03);
  }

  /** The helmet's matrix in the world, or null while there's no head to put it on. */
  matrix(body: Person, now: number, out: THREE.Matrix4): THREE.Matrix4 | null {
    // (an outfit that changes brings a new head: look again now and then)
    if (!this.head || now - this.at > 1000) {
      this.find(body);
      this.at = now;
    }
    if (!this.head) return null;
    this.head.updateWorldMatrix(true, false);
    this.head.matrixWorld.decompose(this.p, this.q, this.s);
    this.q.multiply(this.rest);
    this.up.set(0, 0.1, 0.022).multiplyScalar(this.size).applyQuaternion(this.q);
    return out.compose(this.p.add(this.up), this.q, this.s.setScalar(this.size * 1.06));
  }
}
