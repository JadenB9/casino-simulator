// Puts pieces made again into a pack that is already built (shapes.mjs writes them): the rest stays as
// it is, byte for byte, so a wall or a sign can be mended without every scan the others came from.

/** A pack's head, and every mesh's own run of each of the five streams. */
function open(bytes) {
  if (bytes.toString('latin1', 0, 4) !== 'HOME') throw new Error('not a furniture pack');
  const size = bytes.readUInt32LE(4);
  const head = JSON.parse(bytes.toString('utf8', 8, 8 + size));
  const sizes = head.meshes.map(([, ...p]) => {
    const n = [0, 0, 0, 0, 0];
    for (let i = 0; i < p.length; i += 3) {
      const [v, t] = [p[i + 1], p[i + 2]];
      n[0] += v * 6;
      n[1] += v * 3;
      if (head.mats[p[i]][1]) n[2] += v * 4;
      n[3] += v * 4;
      n[4] += t * 6;
    }
    return n;
  });
  let at = 8 + size;
  const runs = sizes.map(() => []);
  for (let s = 0; s < 5; s++) sizes.forEach((n, i) => runs[i].push(bytes.subarray(at, (at += n[s]))));
  if (at !== bytes.length) throw new Error('a furniture pack cut short');
  return { head, runs };
}

/** `into` with the pieces `names` taken from `from` (a pack with them and whatever stands in them). */
export function splice(into, from, names) {
  const [a, b] = [open(into), open(from)];
  const mat = (i) => {
    const [name, kind] = b.head.mats[i];
    const k = a.head.mats.findIndex(([n]) => n === name);
    if (k < 0) return a.head.mats.push([name, kind]) - 1;
    if (a.head.mats[k][1] !== kind) throw new Error(`${name} keeps its UVs another way in the pack`);
    return k;
  };
  const own = (head, name) => (head.put[name]?.[0]?.length === 1 ? head.put[name][0][0] : null);
  // each mesh of `from`: the one it takes the place of, a new one, or the same piece's in `into`
  const to = new Map();
  for (const name of Object.keys(b.head.put)) {
    const i = own(b.head, name);
    if (i === null) continue;
    const old = own(a.head, name);
    if (!names.has(name)) {
      if (old === null) throw new Error(`${name} isn't in the pack`);
      to.set(i, old);
      continue;
    }
    const [scale, ...p] = b.head.meshes[i];
    const mesh = [scale, ...p.map((v, k) => (k % 3 === 0 ? mat(v) : v))];
    const k = old ?? a.head.meshes.length;
    a.head.meshes[k] = mesh;
    a.runs[k] = b.runs[i];
    to.set(i, k);
  }
  for (const name of names) a.head.put[name] = b.head.put[name].map(([i, ...rest]) => [to.get(i), ...rest]);
  const head = JSON.stringify(a.head);
  const json = Buffer.from(head.padEnd(Math.ceil(head.length / 4) * 4));
  const start = Buffer.alloc(8);
  start.write('HOME', 0, 'latin1');
  start.writeUInt32LE(json.length, 4);
  return Buffer.concat([start, json, ...[0, 1, 2, 3, 4].flatMap((s) => a.runs.map((r) => r[s]))]);
}
