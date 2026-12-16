#!/usr/bin/env node
// Site quality gate. Run after `npm run build`:
//   node scripts/qa.mjs                 links + accessibility + Lighthouse + screenshots
//   node scripts/qa.mjs --fast          links + accessibility only
// Needs Chrome/Chromium: set CHROME_PATH, or run `npx playwright install chromium` first.
// Fails (exit 1) when an internal link is broken, axe finds a serious or critical
// issue, or a Lighthouse score is below its budget.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, extname, dirname, resolve } from 'node:path';
import { ROOT } from './lib/data.mjs';

const FAST = process.argv.includes('--fast');
const PUBLIC = join(ROOT, 'public');
const OUT = join(ROOT, 'qa');
const PORT = 4178;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME_PATH || undefined;
const failures = [];

if (!existsSync(join(PUBLIC, 'index.html'))) {
  console.error('public/ is empty. Run `npm run build` first.');
  process.exit(1);
}

// ---------------------------------------------------------------- static server
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, BASE).pathname);
  let file = join(PUBLIC, p);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) {
    res.writeHead(404, { 'content-type': TYPES['.html'] });
    res.end(readFileSync(join(PUBLIC, '404.html')));
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

// ---------------------------------------------------------------- internal links
function htmlFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...htmlFiles(p));
    else if (name.endsWith('.html')) out.push(p);
  }
  return out;
}
let checkedLinks = 0;
for (const file of htmlFiles(PUBLIC)) {
  if (file.endsWith('404.html')) continue;
  const html = readFileSync(file, 'utf8');
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const href = m[1].replace(/&amp;/g, '&');
    if (/^(https?:|mailto:|data:|#)/.test(href)) continue;
    const clean = href.split('#')[0].split('?')[0];
    if (!clean) continue;
    let target = resolve(dirname(file), clean);
    if (existsSync(target) && statSync(target).isDirectory()) target = join(target, 'index.html');
    checkedLinks++;
    if (!existsSync(target)) failures.push(`broken link in ${file.replace(PUBLIC, '')}: ${href}`);
  }
}
console.log(`links: ${checkedLinks} internal links checked`);

// ---------------------------------------------------------------- browser checks
const { chromium } = await import('playwright');
const { default: AxeBuilder } = await import('@axe-core/playwright');
const browser = await chromium.launch(CHROME ? { executablePath: CHROME } : {});
const PAGES = ['/', '/c/llm-api/', '/c/video/', '/s/groq/', '/s/ollama/', '/methodology/', '/no-credit-card/', '/changes/', '/no-longer-free/'];
const VIEWS = { mobile: [390, 844], tablet: [820, 1180], desktop: [1440, 900] };
mkdirSync(join(OUT, 'screens'), { recursive: true });

for (const scheme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: scheme, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  for (const path of PAGES) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    for (const v of result.violations.filter((x) => ['serious', 'critical'].includes(x.impact))) {
      failures.push(`axe ${scheme} ${path}: ${v.id} (${v.impact}) ${v.nodes.length} node(s): ${v.help}`);
    }
  }
  for (const e of errors) failures.push(`console error (${scheme}): ${e}`);
  await ctx.close();
}
console.log('accessibility: axe run on', PAGES.length, 'pages in light and dark');

// Search and filters: the count and the rows a person sees must agree.
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const visible = () => page.evaluate(() => [...document.querySelectorAll('.row')].filter((r) => r.offsetParent !== null).length);
  const total = await page.locator('.row').count();
  for (const [query, check] of [['groq', (n) => n === 1], ['openai compatible', (n) => n >= 10], ['free video', (n) => n >= 5], ['zzzz-no-match', (n) => n === 0]]) {
    await page.fill('#q', query);
    await page.waitForTimeout(150);
    const n = await visible();
    const count = await page.textContent('#count');
    if (!check(n)) failures.push(`search "${query}" shows ${n} rows`);
    if (!count.startsWith(`${n} of ${total}`)) failures.push(`search "${query}": count says "${count}" but ${n} rows are visible`);
  }
  await page.fill('#q', '');
  if (await page.isVisible('#empty')) failures.push('empty-state message still visible after clearing search');
  await page.click('.chip[data-f="nocard"]');
  await page.waitForTimeout(400);
  const noCard = await visible();
  if (!(noCard > 0 && noCard < total)) failures.push(`"No card" filter shows ${noCard} of ${total} rows`);
  await page.click('#reset');
  await page.waitForTimeout(400);
  if ((await visible()) !== total) failures.push('"Clear filters" does not bring every row back');
  await page.close();
  console.log('filters: search, chips and reset behave');
}

