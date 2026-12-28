// The furniture that stands where the plan puts it: the chairs and stools at every table seat, the
// lounges' club and tub chairs, the online desks' gaming chairs, benches, the pit's round banquette, the bar's high-tops, side
// tables, the boutique's display cases and mannequin plinths, the yard's crates, barrels, pallets,
// scrap and workbench, and the host stands. The shapes are the furniture packs' (pieces.ts, built
// by scripts/assets-furniture.mjs to furniture-spec.ts's sizes, the same numbers the floor plan
// checks and the seats are measured on): a kind is a handful of parts, one per material, and every
// piece of that kind an instance, so a kind costs a draw call per part however many stand on the
// floor. Pieces in rooms nobody can see are left out of the instances (setRooms), and the chair
// you're sitting in can be hidden (hideChair).

import * as THREE from 'three';
import type { Mats } from './materials.ts';
import { BUILT_IN, type ChairKind } from './furniture-spec.ts';
import type { FloorPlan } from './layout.ts';
import type { FurnitureKind } from './rooms.ts';
import { piece, pieceMat, type PiecePart } from './pieces.ts';
import type { Quality } from '../render/engine3d.ts';

type Kind = ChairKind | FurnitureKind | 'gaming-chair';

/** The seat height each chair kind's geometry is built for; instances are scaled to their own. */
const BUILT_TOP: Record<ChairKind | 'gaming-chair', number> = { chair: 0.58, plush: 0.55, stool: 0.62, 'velvet-stool': 0.62, folding: 0.48, 'parlour-stool': 0.6, 'gaming-chair': 0.515 };

interface Inst {
  matrix: THREE.Matrix4;
  room: string;
  /** For a table's chair: which, so the one you sit in can be hidden. */
  key?: string;
  /** The colour of its bands (the gaming chairs' `trim`). */
  trim?: THREE.Color;
}

export class Furniture {
  readonly group = new THREE.Group();
  private readonly kinds = new Map<Kind, { meshes: THREE.InstancedMesh[]; parts: PiecePart[]; list: Inst[] }>();
  private quality: Quality;
  private visible: Set<string> | null = null;
  private readonly hidden = new Set<string>();

  constructor(plan: FloorPlan, private readonly mats: Mats) {
    this.group.name = 'furniture';
    this.quality = mats.quality;
    const lists = new Map<Kind, Inst[]>();
    const push = (kind: Kind, inst: Inst) => lists.set(kind, [...(lists.get(kind) ?? []), inst]);
    const place = (x: number, z: number, yaw: number, sy = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new THREE.Vector3(1, sy, 1));
    for (const c of plan.chairs) {
      // a chair faces its table; its geometry faces +z, the sitter's way
      push(c.kind, { matrix: place(c.x, c.z, c.yaw, c.top / BUILT_TOP[c.kind]), room: c.room, key: `${c.station}:${c.slot}` });
    }
    for (const s of plan.stations) {
      const seat = BUILT_IN[s.game];
      if (!seat) continue;
      const [x, z] = [s.x + Math.sin(s.yaw) * seat.z, s.z + Math.cos(s.yaw) * seat.z];
      push(seat.kind, { matrix: place(x, z, s.yaw + seat.turn, seat.top / BUILT_TOP[seat.kind]), room: s.room, trim: seat.trim ? new THREE.Color(seat.trim).lerp(DARK, 0.35) : undefined });
    }
    for (const f of plan.furniture) {
      if (LOOSE.has(f.kind)) continue;
      push(f.kind, { matrix: place(f.x, f.z, f.yaw), room: f.room });
    }
    for (const [kind, list] of lists) this.kinds.set(kind, { meshes: [], parts: [], list });
    this.make();
    this.refresh();
  }

  /** The meshes of every kind at the quality in use: one a part, an instance a piece. */
  private make(): void {
    for (const [kind, k] of this.kinds) {
      for (const m of k.meshes.splice(0)) {
        m.removeFromParent();
        m.dispose();
      }
      // (the shapes belong to the pack, shared with whoever else stands one: never disposed here)
      k.parts = piece(PIECE[kind] ?? kind, this.quality) ?? [];
      for (const part of k.parts) {
        const mat = this.mats.get(pieceMat(this.mats, part.mat));
        const mesh = new THREE.InstancedMesh(part.geo, mat, k.list.length);
        mesh.name = `furniture:${kind}:${part.mat}`;
        mesh.castShadow = !mat.transparent;
        mesh.receiveShadow = true;
        k.meshes.push(mesh);
        this.group.add(mesh);
      }
    }
  }

  /** The other quality's shapes (its pack must be in: pieces.ts loadPieces). */
  setQuality(q: Quality): void {
    if (q === this.quality) return;
    this.quality = q;
    this.make();
    this.refresh();
  }

  /** Draw only the pieces in these rooms (null: all of them). */
  setRooms(rooms: Set<string> | null): void {
    this.visible = rooms;
    this.refresh();
  }

  /** Hide the chair at a table's seat (the one you're sitting in), or show it again. */
  hideChair(station: string, slot: number, hide: boolean): void {
    const key = `${station}:${slot}`;
    if (hide === this.hidden.has(key)) return;
    if (hide) this.hidden.add(key);
    else this.hidden.delete(key);
    this.refresh();
  }

  /** Show every chair again. */
  showChairs(): void {
    if (this.hidden.size === 0) return;
    this.hidden.clear();
    this.refresh();
  }

  dispose(): void {
    for (const { meshes } of this.kinds.values()) for (const m of meshes) m.dispose();
    this.group.removeFromParent();
  }

  private refresh(): void {
    const at = new THREE.Matrix4();
    for (const { meshes, parts, list } of this.kinds.values()) {
      let n = 0;
      for (const inst of list) {
        if (this.visible && !this.visible.has(inst.room)) continue;
        if (inst.key && this.hidden.has(inst.key)) continue;
        meshes.forEach((m, i) => {
          m.setMatrixAt(n, at.multiplyMatrices(inst.matrix, parts[i]!.matrix));
          if (inst.trim && parts[i]!.mat === 'trim') m.setColorAt(n, inst.trim);
        });
        n++;
      }
      for (const m of meshes) {
        m.count = n;
        m.visible = n > 0;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }
  }
}

const UP = new THREE.Vector3(0, 1, 0);
/** What a desk's colour is taken toward for its chair: leather is dyed, not lit. */
const DARK = new THREE.Color('#101014');

/** Kinds the plan places that props.ts draws (decor.ts hands them over). */
const LOOSE = new Set<FurnitureKind>(['sofa', 'lamp', 'palm']);

/** Kinds drawn with another's piece. */
const PIECE: Partial<Record<Kind, string>> = { bulletin: 'directory' };
