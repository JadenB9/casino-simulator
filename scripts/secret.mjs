#!/usr/bin/env node
// The server signs its logins with CASINO_TOKEN_SECRET and refuses every one without it
// (server/src/auth.ts). A fresh copy of the repo has none, so this writes a random one to
// server/.dev.vars, which git ignores and only `wrangler dev` and `wrangler types` read. One that is
// there already is left as it is. `npm ci`, `npm run dev` and `npm run typecheck` all run it.

import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../server/.dev.vars', import.meta.url);
const had = existsSync(file) ? readFileSync(file, 'utf8') : '';
if (!/^\s*CASINO_TOKEN_SECRET\s*=\s*\S/m.test(had)) {
  writeFileSync(file, `${had && !had.endsWith('\n') ? `${had}\n` : had}CASINO_TOKEN_SECRET=${randomBytes(32).toString('hex')}\n`);
  console.log('server/.dev.vars: made a secret for this copy');
}
