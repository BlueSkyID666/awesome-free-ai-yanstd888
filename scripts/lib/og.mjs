// Open Graph images (1200x630 PNG) for every page, drawn from the data with
// the same receipt as the banner. Rendered with resvg and the bundled TTFs, so
// CI needs no browser.
import { Resvg } from '@resvg/resvg-js';
import { TOKENS, TTF_FILES, FONT_TEXT, esc, wrap, receiptPath, receiptLines, stampSvg, inkFilter, markSvg, fitMono, bannerSvg } from './brand.mjs';

const W = 1200;
const H = 630;
const t = TOKENS.light;

function render(svg) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: W }, font: { fontFiles: TTF_FILES, loadSystemFonts: false, defaultFontFamily: FONT_TEXT } }).render().asPng();
}

function receipt({ rows, stamp }) {
  const rw = 360;
  const rx = W - rw - 64;
  const slotY = 46;
  const paperTop = slotY + 8;
  const lines = receiptLines({ x: rx, y: paperTop, w: rw, rows, theme: 'light', size: 19, lh: 29 });
  const extra = stamp ? 86 : 10;
  const paperH = Math.min(H - paperTop - 26, Math.round(lines.bottom - paperTop + extra));
  return `<filter id="ps" x="-20%" y="-10%" width="140%" height="130%"><feDropShadow dx="0" dy="12" stdDeviation="12" flood-color="#000" flood-opacity=".15"/></filter>
<g filter="url(#ps)"><path d="${receiptPath(rx, paperTop, rw, paperH, 14, 7)}" fill="#FFFFFF"/></g>
${lines.svg}
${stamp ? stampSvg({ cx: rx + rw - 112, cy: paperTop + paperH - 50, l1: stamp[0], l2: stamp[1], color: t.stamp, rotate: -8, scale: 0.92 }) : ''}
<rect x="${rx - 22}" y="${slotY}" width="${rw + 44}" height="15" rx="7.5" fill="${t.slot}"/>
<rect x="${rx - 8}" y="${slotY + 5.5}" width="${rw + 16}" height="4" rx="2" fill="#3A3C40"/>`;
}

