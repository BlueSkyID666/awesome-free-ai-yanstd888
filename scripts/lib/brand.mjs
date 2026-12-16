// Brand system for Awesome Free AI: "Every free AI, with receipts."
//
// The thermal receipt is the one decorative object. It lists what you get for
// $0.00, and a violet date stamp says when it was checked. Everything else
// stays quiet. Shared by the README banner, the social preview and the
// per-page Open Graph images so they cannot drift apart.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import opentype from 'opentype.js';
import { ROOT, REPO_SLUG } from './data.mjs';

export const TOKENS = {
  light: { page: '#F4F5F2', sheet: '#FFFFFF', ink: '#16171A', graphite: '#5C6068', rule: '#D8DAD4', stamp: '#4B37D1', alarm: '#B3261E', slot: '#16171A', print: '#16171A', printSoft: '#6B6F76' },
  dark: { page: '#0F1012', sheet: '#E9E9E4', ink: '#ECEDE9', graphite: '#A0A4AC', rule: '#2A2C30', stamp: '#A89BFF', alarm: '#FF7B70', slot: '#000000', print: '#16171A', printSoft: '#5C6068' },
};

export const FONT_TEXT = 'Atkinson Hyperlegible Next';
export const FONT_MONO = 'Atkinson Hyperlegible Mono';
export const MONO_ADVANCE = 0.632; // em, measured from the font

export const TTF_FILES = ['next-400', 'next-700', 'next-800', 'mono-400', 'mono-700'].map((f) => join(ROOT, 'site', 'fonts', 'ttf', `${f}.ttf`));

const fontCache = new Map();
function font(file) {
  if (!fontCache.has(file)) {
    const b = readFileSync(join(ROOT, 'site', 'fonts', 'ttf', `${file}.ttf`));
    fontCache.set(file, opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
  }
  return fontCache.get(file);
}

/** Width of a string in px, measured with the real font. */
export function measure(text, size, weight = 400, mono = false) {
  const file = mono ? (weight >= 700 ? 'mono-700' : 'mono-400') : weight >= 800 ? 'next-800' : weight >= 700 ? 'next-700' : 'next-400';
  return font(file).getAdvanceWidth(String(text), size);
}

/** Greedy word wrap to a pixel width. Returns at most maxLines lines; the last one gets an ellipsis if cut. */
export function wrap(text, size, weight, width, maxLines = 3) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (measure(next, size, weight) <= width) cur = next;
    else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last.length && measure(`${last}…`, size, weight) > width) last = last.slice(0, -1).trimEnd();
  kept[maxLines - 1] = `${last}…`;
  return kept;
}

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Fit a mono string into n characters. */
export function fitMono(text, chars) {
  const s = String(text ?? '');
  return s.length <= chars ? s : `${s.slice(0, chars - 1)}…`;
}

/** Path of a receipt sheet: straight top, zigzag torn bottom. */
export function receiptPath(x, y, w, h, tooth = 14, depth = 7) {
  const yb = y + h;
  const n = Math.max(2, Math.round(w / tooth));
  const t = w / n;
  let d = `M${x} ${y}H${x + w}V${yb}`;
  for (let i = 0; i < n; i++) {
    d += `L${(x + w - (i + 0.5) * t).toFixed(2)} ${yb + depth}L${(x + w - (i + 1) * t).toFixed(2)} ${yb}`;
  }
  return `${d}Z`;
}

/** The violet date stamp. Two lines of text inside a double border, rotated like a hand stamp. */
export function stampSvg({ cx, cy, l1, l2, color, rotate = -9, scale = 1, cls = 'stamp', filterId = 'ink' }) {
  const s1 = 26 * scale;
  const s2 = 17 * scale;
  const tw1 = measure(l1, s1, 800) + s1 * 0.08 * (l1.length - 1);
  const tw2 = measure(l2, s2, 700) + s2 * 0.06 * (l2.length - 1);
  const w = Math.max(tw1, tw2) + 48 * scale;
  const h = 78 * scale;
  const x = -w / 2;
  const y = -h / 2;
  return `<g class="${cls}" transform="translate(${cx} ${cy}) rotate(${rotate})"><g filter="url(#${filterId})" fill="none" stroke="${color}">
<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${10 * scale}" stroke-width="${3.2 * scale}"/>
<rect x="${x + 6 * scale}" y="${y + 6 * scale}" width="${w - 12 * scale}" height="${h - 12 * scale}" rx="${6 * scale}" stroke-width="${1.4 * scale}"/>
<text x="0" y="${-2 * scale}" text-anchor="middle" font-family="${FONT_TEXT}" font-weight="800" font-size="${s1}" letter-spacing="${s1 * 0.08}" fill="${color}" stroke="none">${esc(l1)}</text>
<text x="0" y="${24 * scale}" text-anchor="middle" font-family="${FONT_TEXT}" font-weight="700" font-size="${s2}" letter-spacing="${s2 * 0.06}" fill="${color}" stroke="none">${esc(l2)}</text>
</g></g>`;
}

