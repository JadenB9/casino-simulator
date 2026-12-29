// Everyone arrives on the same square metre inside the doors, and people who came in together (or are
// still at the menu) stood inside one another. A newcomer takes the nearest free spot beside it.

export interface At {
  x: number;
  z: number;
}

/** Closer than this and two people are in each other's coat, in metres. */
const APART = 0.85;
const STEP = 1.05;
const BODY = 0.35;

/**
 * `at` itself if nobody is on it, else the nearest spot to the sides, ahead or behind that nobody has
 * and nothing is in the way of (`resolve` pushes a point out of the furniture, as for a walker).
 */
export function aside(at: At, yaw: number, others: readonly At[], resolve: (p: At, r: number) => void): At {
  const free = (p: At) => others.every((o) => Math.hypot(o.x - p.x, o.z - p.z) >= APART);
  if (free(at)) return at;
  for (const ring of [1, 2, 3]) {
    // left and right first, then the corners, then behind and ahead
    for (const turn of [2, 6, 3, 5, 1, 7, 4, 0]) {
      const a = yaw + (turn * Math.PI) / 4;
      const p = { x: at.x + Math.sin(a) * STEP * ring, z: at.z + Math.cos(a) * STEP * ring };
      const q = { ...p };
      resolve(q, BODY);
      if (Math.hypot(q.x - p.x, q.z - p.z) < 0.02 && free(p)) return p;
    }
  }
  return at;
}
