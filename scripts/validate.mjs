#!/usr/bin/env node
// Validates every entry in data/. Exit code 1 on any error.
//   node scripts/validate.mjs            errors + warnings
//   node scripts/validate.mjs --strict   also fails on unverified/stale entries (run before launch)
//   node scripts/validate.mjs --json     machine-readable report (used by CI comments)
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, loadEntries, loadCategories, loadMeta, today, daysBetween, host, baseDomain, STALE_DAYS } from './lib/data.mjs';

const strict = process.argv.includes('--strict');
const asJson = process.argv.includes('--json');

const schema = JSON.parse(readFileSync(join(ROOT, 'schema', 'provider.schema.json'), 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const validate = ajv.compile(schema);

const errors = [];
const warnings = [];
const err = (id, msg) => errors.push(`${id}: ${msg}`);
const warn = (id, msg) => warnings.push(`${id}: ${msg}`);

const categories = new Set(loadCategories().map((c) => c.id));
const entries = loadEntries();
const now = today();

// Words that turn a fact into an ad. A summary says what is free, nothing more.
const MARKETING = /\b(best|ultimate|unlimited|amazing|revolutionary|#1|number one|cheapest|fastest ever|must-have|game[- ]chang)/i;

// A number followed by a quota unit belongs in `limits`, next to its evidence.
const QUOTA = /(\$\s?\d|\d[\d,.]*\s?(k|m)?\s?(req|requests|tokens|credits|calls|hours|hrs|rpm|tpm|rpd|images|songs|minutes|gb)\b|\d+\s?\/\s?(day|month|week))/i;

const seenIds = new Map();
const seenUrls = new Map();

for (const e of entries) {
  const id = e.id || e._file;
  if (!validate(e)) {
    for (const v of validate.errors) err(id, `schema ${v.instancePath || '/'} ${v.message}`);
  }
  if (e.id !== e._file) err(id, `id must equal the file name (${e._file}.yaml)`);
  if (e.category !== e._folder) err(id, `category "${e.category}" must equal the folder "${e._folder}"`);
  if (!categories.has(e.category)) err(id, `unknown category "${e.category}"; add it to data/_categories.yaml first`);

  if (seenIds.has(e.id)) err(id, `duplicate id, also in ${seenIds.get(e.id)}`);
  seenIds.set(e.id, e._path);

  const key = `${e.category}|${(e.url || '').replace(/\/+$/, '')}`;
  if (seenUrls.has(key)) warn(id, `same url as ${seenUrls.get(key)} in the same category; merge them unless they are different products`);
  seenUrls.set(key, e.id);

  if (e.summary && MARKETING.test(e.summary)) warn(id, `summary uses a marketing word; state the fact instead`);
  if (e.summary && QUOTA.test(e.summary) && !e.limits) warn(id, `summary has a number but limits is empty; move numbers into limits with evidence`);
  if (['permanent', 'credits', 'trial'].includes(e.free_type) && e.limits == null && e.status === 'active') {
    warn(id, `active hosted entry without limits; write the published limit or "Not published" with evidence`);
  }
  if (e.api && e.api.openai_compatible && !e.api.base_url && e.category === 'llm-api') {
    warn(id, `openai_compatible without base_url; it cannot be exported to 9RouterX`);
  }
  if (e.affiliation !== 'none' && !e.notes) warn(id, `affiliated entry should explain the relationship in notes`);
  if (e.tos === 'avoid') err(id, `tos: avoid entries are never listed; move the lead to data/_review-queue.yaml`);

  // Evidence must include the provider's own site once the entry is verified.
  const own = baseDomain(e.url);
  const hasOwnEvidence = (e.evidence || []).some((x) => baseDomain(x.url) === own);
  if (e.status === 'active' && !hasOwnEvidence && e.free_type !== 'open-source') {
    err(id, `active entries need at least one evidence url on the provider's own site (${own})`);
  }

  if (e.status === 'active' && e.last_verified) {
    const age = daysBetween(e.last_verified, now);
    if (age < 0) err(id, `last_verified is in the future`);
    else if (age > STALE_DAYS) (strict ? err : warn)(id, `last verified ${age} days ago (limit ${STALE_DAYS}); re-check the free terms`);
  }
  if (e.status === 'unverified') (strict ? err : warn)(id, `not verified yet`);
}

// Quick picks must point at real entries.
const ids = new Set(entries.map((e) => e.id));
for (const p of loadMeta('quick-picks')) {
  if (!ids.has(p.id)) err('_quick-picks', `unknown id "${p.id}"`);
}

const report = {
  entries: entries.length,
  errors,
  warnings,
  unverified: entries.filter((e) => e.status === 'unverified').length,
  active: entries.filter((e) => e.status === 'active').length,
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const unverifiedWarnings = warnings.filter((w) => w.endsWith('not verified yet')).length;
  for (const w of warnings) if (!w.endsWith('not verified yet')) console.warn(`warn  ${w}`);
  if (unverifiedWarnings) console.warn(`warn  ${unverifiedWarnings} entries are not verified yet (run with --strict before launch)`);
  for (const e of errors) console.error(`error ${e}`);
  console.log(`\n${entries.length} entries · ${report.active} active · ${report.unverified} unverified · ${errors.length} errors · ${warnings.length} warnings`);
}
process.exit(errors.length ? 1 : 0);
