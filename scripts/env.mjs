#!/usr/bin/env node
// Prints the shell variables every task uses, from site.config.json:
//   eval "$(node scripts/env.mjs)"      then $OWNER, $REPO, $SLUG and $SITE are set
// Run it again after `npm run set-owner`.
import { OWNER, REPO, REPO_SLUG, SITE_URL } from './lib/data.mjs';

const q = (v) => `'${String(v).replace(/'/g, "'\\''")}'`;
console.log(`export OWNER=${q(OWNER)} REPO=${q(REPO)} SLUG=${q(REPO_SLUG)} SITE=${q(SITE_URL)}`);
