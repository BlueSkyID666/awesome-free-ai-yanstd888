#!/usr/bin/env node
// Tells IndexNow search engines (Bing, Yandex, Seznam, Naver and others) which
// pages changed, so updates are crawled within hours instead of weeks.
// Google does not use IndexNow; it reads the sitemap.
//
// Two steps, because the list must be computed before the deploy replaces the
// live sitemap, and sent after the deploy so crawlers find the new pages:
//   node scripts/indexnow.mjs plan     compare public/sitemap.xml with the live one
//   node scripts/indexnow.mjs submit   send the planned URLs
// Needs INDEXNOW_KEY (8-128 letters, digits or dashes). The build writes the
// matching key file to public/<key>.txt when the variable is set.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, SITE_URL } from './lib/data.mjs';

const mode = process.argv[2];
const key = process.env.INDEXNOW_KEY || '';
const PLAN = join(ROOT, '.indexnow-urls.json');

if (!/^[a-zA-Z0-9-]{8,128}$/.test(key)) {
  console.log('INDEXNOW_KEY is not set (or not 8-128 letters, digits or dashes); skipping IndexNow.');
  process.exit(0);
}

const parse = (xml) => new Map([...xml.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?<\/url>/g)].map((m) => [m[1], m[2] || '']));

if (mode === 'plan') {
  const next = parse(readFileSync(join(ROOT, 'public', 'sitemap.xml'), 'utf8'));
  let live = new Map();
  try {
    const res = await fetch(`${SITE_URL}/sitemap.xml`, { headers: { 'user-agent': 'awesome-free-ai-indexnow' } });
    if (res.ok) live = parse(await res.text());
  } catch { /* first deploy, or the site is unreachable: submit everything */ }
  const urls = [...next].filter(([loc, lastmod]) => live.get(loc) !== lastmod).map(([loc]) => loc);
  // Pages that left the sitemap (an offer ended, a page became noindex) are worth a recrawl too.
  for (const loc of live.keys()) if (!next.has(loc)) urls.push(loc);
  writeFileSync(PLAN, JSON.stringify(urls, null, 2));
  console.log(`IndexNow plan: ${urls.length} URL(s) changed${live.size ? '' : ' (no live sitemap yet, sending all)'}.`);
} else if (mode === 'submit') {
  const urls = existsSync(PLAN) ? JSON.parse(readFileSync(PLAN, 'utf8')) : [];
  if (!urls.length) { console.log('IndexNow: nothing changed.'); process.exit(0); }
  const keyLocation = `${SITE_URL}/${key}.txt`;
  const check = await fetch(keyLocation).catch(() => null);
  if (!check || !check.ok || (await check.text()).trim() !== key) {
    console.error(`IndexNow: the key file is not live at ${keyLocation}. Was the site built with INDEXNOW_KEY set?`);
    process.exit(1);
  }
  const body = { host: new URL(SITE_URL).host, key, keyLocation, urlList: urls.slice(0, 10000) };
  const res = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });
  // 200 and 202 both mean accepted; 422 means a URL does not match the host or key.
  console.log(`IndexNow: sent ${body.urlList.length} URL(s), response ${res.status}.`);
  if (![200, 202].includes(res.status)) process.exit(1);
} else {
  console.error('Usage: node scripts/indexnow.mjs plan|submit');
  process.exit(1);
}
