// The rig every person shares: the game's bone names on the Rocketbox (3ds Max Biped) skeleton.
//
// The game's posing (world/characters.ts, wearables.ts, consumables/pose.ts) was written for a rig
// whose bones run along their own +y, whose legs hang from Body rather than from the hips, and
// whose feet are targets of their own under Root. The Rocketbox men all share one skeleton and the
// women another, so each sex gets one rig built that way: same joints, the game's names and axes.

import { THREE } from './fbx.mjs';

/** Game bone, its parent, and the Biped bone whose joint and turn it takes. */
export const BONES = [
  ['Root', null, null],
  ['Body', 'Root', 'Bip01_Pelvis'],
  ['Hips', 'Body', 'Bip01_Pelvis'],
  ['Abdomen', 'Hips', 'Bip01_Spine'],
  ['Torso', 'Abdomen', 'Bip01_Spine1'],
  ['Chest', 'Torso', 'Bip01_Spine2'],
  ['Neck', 'Chest', 'Bip01_Neck'],
  ['Head', 'Neck', 'Bip01_Head'],
  ['Eye.L', 'Head', 'Bip01_LEye'],
  ['Eye.R', 'Head', 'Bip01_REye'],
  ['Lid.L', 'Head', 'Bip01_LEye'],
  ['Lid.R', 'Head', 'Bip01_REye'],
  ...['L', 'R'].flatMap((s) => [
    [`Shoulder.${s}`, 'Chest', `Bip01_${s}_Clavicle`],
    [`UpperArm.${s}`, `Shoulder.${s}`, `Bip01_${s}_UpperArm`],
    [`LowerArm.${s}`, `UpperArm.${s}`, `Bip01_${s}_Forearm`],
    [`Wrist.${s}`, `LowerArm.${s}`, `Bip01_${s}_Hand`],
    ...[['Index', 1], ['Middle', 2], ['Ring', 3], ['Pinky', 4]].flatMap(([f, i]) => [
      [`${f}2.${s}`, `Wrist.${s}`, `Bip01_${s}_Finger${i}`],
      [`${f}3.${s}`, `${f}2.${s}`, `Bip01_${s}_Finger${i}1`],
      [`${f}4.${s}`, `${f}3.${s}`, `Bip01_${s}_Finger${i}2`],
    ]),
    [`Thumb1.${s}`, `Wrist.${s}`, `Bip01_${s}_Finger0`],
    [`Thumb2.${s}`, `Thumb1.${s}`, `Bip01_${s}_Finger01`],
    [`Thumb3.${s}`, `Thumb2.${s}`, `Bip01_${s}_Finger02`],
  ]),
  ...['L', 'R'].flatMap((s) => [
    [`UpperLeg.${s}`, 'Body', `Bip01_${s}_Thigh`],
    [`LowerLeg.${s}`, `UpperLeg.${s}`, `Bip01_${s}_Calf`],
  ]),
  ...['L', 'R'].flatMap((s) => [
    [`Foot.${s}`, 'Root', `Bip01_${s}_Foot`],
    [`Toe.${s}`, `Foot.${s}`, `Bip01_${s}_Toe0`],
  ]),
].map(([name, parent, from], index) => ({ name, parent, from, index }));

export const INDEX = new Map(BONES.map((b) => [b.name, b.index]));

/**
 * From a Biped bone's own axes (x along the bone) to the game's (y along it). A foot and its toes
 * already run toes-ward along y; the head's small bones keep the character's axes.
 */
const ALONG = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)));
const SMALL = /^(Eye|Lid)/;
const FOOT = /^(Foot|Toe)/;

/** Which game bone a vertex of each Biped bone follows (the face's small bones go with the head). */
export function boneFor(biped) {
  const own = BONES.find((b) => b.from === biped && b.name !== 'Hips' && !b.name.startsWith('Lid'));
  if (biped === 'Bip01_Pelvis' || biped === 'Bip01') return INDEX.get('Hips');
  if (biped === 'Bip01_LEyeBlinkTop') return INDEX.get('Lid.L');
  if (biped === 'Bip01_REyeBlinkTop') return INDEX.get('Lid.R');
  if (own) return own.index;
  if (/Head|Brow|Eye|[Ll]ip|Mouth|Caninus|Cheek|Nose|Masseter|Jaw|Tongue/.test(biped)) return INDEX.get('Head');
  return INDEX.get('Hips');
}

/** Every game bone's world matrix (metres) for a Biped skeleton as it is posed now. */
export function gamePose(root) {
  const out = [];
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const headQ = new THREE.Quaternion();
  for (const b of BONES) {
    if (!b.from) {
      out.push({ p: new THREE.Vector3(), q: new THREE.Quaternion() });
      continue;
    }
    const o = root.getObjectByName(b.from);
    if (!o) throw new Error(`no ${b.from}`);
    o.matrixWorld.decompose(p, q, s);
    const turn = SMALL.test(b.name) ? headQ.clone() : FOOT.test(b.name) ? q.clone() : q.clone().multiply(ALONG);
    if (b.name === 'Head') headQ.copy(turn);
    if (b.name === 'Toe.L' || b.name === 'Toe.R') turn.copy(q).multiply(ALONG);
    out.push({ p: p.clone().multiplyScalar(0.01), q: turn });
  }
  return out;
}

/** World poses as local ones (each bone in its parent's frame). */
export function toLocal(world) {
  return BONES.map((b, i) => {
    if (!b.parent) return { p: world[i].p.clone(), q: world[i].q.clone() };
    const up = world[INDEX.get(b.parent)];
    const inv = up.q.clone().invert();
    return { p: world[i].p.clone().sub(up.p).applyQuaternion(inv), q: inv.multiply(world[i].q) };
  });
}

/** Local poses back to world ones. */
export function toWorld(local) {
  const out = [];
  BONES.forEach((b, i) => {
    if (!b.parent) out.push({ p: local[i].p.clone(), q: local[i].q.clone() });
    else {
      const up = out[INDEX.get(b.parent)];
      out.push({ p: local[i].p.clone().applyQuaternion(up.q).add(up.p), q: up.q.clone().multiply(local[i].q) });
    }
  });
  return out;
}
