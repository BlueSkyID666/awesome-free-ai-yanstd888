#!/usr/bin/env node
// Release gate: prints how far the catalog is from launch and exits 1 until it is ready.
// Thresholds come from tasks/00 and research/seo-geo-2026.md (pages need verified data
// before they are indexed). Run after `npm run build`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/data.mjs';

const d = JSON.parse(readFileSync(join(ROOT, 'dist', 'free-ai.json'), 'utf8'));
const active = d.entries.filter((e) => e.display_status === 'active');
const byCat = Object.fromEntries(d.categories.map((c) => [c.id, 0]));
for (const e of active) byCat[e.category] = (byCat[e.category] || 0) + 1;
// Same rule as the website's "No card" filter (rowFlags in scripts/lib/site.mjs).
const noCard = active.filter((e) => e.requires?.credit_card === false || e.requires?.account === false || e.api?.keyless || e.free_type === 'open-source').length;

const checks = [
  [`at least 120 active entries (now ${active.length})`, active.length >= 120],
  [`llm-api has at least 30 active (now ${byCat['llm-api'] || 0})`, (byCat['llm-api'] || 0) >= 30],
  ...Object.entries(byCat).map(([c, n]) => [`${c}: at least 3 active (now ${n})`, n >= 3]),
  [`/no-credit-card/ has at least 5 active entries (now ${noCard})`, noCard >= 5],
];
let failed = 0;
for (const [label, ok] of checks) {
  console.log(`${ok ? 'ok  ' : 'TODO'}  ${label}`);
  if (!ok) failed++;
}
console.log(failed ? `\n${failed} gate check(s) open. Not ready to launch.` : '\nCatalog gate passed. Also check: npm run qa, all workflows green, Search Console, social preview.');
process.exit(failed ? 1 : 0);
