#!/usr/bin/env node
// Moves the project to another GitHub owner, repo name or custom domain in one step.
//   node scripts/set-owner.mjs --owner yanstd888
//   node scripts/set-owner.mjs --domain free.aiclub.ai.id
//   node scripts/set-owner.mjs --domain none            back to <owner>.github.io/<repo>
// Updates site.config.json and every hand-written file that names the old
// location, then tells you what to regenerate. Generated files (README*.md,
// dist/, assets/banner-*) change on the next `npm run assets && npm run build`.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT } from './lib/data.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
  return acc;
}, []));
if (!args.owner && !args.repo && !args.domain && !args.telegram) {
  console.error('Usage: node scripts/set-owner.mjs [--owner NAME] [--repo NAME] [--domain HOST|none] [--telegram HANDLE]');
  process.exit(1);
}

const file = join(ROOT, 'site.config.json');
const before = JSON.parse(readFileSync(file, 'utf8'));
const after = structuredClone(before);
if (args.owner) after.owner = args.owner;
if (args.repo) after.repo = args.repo;
if (args.domain) after.custom_domain = args.domain === 'none' ? null : args.domain.replace(/^https?:\/\//, '').replace(/\/+$/, '');
if (args.telegram) after.organization.telegram = args.telegram.replace(/^@/, '');
for (const v of [after.owner, after.repo]) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(v)) { console.error(`Not a valid GitHub name: ${v}`); process.exit(1); }
}

const site = (c) => (c.custom_domain ? `https://${c.custom_domain}` : `https://${c.owner.toLowerCase()}.github.io/${c.repo}`);
const pairs = [
  [site(before), site(after)],
  [`raw.githubusercontent.com/${before.owner}/${before.repo}`, `raw.githubusercontent.com/${after.owner}/${after.repo}`],
  [`github.com/${before.owner}/${before.repo}`, `github.com/${after.owner}/${after.repo}`],
  [`${before.owner}/${before.repo}`, `${after.owner}/${after.repo}`],
  [`t.me/${before.organization.telegram}`, `t.me/${after.organization.telegram}`],
  [`@${before.organization.telegram}`, `@${after.organization.telegram}`],
].filter(([a, b]) => a !== b);

// Hand-written files only; generated output is rebuilt instead.
const SKIP = new Set(['node_modules', 'public', 'dist', '.git', 'qa', '.demo-frames']);
const GENERATED = /^(README(\.[\w-]+)?\.md|assets\/banner-(light|dark)\.svg|assets\/social-preview\.png)$/;
function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.(md|ya?ml|json|mjs|js|html|txt)$/.test(name)) out.push(p);
  }
  return out;
}
const changed = [];
for (const p of walk(ROOT)) {
  const rel = relative(ROOT, p).replace(/\\/g, '/');
  if (GENERATED.test(rel) || rel === 'site.config.json' || rel === 'scripts/set-owner.mjs' || rel === 'package-lock.json') continue;
  const text = readFileSync(p, 'utf8');
  let next = text;
  for (const [a, b] of pairs) next = next.split(a).join(b);
  if (next !== text) { writeFileSync(p, next); changed.push(rel); }
}
writeFileSync(file, `${JSON.stringify(after, null, 2)}\n`);

console.log(`site.config.json: ${before.owner}/${before.repo} -> ${after.owner}/${after.repo}; site ${site(before)} -> ${site(after)}`);
console.log(changed.length ? `Rewrote ${changed.length} file(s):\n  ${changed.join('\n  ')}` : 'No other file named the old location.');
console.log('\nNext: npm run assets && npm run build && npm test');
if (after.custom_domain !== before.custom_domain && after.custom_domain) {
  console.log(`Then point DNS at GitHub Pages: a CNAME record for ${after.custom_domain} -> ${after.owner.toLowerCase()}.github.io, and run`);
  console.log(`  gh api -X PUT repos/${after.owner}/${after.repo}/pages -f cname=${after.custom_domain}`);
}
if (!existsSync(join(ROOT, 'public'))) console.log('(public/ does not exist yet; it is created by the build.)');
