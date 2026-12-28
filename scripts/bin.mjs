// A package's command as [node, script]: node_modules/.bin holds shell shims, which Windows can't
// start without a shell, so the scripts here run the package's own JavaScript with this Node.
//
//   execFileSync(...bin('wrangler', ['deploy', '--dry-run']), { stdio: 'inherit' })

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function bin(name, args = []) {
  const dir = join(process.cwd(), 'node_modules', name);
  const { bin: b } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  return [process.execPath, [join(dir, typeof b === 'string' ? b : b[name]), ...args]];
}