/** Ink texture for stamps: a slight edge roughness, no noise fields. */
export function inkFilter(id = 'ink') {
  return `<filter id="${id}" x="-10%" y="-20%" width="120%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" xChannelSelector="R" yChannelSelector="G" result="d"/><feComponentTransfer in="d"><feFuncA type="linear" slope="0.92"/></feComponentTransfer></filter>`;
}

/**
 * Receipt content as SVG text lines.
 * rows: [{ type: 'center'|'item'|'rule'|'total'|'note', left, right, weight, size, color }]
 */
export function receiptLines({ x, y, w, rows, theme, pad = 24, size = 20, lh = 30 }) {
  const t = TOKENS[theme];
  const out = [];
  let cy = y + pad + size;
  for (const r of rows) {
    const s = r.size || size;
    const fw = r.weight || 400;
    const color = r.color || t.print;
    if (r.type === 'rule') {
      const ry = cy - s * 0.35;
      out.push(`<line x1="${x + pad}" y1="${ry}" x2="${x + w - pad}" y2="${ry}" stroke="${t.print}" stroke-width="1.4" stroke-dasharray="5 5" opacity=".55"/>`);
      cy += r.gap ?? lh * 0.8;
      continue;
    }
    if (r.type === 'center') {
      out.push(`<text x="${x + w / 2}" y="${cy}" text-anchor="middle" font-family="${FONT_MONO}" font-weight="${fw}" font-size="${s}" fill="${color}">${esc(r.left)}</text>`);
    } else {
      out.push(`<text x="${x + pad}" y="${cy}" font-family="${FONT_MONO}" font-weight="${fw}" font-size="${s}" fill="${color}">${esc(r.left)}</text>`);
      if (r.right != null) out.push(`<text x="${x + w - pad}" y="${cy}" text-anchor="end" font-family="${FONT_MONO}" font-weight="${fw}" font-size="${s}" fill="${color}">${esc(r.right)}</text>`);
    }
    cy += r.lh || (s > size ? s * 1.5 : lh);
  }
  return { svg: out.join('\n'), bottom: cy - lh + pad * 0.9 };
}

/** Small brand mark: a receipt with a stamp dot. Used as favicon and wordmark icon. */
export function markSvg({ x = 0, y = 0, size = 32, ink = '#16171A', paper = '#FFFFFF', stamp = '#4B37D1' } = {}) {
  const s = size / 32;
  const p = (v) => (v * s).toFixed(2);
  return `<g transform="translate(${x} ${y})"><path d="M${p(6)} ${p(3)}H${p(26)}V${p(27)}L${p(23.5)} ${p(29.5)}L${p(21)} ${p(27)}L${p(18.5)} ${p(29.5)}L${p(16)} ${p(27)}L${p(13.5)} ${p(29.5)}L${p(11)} ${p(27)}L${p(8.5)} ${p(29.5)}L${p(6)} ${p(27)}Z" fill="${paper}" stroke="${ink}" stroke-width="${p(2)}" stroke-linejoin="round"/><path d="M${p(10.5)} ${p(10)}H${p(21.5)}M${p(10.5)} ${p(15)}H${p(18)}" stroke="${ink}" stroke-width="${p(2)}" stroke-linecap="round"/><circle cx="${p(20.5)}" cy="${p(21)}" r="${p(3.6)}" fill="${stamp}"/></g>`;
}

/**
 * README banner and social preview.
 * variant: 'light' | 'dark'; animated: CSS printing animation (README only);
 * fontCss: @font-face rules with embedded data URIs (README only; resvg uses TTF files).
 */
