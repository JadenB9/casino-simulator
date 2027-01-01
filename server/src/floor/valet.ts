// v6 cars6: the valet's curb. The Worker checks the car is yours (D1) and asks the floor to bring
// it round; the floor checks you're at the stand, gives it a space at the curb (valet.ts in
// shared) and tells everyone, so the players out front see it pull up. A newcomer hears what's at
// the curb after hello. 2.2.1: what's at the curb is kept in the floor's SQLite. It was only in
// memory, and a quiet floor sleeps after seconds: whoever then got into their car at the curb drove
// off in it while everyone (they too) went on seeing it stand there.

import type { FloorServerMsg } from '../../../shared/src/protocol.ts';
import { atStand, callCar, sendBack, type CarCall } from '../../../shared/src/valet.ts';

export type CallResult = { call: CarCall | null } | { error: 'AWAY' | 'BUSY'; wait?: number };

export class Valet {
  private list: CarCall[];

  constructor(
    private readonly broadcast: (msg: FloorServerMsg) => void,
    private readonly sql: SqlStorage,
  ) {
    sql.exec(`CREATE TABLE IF NOT EXISTS curb (id INTEGER PRIMARY KEY CHECK (id = 1), calls TEXT NOT NULL)`);
    const row = sql.exec<{ calls: string }>(`SELECT calls FROM curb WHERE id = 1`).toArray()[0];
    this.list = row ? (JSON.parse(row.calls) as CarCall[]) : [];
  }

  private get calls(): CarCall[] {
    return this.list;
  }

  private set calls(list: CarCall[]) {
    this.list = list;
    this.sql.exec(`INSERT INTO curb (id, calls) VALUES (1, ?1) ON CONFLICT (id) DO UPDATE SET calls = excluded.calls`, JSON.stringify(list));
  }

  /**
   * Bring `car` round for this player standing at (x, z) cm, or send theirs back (car null). A
   * send-back works from anywhere; a call needs the stand.
   */
  call(who: { id: number; name: string }, car: string | null, at: { x: number; z: number } | null, now: number): CallResult {
    if (car === null) {
      const back = sendBack(this.calls, who.id, now);
      if (!back) return { call: null };
      this.calls = back.list;
      this.broadcast({ t: 'car', ...back.call });
      return { call: null };
    }
    if (!at || !atStand(at.x / 100, at.z / 100)) return { error: 'AWAY' };
    const r = callCar(this.calls, who, car, now);
    if ('error' in r) return r;
    // (a retry hands back the call already out; 1.3: a new one may set off later than now)
    if (!this.calls.includes(r.call)) {
      this.calls = r.list;
      this.broadcast({ t: 'car', ...r.call });
    }
    return { call: r.call };
  }

  /** v7: its owner got into it at the curb and drove off: off the curb at once, no valet driving it away. */
  take(accountId: number, car: string, now: number): void {
    const mine = this.calls.find((c) => c.id === accountId && c.until > now);
    if (!mine) return;
    // v7.1: one car at a time: a different car at the curb goes back with the valet
    if (mine.car !== car) {
      this.call({ id: accountId, name: mine.name }, null, null, now);
      return;
    }
    this.calls = this.calls.filter((c) => c !== mine);
    this.broadcast({ t: 'car', ...mine, until: now, taken: true });
  }

  /** What's at the curb, for a newcomer. */
  greet(ws: WebSocket, now: number): void {
    const list = this.calls.filter((c) => c.until > now);
    if (list.length === 0) return;
    try {
      ws.send(JSON.stringify({ t: 'cars', list } satisfies FloorServerMsg));
    } catch {
      /* gone */
    }
  }
}
