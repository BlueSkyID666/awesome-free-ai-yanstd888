#!/usr/bin/env node
// Weekly digest: new entries, changed terms, services that went down.
// Writes status/digest.en.md (GitHub Release body) and status/digest.id.md
// (Telegram, Indonesian), and sends the Telegram one when asked.
//
//   node scripts/digest.mjs                     write both files
//   node scripts/digest.mjs --days=14           custom window
//   node scripts/digest.mjs --telegram          also send to TELEGRAM_CHAT_ID with TELEGRAM_BOT_TOKEN
//   node scripts/digest.mjs --telegram --dry    print the Telegram payload instead of sending
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, SITE_URL, REPO_URL, loadEntries, loadHealth, displayStatus, today, daysBetween } from './lib/data.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const DAYS = Number(args.days || 7);
const now = args.today || today();
const health = loadHealth();
const all = loadEntries();
const within = (d) => d && daysBetween(d, now) >= 0 && daysBetween(d, now) < DAYS;

const added = all.filter((e) => e.status !== 'dead' && within(e.added)).sort((a, b) => a.name.localeCompare(b.name));
const changed = all.filter((e) => e.status === 'changed' && within(e.status_since));
const gone = all.filter((e) => e.status === 'dead' && within(e.status_since));
const down = all.filter((e) => e.status !== 'dead' && displayStatus(e, health) === 'down');
const reverified = all.filter((e) => e.status === 'active' && within(e.last_verified) && !within(e.added));

const page = (e) => `${SITE_URL}/s/${e.id}/`;

function markdown(lang) {
  const L = lang === 'id'
    ? { title: `Update AI gratis minggu ini (${now})`, added: 'Baru masuk daftar', changed: 'Syarat gratis berubah', gone: 'Sudah tidak gratis', down: 'Sedang tidak bisa diakses', re: 'Diverifikasi ulang', none: 'Tidak ada perubahan minggu ini.', more: 'Daftar lengkap', join: 'Gabung' }
    : { title: `Free AI this week (${now})`, added: 'New', changed: 'Free terms changed', gone: 'No longer free', down: 'Currently unreachable', re: 'Re-verified', none: 'No changes this week.', more: 'Full list', join: 'Join' };
  const sec = (title, list) => (list.length ? `### ${title}\n\n${list.map((e) => `- [${e.name}](${page(e)}): ${e.summary}${e.limits ? ` (${e.limits})` : ''}`).join('\n')}\n` : '');
  const body = [sec(L.added, added), sec(L.changed, changed), sec(L.gone, gone), sec(L.down, down), sec(L.re, reverified.slice(0, 10))].filter(Boolean).join('\n');
  return `## ${L.title}\n\n${body || L.none + '\n'}\n${L.more}: ${SITE_URL}/ · ${REPO_URL}\n`;
}

function telegramHtml() {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const sec = (title, list, max = 10) => (list.length ? `<b>${esc(title)}</b>\n${list.slice(0, max).map((e) => `• <a href="${page(e)}">${esc(e.name)}</a>: ${esc(e.summary)}${e.limits ? ` <i>(${esc(e.limits)})</i>` : ''}`).join('\n')}${list.length > max ? `\n…dan ${list.length - max} lainnya` : ''}\n\n` : '');
  const parts = [
    `🆓 <b>Update AI gratis minggu ini</b> (${esc(now)})\n\n`,
    sec('✨ Baru masuk daftar', added),
    sec('🟡 Syarat gratis berubah', changed),
    sec('⚰️ Sudah tidak gratis', gone),
    sec('🔴 Sedang tidak bisa diakses', down, 5),
  ];
  if (parts.slice(1).every((p) => !p)) parts.push('Tidak ada perubahan minggu ini.\n\n');
  parts.push(`📚 Daftar lengkap: ${SITE_URL}/\n⭐ Star di GitHub: ${REPO_URL}`);
  return parts.join('');
}

// Telegram caps a message at 4096 characters; split on line breaks.
function chunks(text, max = 4000) {
  const out = [];
  let cur = '';
  for (const ln of text.split('\n')) {
    if ((cur + '\n' + ln).length > max) { out.push(cur); cur = ln; } else cur = cur ? cur + '\n' + ln : ln;
  }
  if (cur) out.push(cur);
  return out;
}

mkdirSync(join(ROOT, 'status'), { recursive: true });
writeFileSync(join(ROOT, 'status', 'digest.en.md'), markdown('en'));
writeFileSync(join(ROOT, 'status', 'digest.id.md'), markdown('id'));
console.log(`Digest ${now} (${DAYS} days): ${added.length} new, ${changed.length} changed, ${gone.length} gone, ${down.length} down, ${reverified.length} re-verified.`);

if (args.telegram) {
  const html = telegramHtml();
  if (args.dry) {
    console.log(html);
  } else {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chat = process.env.TELEGRAM_CHAT_ID;
    if (!token || !chat) {
      console.error('TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are required to send.');
      process.exit(1);
    }
    const nothing = !added.length && !changed.length && !gone.length;
    if (nothing && !args.force) {
      console.log('Nothing new; not sending (use --force to send anyway).');
    } else {
      for (const text of chunks(html)) {
        const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }),
        });
        if (!res.ok) {
          console.error(`Telegram error ${res.status}: ${await res.text()}`);
          process.exit(1);
        }
      }
      console.log('Sent to Telegram.');
    }
  }
}