export function bannerSvg({ width = 1280, height = 580, variant = 'light', animated = false, fontCss = '', withUrl = false, rounded = true }) {
  const t = TOKENS[variant];
  const left = 84;
  // Receipt geometry
  const rw = 400;
  const rx = width - rw - 96;
  // Headline size: as large as the space left of the receipt allows.
  const fit = Math.floor((rx - left - 56) / measure('Every free AI,', 1, 800));
  const headSize = Math.min(height >= 600 ? 100 : 92, fit);
  const head1 = (height >= 600 ? 268 : 238) - (92 - Math.min(92, headSize)) * 0.6;
  const head2 = head1 + headSize * 0.98;
  const subY = head2 + 70;
  const slotY = 62;
  const paperTop = slotY + 8;
  const rows = [
    { type: 'center', left: 'AWESOME FREE AI', weight: 700, size: 22, lh: 30 },
    { type: 'center', left: REPO_SLUG, size: 16, color: t.printSoft, lh: 30 },
    { type: 'rule' },
    { type: 'item', left: 'LLM API calls', right: '$0.00' },
    { type: 'item', left: 'Coding agents', right: '$0.00' },
    { type: 'item', left: 'Image generations', right: '$0.00' },
    { type: 'item', left: 'Video credits', right: '$0.00' },
    { type: 'item', left: 'Text to speech', right: '$0.00' },
    { type: 'item', left: 'GPU notebook hours', right: '$0.00' },
    { type: 'rule' },
    { type: 'item', left: 'TOTAL', right: '$0.00', weight: 700, size: 27, lh: 42 },
    { type: 'item', left: 'Every line has a source.', size: 16, color: t.printSoft, lh: 96 },
  ];
  const lines = receiptLines({ x: rx, y: paperTop, w: rw, rows, theme: variant });
  const paperH = Math.round(lines.bottom - paperTop + 8);
  // The stamp is ink on paper, so it keeps the light-theme ink in both variants.
  const stamp = stampSvg({ cx: rx + rw - 118, cy: lines.bottom - 44, l1: 'CHECKED', l2: 'EVERY DAY', color: TOKENS.light.stamp, rotate: -8, cls: 'stamp' });

  // Printing: a cover in the page colour slides down in steps, uncovering the
  // receipt line by line in reading order. Then the stamp lands. Plays once.
  const coverH = height - paperTop;
  const anim = animated
    ? `<style>
.cover{animation:print 2.2s steps(20,end) .3s both}
.stamp{transform-box:fill-box;transform-origin:center;animation:press .36s cubic-bezier(.2,1.5,.45,1) 2.6s both}
@keyframes print{from{transform:translateY(0)}to{transform:translateY(${coverH}px)}}
@keyframes press{from{opacity:0;scale:1.9}70%{opacity:1}to{opacity:1;scale:1}}
@media (prefers-reduced-motion:reduce){.cover{animation:none;display:none}.stamp{animation:none}}
</style>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Awesome Free AI. Every free AI, with receipts: what's free, the catch, the source, and the day we checked it.">
<defs>
${fontCss ? `<style>${fontCss}</style>` : ''}
${anim}
${inkFilter('ink')}
<clipPath id="feedwin"><rect x="${rx - 20}" y="${paperTop}" width="${rw + 40}" height="${height - paperTop}"/></clipPath>
<filter id="paperShadow" x="-20%" y="-10%" width="140%" height="130%"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#000" flood-opacity="${variant === 'dark' ? 0.55 : 0.16}"/></filter>
</defs>
<rect width="${width}" height="${height}" rx="${rounded ? 28 : 0}" fill="${t.page}"/>
${markSvg({ x: left, y: 82, size: 34, ink: t.ink, paper: variant === 'dark' ? t.page : '#FFFFFF', stamp: t.stamp })}
<text x="${left + 48}" y="110" font-family="${FONT_TEXT}" font-weight="700" font-size="27" fill="${t.ink}">Awesome Free AI</text>
<text x="${left}" y="${head1}" font-family="${FONT_TEXT}" font-weight="800" font-size="${headSize}" letter-spacing="${-headSize * 0.025}" fill="${t.ink}">Every free AI,</text>
<text x="${left}" y="${head2}" font-family="${FONT_TEXT}" font-weight="800" font-size="${headSize}" letter-spacing="${-headSize * 0.025}" fill="${t.ink}">with receipts.</text>
<text x="${left}" y="${subY}" font-family="${FONT_TEXT}" font-weight="400" font-size="28" fill="${t.graphite}">What's free, the catch, the source,</text>
<text x="${left}" y="${subY + 40}" font-family="${FONT_TEXT}" font-weight="400" font-size="28" fill="${t.graphite}">and the day we checked it.</text>
${withUrl ? `<text x="${left}" y="${height - 64}" font-family="${FONT_TEXT}" font-weight="700" font-size="22" fill="${t.ink}">github.com/${REPO_SLUG}</text>` : ''}
<g clip-path="url(#feedwin)"><g class="paper"><g filter="url(#paperShadow)"><path d="${receiptPath(rx, paperTop, rw, paperH)}" fill="${t.sheet}"/></g>
${lines.svg}
${stamp}
</g>${animated ? `<rect class="cover" x="${rx - 20}" y="${paperTop}" width="${rw + 40}" height="${coverH}" fill="${t.page}"/>` : ''}</g>
<rect x="${rx - 24}" y="${slotY}" width="${rw + 48}" height="16" rx="8" fill="${t.slot}"/>
<rect x="${rx - 8}" y="${slotY + 6}" width="${rw + 16}" height="4" rx="2" fill="${variant === 'dark' ? '#2A2C30' : '#3A3C40'}"/>
</svg>
`;
}
