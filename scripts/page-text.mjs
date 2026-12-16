#!/usr/bin/env node
// Reads a provider's page the way a visitor sees it (JavaScript rendered), for task 02.
//   npm run page -- <url>                        visible text (first 8,000 characters)
//   npm run page -- <url> --grep "rate limit"    only lines containing these words (any order, any case)
//   npm run page -- <url> --find "exact quote"   is this quote on the page? exit 0 yes, 1 no
//   npm run page -- <url> --shot                 also save a full-page screenshot in .evidence/
// --find ignores differences in spaces, line breaks and curly vs straight quotes, then prints the
// page's own wording: copy THAT into the YAML `quote` field.
// Needs Chrome/Chromium: set CHROME_PATH, or run `npx playwright install chromium` once.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/data.mjs';

const argv = process.argv.slice(2);
const url = argv.find((a) => /^https?:\/\//.test(a));
const opt = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true) : null; };
if (!url) {
  console.error('Usage: npm run page -- <url> [--grep "words"] [--find "exact quote"] [--shot]');
  process.exit(2);
}

const { chromium } = await import('playwright');
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: 'en-US' });
let status = null;
try {
  const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  status = res?.status() ?? null;
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500); // late widgets: pricing tables, cookie banners
} catch (e) {
  console.error(`Could not load ${url}: ${e.message.split('\n')[0]}`);
  await browser.close();
  process.exit(3);
}
const finalUrl = page.url();
const text = (await page.evaluate(() => document.body?.innerText || '')).replace(/ /g, ' ');
if (opt('shot')) {
  const dir = join(ROOT, '.evidence');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${new URL(finalUrl).hostname}-${new Date().toISOString().slice(0, 10)}.png`);
  await page.screenshot({ path: file, fullPage: true });
  console.log(`screenshot: ${file}`);
}
await browser.close();

console.log(`HTTP ${status}  ${finalUrl}${finalUrl !== url ? `  (redirected from ${url})` : ''}`);
if (status && status >= 400) console.log('Warning: the page answered with an error status; the text below may be a block page.');

const norm = (s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
const find = opt('find');
const grep = opt('grep');
if (typeof find === 'string') {
  // Map each normalised character back to the page text, so the page's own wording can be printed.
  const flat = norm(text);
  const at = flat.toLowerCase().indexOf(norm(find).toLowerCase());
  if (at < 0) {
    console.log('NOT FOUND. The quote is not on this page as rendered. Do not use it as evidence.');
    process.exit(1);
  }
  const exact = flat.slice(at, at + norm(find).length);
  console.log(`FOUND. Copy this wording into the YAML quote field:\n${exact}`);
  console.log(`\nContext: ...${flat.slice(Math.max(0, at - 160), at + exact.length + 160)}...`);
  if (exact.length > 300) console.log('\nWarning: quotes in the data are limited to 300 characters.');
} else if (typeof grep === 'string') {
  const words = grep.toLowerCase().split(/\s+/).filter(Boolean);
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const hits = lines.map((l, i) => [i + 1, l]).filter(([, l]) => words.every((w) => l.toLowerCase().includes(w)));
  console.log(hits.length ? hits.map(([n, l]) => `${String(n).padStart(4)}  ${l.slice(0, 300)}`).join('\n') : `No line contains: ${words.join(', ')}`);
} else {
  console.log(text.slice(0, 8000) + (text.length > 8000 ? `\n... (${text.length - 8000} more characters; use --grep or --find)` : ''));
}
