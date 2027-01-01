// 2.2: whoever stands behind a counter on the floors to play on: the snack bar's clerk, the one with
// the shoes, the pool's bartender. One crew a floor (life/crew.ts: the same uniforms, glances and
// shifts of weight as the casino's staff). A counter that serves takes your order from the bar's
// menu there and then and hands it across.

import * as THREE from 'three';
import type { Characters } from '../characters.ts';
import type { Collider } from '../collision.ts';
import type { Spot } from '../interact.ts';
import { Crew, type CrewRole, type Member } from '../life/crew.ts';
import type { Game, Order, PlayHost } from '../play/index.ts';

export interface Clerk {
  role: CrewRole;
  /** Over their line ("Snack bar"). */
  as: string;
  x: number;
  z: number;
  yaw: number;
  /** Serves the bar's menu: what E says, and where the customer stands. */
  serve?: { label: string; x: number; z: number; r: number };
  /** Says something when spoken to: what E says, the lines in turn. */
  talk?: { label: string; x: number; z: number; r: number; lines: string[] };
}

interface Ticket {
  o: Order;
  t: number;
  at: number;
  phase: 'make' | 'wait' | 'give';
}

/** How long an order takes, and how long it waits on the counter before it finds you anyway (s). */
const MAKE_S = 2.6;
const WAIT_S = 25;

export class Staff implements Game {
  private readonly crew: Crew;
  private readonly members: Member[];
  private readonly tickets: Ticket[] = [];
  private readonly n: number[];
  private seen = 0;

  constructor(
    private readonly host: PlayHost,
    group: THREE.Group,
    col: Collider,
    private readonly clerks: Clerk[],
    name: string,
    seed: number,
  ) {
    this.crew = new Crew(host.characters as Characters, col, clerks.map((c) => c.role), { name, seed });
    this.members = clerks.map((c) => this.crew.add(c.role, c.x, c.z, c.yaw));
    this.n = clerks.map(() => 0);
    group.add(this.crew.group);
    void this.crew.load();
  }

  fits(): boolean {
    return false;
  }
  on(): void {}
  set(): void {}

  spots(p: THREE.Vector3): Spot[] {
    const out: Spot[] = [];
    this.clerks.forEach((c, i) => {
      const at = c.serve ?? c.talk;
      if (!at) return;
      const d = Math.hypot(p.x - at.x, p.z - at.z);
      if (d > at.r) return;
      out.push({ key: `clerk:${i}`, x: at.x, z: at.z, d: c.serve && d < 1.05 ? d * 0.1 - 1 : d * 0.6, label: at.label, use: () => (c.serve ? this.order(i) : this.speak(i)) });
    });
    return out;
  }

  private speak(i: number): void {
    const c = this.clerks[i]!;
    const lines = c.talk?.lines ?? [];
    if (!lines.length) return;
    this.crew.play(this.members[i]!, 'nod');
    this.host.say(this.members[i]!.ch.root, lines[this.n[i]!++ % lines.length]!, c.as);
  }

  private order(i: number): void {
    this.seen = i;
    this.host.say(this.members[i]!.ch.root, this.n[i]!++ % 2 ? 'What can I get you?' : 'Hi there! What’ll it be?', this.clerks[i]!.as);
    this.host.app()?.openBarMenu();
  }

  /** A paid order, from wherever on this floor: the last counter asked makes it, or the first that serves. */
  serve(o: Order): boolean {
    const i = this.clerks[this.seen]?.serve ? this.seen : this.clerks.findIndex((c) => c.serve);
    if (i < 0) return false;
    this.tickets.push({ o, t: 0, at: i, phase: 'make' });
    return true;
  }

  update(dt: number): void {
    const t = this.tickets[0];
    this.members.forEach((m, i) => {
      const c = this.clerks[i]!;
      const making = t?.at === i && t.phase === 'make' && t.t > 0.5 && t.t < MAKE_S - 0.3;
      const want = making ? c.yaw + Math.PI : c.yaw;
      let d = (want - m.yaw) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      m.yaw += d * (1 - Math.exp(-dt * 7));
    });
    if (t) {
      const m = this.members[t.at]!;
      const c = this.clerks[t.at]!;
      const p = this.host.player.position;
      t.t += dt;
      if (t.phase === 'make' && t.t > MAKE_S) {
        t.phase = 'wait';
        t.t = 0;
        if (Math.hypot(p.x - c.serve!.x, p.z - c.serve!.z) > c.serve!.r + 0.6) this.host.say(m.ch.root, 'Order’s up!', c.as);
      } else if (t.phase === 'wait') {
        if (Math.hypot(p.x - c.serve!.x, p.z - c.serve!.z) < c.serve!.r + 0.6) {
          t.phase = 'give';
          t.t = 0;
          this.crew.play(m, 'handOver');
          this.host.say(m.ch.root, 'Here you go. Enjoy!', c.as);
        } else if (t.t > WAIT_S) this.hand(t);
      } else if (t.phase === 'give' && t.t > 0.55) this.hand(t);
    }
    this.crew.update(dt, this.host.camera);
  }

  private hand(t: Ticket): void {
    this.tickets.splice(this.tickets.indexOf(t), 1);
    this.host.app()?.holdItem(t.o.id);
  }

  /** You're off this floor: what was still to come finds you. */
  left(): void {
    for (const t of [...this.tickets]) this.hand(t);
  }

  dispose(): void {
    this.left();
    this.crew.dispose();
  }
}
