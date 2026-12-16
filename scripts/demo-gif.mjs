#!/usr/bin/env node
// Records assets/demo.gif for the README: the receipt prints, someone searches
// "video", clears it, and opens the coding tab. Run after `npm run build`.
// Needs ffmpeg on PATH and Chrome/Chromium (set CHROME_PATH or run
// `npx playwright install chromium`).
//   node scripts/demo-gif.mjs            writes assets/demo.gif (target: under 3 MB)
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from './lib/data.mjs';

const PUBLIC = join(ROOT, 'public');
const TMP = join(ROOT, '.demo-frames');
const OUT = join(ROOT, 'assets', 'demo.gif');
const W = 1200;
const H = 720;
const GIF_WIDTH = 960;
const FPS = 12;

if (!existsSync(join(PUBLIC, 'index.html'))) {
  console.error('public/ is empty. Run `npm run build` first.');
  process.exit(1);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = createServer((req, res) => {
  let file = join(PUBLIC, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(4179, '127.0.0.1', r));

const { chromium } = await import('playwright');
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({ viewport: { width: W, height: H }, colorScheme: 'light', deviceScaleFactor: 1 });

// A drawn cursor, because screenshots do not include the real one.
const CURSOR = `(() => {
  const c = document.createElement('div');
  c.id = 'demo-cursor';
  c.innerHTML = '<svg width="24" height="30" viewBox="0 0 24 30"><path d="M3 2.5v21l5.6-5.2 3.8 8.6 3.6-1.6-3.8-8.4H19z" fill="#16171A" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  Object.assign(c.style, { position: 'fixed', left: '0', top: '0', zIndex: '2147483647', pointerEvents: 'none', transform: 'translate(760px,560px)', transition: 'transform .7s cubic-bezier(.3,.7,.2,1)', viewTransitionName: 'demo-cursor' });
  document.body.appendChild(c);
  window.__ring = (x, y) => {
    const r = document.createElement('div');
    Object.assign(r.style, { position: 'fixed', left: (x - 18) + 'px', top: (y - 18) + 'px', width: '36px', height: '36px', borderRadius: '50%', border: '2px solid #4B37D1', zIndex: '2147483646', pointerEvents: 'none' });
    document.body.appendChild(r);
    r.animate([{ transform: 'scale(.4)', opacity: 1 }, { transform: 'scale(1.3)', opacity: 0 }], { duration: 450, easing: 'ease-out' }).onfinish = () => r.remove();
  };
})();`;

async function moveTo(locator, dx = 0.5) {
  const box = await locator.boundingBox();
  const x = Math.round(box.x + box.width * dx);
  const y = Math.round(box.y + box.height / 2);
  await page.evaluate(([x, y]) => { document.getElementById('demo-cursor').style.transform = `translate(${x - 3}px,${y - 2}px)`; }, [x, y]);
  await page.waitForTimeout(820);
  return [x, y];
}
async function clickOn(locator, dx) {
  const [x, y] = await moveTo(locator, dx);
  await page.evaluate(([x, y]) => window.__ring(x, y), [x, y]);
  await page.mouse.click(x, y);
}

await page.goto('http://127.0.0.1:4179/', { waitUntil: 'domcontentloaded' });
await page.evaluate(CURSOR);

const frames = [];
let recording = true;
const t0 = Date.now();
const recorder = (async () => {
  while (recording) {
    const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
    frames.push([Date.now() - t0, buf]);
  }
})();

await page.waitForTimeout(3200);                          // the receipt prints and gets stamped
await clickOn(page.locator('#q'), 0.25);
await page.waitForTimeout(250);
await page.keyboard.type('video', { delay: 170 });
await page.waitForTimeout(500);
await page.keyboard.press('Enter');                       // scrolls to the filtered catalog
await page.waitForTimeout(2300);
await clickOn(page.locator('#reset'));
await page.waitForTimeout(1100);
await clickOn(page.locator('.tab[data-cat="coding"]'));
await page.waitForTimeout(2600);
recording = false;
await recorder;
await browser.close();
server.close();

// Frames arrive at an uneven rate, so each one is held until the next arrived;
// ffmpeg then resamples to a steady frame rate.
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
const list = [];
frames.forEach(([t, buf], i) => {
  const name = `f${String(i).padStart(4, '0')}.jpg`;
  writeFileSync(join(TMP, name), buf);
  const next = frames[i + 1] ? frames[i + 1][0] : t + 1200; // hold the last frame
  list.push(`file '${name}'`, `duration ${((next - t) / 1000).toFixed(3)}`);
});
list.push(`file 'f${String(frames.length - 1).padStart(4, '0')}.jpg'`);
writeFileSync(join(TMP, 'list.txt'), list.join('\n'));

const filter = `fps=${FPS},scale=${GIF_WIDTH}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`;
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(TMP, 'list.txt'), '-vf', filter, '-loop', '0', OUT]);
rmSync(TMP, { recursive: true, force: true });

const seconds = (frames.at(-1)[0] / 1000).toFixed(1);
const mb = (statSync(OUT).size / 1048576).toFixed(2);
console.log(`demo.gif: ${frames.length} frames captured over ${seconds}s (${(frames.length / seconds).toFixed(1)} fps), ${mb} MB`);
if (statSync(OUT).size > 3 * 1048576) console.warn('Warning: over 3 MB. Lower GIF_WIDTH or FPS.');