function card({ title, answer, detail, status, statusOk, rows, stamp }) {
  const left = 72;
  const width = 600;
  let size = 68;
  let titleLines = wrap(title, size, 800, width, 3);
  while (titleLines.length > 2 && size > 50) {
    size -= 4;
    titleLines = wrap(title, size, 800, width, 3);
  }
  const lh = size * 1.04;
  let y = 156 + size;
  const parts = [];
  for (const l of titleLines) {
    parts.push(`<text x="${left}" y="${y}" font-family="${FONT_TEXT}" font-weight="800" font-size="${size}" letter-spacing="${-size * 0.025}" fill="${t.ink}">${esc(l)}</text>`);
    y += lh;
  }
  y += 14;
  for (const l of wrap(answer, 30, 400, width, 3)) {
    parts.push(`<text x="${left}" y="${y}" font-family="${FONT_TEXT}" font-weight="400" font-size="30" fill="${t.graphite}">${esc(l)}</text>`);
    y += 40;
  }
  if (detail) {
    y += 8;
    for (const l of wrap(detail, 26, 700, width, 2)) {
      parts.push(`<text x="${left}" y="${y}" font-family="${FONT_TEXT}" font-weight="700" font-size="26" fill="${t.ink}">${esc(l)}</text>`);
      y += 36;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>${inkFilter('ink')}</defs>
<rect width="${W}" height="${H}" fill="${t.page}"/>
${markSvg({ x: left, y: 52, size: 32, ink: t.ink, paper: '#FFFFFF', stamp: t.stamp })}
<text x="${left + 46}" y="78" font-family="${FONT_TEXT}" font-weight="700" font-size="25" fill="${t.ink}">Awesome Free AI</text>
${parts.join('\n')}
${status ? `<text x="${left}" y="${H - 58}" font-family="${FONT_TEXT}" font-weight="700" font-size="24" fill="${statusOk ? t.stamp : t.graphite}">${esc(status)}</text>` : ''}
${receipt({ rows, stamp })}
</svg>`;
}

const yn = (v, yes = 'Yes', no = 'No') => (v === true ? yes : v === false ? no : '?');

export function ogService(e, { verified, checkedShort }) {
  const r = e.requires || {};
  const rows = [
    { type: 'center', left: fitMono(e.name.toUpperCase(), 25), weight: 700, size: 20, lh: 28 },
    { type: 'center', left: 'free plan receipt', size: 14, color: t.printSoft, lh: 26 },
    { type: 'rule' },
    { type: 'item', left: 'Type', right: { permanent: 'Renews', credits: 'Credits', trial: 'One-time', 'open-source': 'Open source' }[e.free_type] },
    { type: 'item', left: 'Card', right: e.free_type === 'open-source' ? 'No' : yn(r.credit_card, 'Needed', 'No') },
    { type: 'item', left: 'Phone', right: e.free_type === 'open-source' ? 'No' : yn(r.phone, 'Needed', 'No') },
  ];
  if (e.api) rows.push({ type: 'item', left: 'API', right: e.api.openai_compatible ? 'OpenAI-style' : 'Own format' });
  if (e.ninerouterx_id) rows.push({ type: 'item', left: '9RouterX', right: 'Built in' });
  rows.push({ type: 'rule' }, { type: 'item', left: 'PRICE', right: '$0.00', weight: 700, size: 25, lh: 38 });
  const a = e.free_type === 'open-source' ? `Yes. Open source and free to run yourself.` : e.free_type === 'trial' ? `Partly. A one-time credit, not a renewing free tier.` : `Yes. ${e.free_type === 'credits' ? 'Free credits that renew.' : 'A free tier that renews.'}`;
  return render(card({
    title: `Is ${e.name} free?`,
    answer: a,
    detail: e.limits ? `Limits: ${e.limits}` : null,
    status: verified ? `Checked ${checkedShort}` : 'Not verified yet',
    statusOk: verified,
    rows,
    stamp: verified ? ['CHECKED', checkedShort.toUpperCase()] : null,
  }));
}

export function ogCategory(c, list, { verifiedCount }) {
  const rows = [
    { type: 'center', left: fitMono(c.title.en.toUpperCase(), 25), weight: 700, size: 20, lh: 28 },
    { type: 'center', left: `${list.length} services`, size: 14, color: t.printSoft, lh: 26 },
    { type: 'rule' },
    ...list.slice(0, 7).map((e) => ({ type: 'item', left: fitMono(e.name, 19), right: '$0.00' })),
    { type: 'rule' },
    { type: 'item', left: 'TOTAL', right: '$0.00', weight: 700, size: 25, lh: 38 },
  ];
  return render(card({
    title: c.h1,
    answer: `${list.length} options compared, with sources and the date each was checked.`,
    detail: null,
    status: verifiedCount ? `${verifiedCount} of ${list.length} verified by a person` : null,
    statusOk: Boolean(verifiedCount),
    rows,
    stamp: null,
  }));
}

export function ogPage({ title, answer, categories, byCat }) {
  const rows = [
    { type: 'center', left: 'AWESOME FREE AI', weight: 700, size: 20, lh: 28 },
    { type: 'rule' },
    ...categories.slice(0, 8).map((c) => ({ type: 'item', left: `${String(byCat.get(c.id)?.length || 0).padStart(2, ' ')} ${fitMono(c.title.en, 16)}`, right: '$0.00' })),
    { type: 'rule' },
    { type: 'item', left: 'TOTAL', right: '$0.00', weight: 700, size: 25, lh: 38 },
  ];
  return render(card({ title, answer, detail: null, status: null, rows, stamp: null }));
}

export function ogHome() {
  return render(bannerSvg({ width: W, height: H, variant: 'light', withUrl: true, rounded: false }));
}
