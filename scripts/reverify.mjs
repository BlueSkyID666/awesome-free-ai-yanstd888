#!/usr/bin/env node
// Lists entries that need a human: never verified, or verified more than N days ago.
// Output is a Markdown checklist the monthly workflow posts as one tracking issue.
//   node scripts/reverify.mjs --days=45
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, REPO_URL, loadEntries, publicEntries, today, daysBetween } from './lib/data.mjs';

const days = Number((process.argv.find((a) => a.startsWith('--days=')) || '--days=45').split('=')[1]);
const now = today();
const list = publicEntries(loadEntries())
  .filter((e) => e.free_type !== 'open-source')
  .map((e) => ({ e, age: e.last_verified ? daysBetween(e.last_verified, now) : Infinity }))
  .filter((x) => x.age > days)
  .sort((a, b) => b.age - a.age);

const lines = list.map(({ e, age }) => `- [ ] [${e.name}](${e.url}) · \`data/${e.category}/${e.id}.yaml\` · ${age === Infinity ? 'never verified' : `${age} days`} · [edit](${REPO_URL}/edit/main/data/${e.category}/${e.id}.yaml)`);
const body = `${list.length} entries need a human check of their free terms (open-source entries excluded).\n\nHow: open the provider's own pricing or limits page, update \`limits\`, add the page to \`evidence\` with a short \`quote\` and \`checked\` date, set \`last_verified\` and \`status: active\`. One PR can cover several entries.\n\n${lines.join('\n')}\n`;
mkdirSync(join(ROOT, 'status'), { recursive: true });
writeFileSync(join(ROOT, 'status', 'reverify.md'), body);
console.log(`${list.length} entries need re-verification (threshold ${days} days).`);