if (!FAST) {
  // Screenshots for review (CI uploads qa/ as an artifact).
  for (const [name, [w, h]] of Object.entries(VIEWS)) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: name === 'mobile', hasTouch: name !== 'desktop' });
    const page = await ctx.newPage();
    for (const path of ['/', '/s/groq/', '/c/video/']) {
      await page.goto(BASE + path, { waitUntil: 'networkidle' });
      await page.waitForTimeout(2800);
      await page.screenshot({ path: join(OUT, 'screens', `${name}${path.replace(/\//g, '_') || '_'}.png`) });
    }
    await ctx.close();
  }
  console.log('screens: written to qa/screens');

  // Horizontal overflow is the most common mobile bug. Checked right after load,
  // while the entrance animation is still running, and again once it has settled.
  for (const w of [320, 375, 390, 768, 1024, 1440]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, isMobile: w < 800, hasTouch: w < 1100 });
    const page = await ctx.newPage();
    for (const path of PAGES) {
      await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
      const early = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      await page.waitForTimeout(path === '/' ? 3000 : 300);
      const late = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const worst = Math.max(early, late);
      if (worst > 0) failures.push(`horizontal overflow ${worst}px on ${path} at ${w}px`);
    }
    await ctx.close();
  }
  console.log('overflow: checked', PAGES.length, 'pages at 6 widths');

  // Lighthouse, mobile profile. SEO is only scored on pages that are meant to be indexed.
  const { default: lighthouse } = await import('lighthouse');
  const chromeLauncher = await import('chrome-launcher');
  const chrome = await chromeLauncher.launch({ chromePath: CHROME || chromium.executablePath(), chromeFlags: ['--headless=new', '--no-sandbox'] });
  const BUDGET = { performance: 0.9, accessibility: 0.95, 'best-practices': 0.95, seo: 0.95 };
  const report = [];
  for (const [path, cats] of [['/', ['performance', 'accessibility', 'best-practices', 'seo']], ['/methodology/', ['performance', 'accessibility', 'best-practices', 'seo']], ['/s/groq/', ['performance', 'accessibility', 'best-practices']], ['/c/llm-api/', ['performance', 'accessibility', 'best-practices']]]) {
    const r = await lighthouse(BASE + path, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: cats });
    const scores = Object.fromEntries(cats.map((c) => [c, r.lhr.categories[c].score]));
    const metrics = { LCP: r.lhr.audits['largest-contentful-paint']?.displayValue, CLS: r.lhr.audits['cumulative-layout-shift']?.displayValue, TBT: r.lhr.audits['total-blocking-time']?.displayValue };
    report.push({ path, scores, metrics });
    for (const [c, s] of Object.entries(scores)) if (s < BUDGET[c]) failures.push(`lighthouse ${path} ${c} ${Math.round(s * 100)} < ${BUDGET[c] * 100}`);
    console.log(`lighthouse ${path}: ${Object.entries(scores).map(([c, s]) => `${c} ${Math.round(s * 100)}`).join(', ')}; LCP ${metrics.LCP}, CLS ${metrics.CLS}, TBT ${metrics.TBT}`);
  }
  writeFileSync(join(OUT, 'lighthouse.json'), JSON.stringify(report, null, 2));
  await chrome.kill();
}

await browser.close();
server.close();
if (failures.length) {
  console.error(`\n${failures.length} problem(s):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('\nQA passed.');
