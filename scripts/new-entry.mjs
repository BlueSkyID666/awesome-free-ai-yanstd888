#!/usr/bin/env node
// Adds a new, unverified entry. Two ways:
//   npm run new                      asks a few questions (for people)
//   npm run new -- --name="Groq" --category=llm-api --url=https://groq.com \
//     --summary="Free API tier for open models." --free_type=permanent \
//     --limits="30 RPM" --evidence=https://console.groq.com/docs/rate-limits \
//     --account=yes --credit_card=no --phone=unknown --base_url=https://api.groq.com/openai/v1
//                                    no questions (for agents and scripts)
// With --name, every missing value takes its default instead of a question.
// Run `npm run validate` afterwards.
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { DATA, loadCategories, today } from './lib/data.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), 'true'] : [a.slice(2, i), a.slice(i + 1)];
}));
const scripted = 'name' in args;
const rl = scripted ? null : createInterface({ input, output, terminal: Boolean(input.isTTY) });
// Lines are read from a queue, so answers piped in all at once are not lost.
const lines = rl?.[Symbol.asyncIterator]();
const cats = loadCategories().map((c) => c.id);

// A flag wins; without --name the person is asked; with --name the default is used.
const ask = async (key, q, def = '') => {
  if (key in args) return String(args[key]).trim();
  if (scripted) return def;
  output.write(def ? `${q} [${def}]: ` : `${q}: `);
  const { value, done } = await lines.next();
  return (done ? '' : value).trim() || def;
};
const yn = async (key, q) => {
  const a = (await ask(key, `${q} (y/n/?)`, '?')).toLowerCase();
  return /^(y|yes|true)$/.test(a) ? true : /^(n|no|false)$/.test(a) ? false : null;
};
const fail = (msg) => { console.error(msg); rl?.close(); process.exit(1); };

const name = await ask('name', 'Name');
if (!name) fail('A name is required (--name="...").');
const id = await ask('id', 'Id', name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
const category = await ask('category', `Category (${cats.join(', ')})`, 'llm-api');
if (!cats.includes(category)) fail(`Unknown category "${category}". One of: ${cats.join(', ')}`);
const path = join(DATA, category, `${id}.yaml`);
if (existsSync(path)) fail(`${path} already exists`);
const url = await ask('url', 'Website (https://…)');
if (!/^https:\/\//.test(url)) fail('The website must start with https:// (--url=...).');
const summary = await ask('summary', 'What is free, in one sentence');
if (summary.length < 20 || summary.length > 160) fail('The summary must be one factual sentence of 20-160 characters (--summary="...").');
const free_type = await ask('free_type', 'Free type (permanent, credits, trial, open-source)', 'permanent');
const limits = await ask('limits', 'Published limits (blank if none)');
const evidence = await ask('evidence', 'Evidence URL (pricing or limits page)', url);

const entry = {
  id, name, category, url, summary, free_type,
  limits: limits || null,
  requires: {
    account: await yn('account', 'Account needed?'),
    credit_card: await yn('credit_card', 'Credit card needed?'),
    phone: await yn('phone', 'Phone needed?'),
  },
};
if (category === 'llm-api') {
  const base = await ask('base_url', 'OpenAI-compatible base URL (blank if none)');
  entry.api = { openai_compatible: Boolean(base), base_url: base || null, keyless: false };
}
if (free_type === 'open-source') {
  entry.open_source = { license: await ask('license', 'License', 'MIT'), repo: await ask('repo', 'Repository URL', url) };
}
Object.assign(entry, { tos: 'ok', affiliation: 'none', status: 'unverified', last_verified: null, added: today(), evidence: [{ url: evidence, checked: today() }] });
rl?.close();
mkdirSync(join(DATA, category), { recursive: true });
writeFileSync(path, YAML.stringify(entry));
console.log(`Wrote ${path}. Next: npm run validate`);
