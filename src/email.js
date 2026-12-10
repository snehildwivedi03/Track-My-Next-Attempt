'use strict';

const nodemailer = require('nodemailer');
const { CATEGORIES } = require('./categories');

function makeTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_USER || !SMTP_PASS) {
    throw new Error('SMTP_USER / SMTP_PASS not set (add them as GitHub Actions secrets).');
  }
  return nodemailer.createTransport({
    host: SMTP_HOST || 'smtp.gmail.com',
    port: Number(SMTP_PORT) || 465,
    secure: (Number(SMTP_PORT) || 465) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
}

const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const fmt = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

function detailLine(it) {
  const bits = [];
  if (it.admitCard) bits.push('Admit card');
  if (it.posts) bits.push(`${it.posts.toLocaleString('en-IN')} posts`);
  if (it.closesOn) bits.push(`last date ${fmt(it.closesOn)}`);
  return bits.join(' | ');
}

// One email per run, grouped by category, so a burst of new notices is one message.
function buildDigest(items, siteUrl) {
  const groups = CATEGORIES.map((c) => ({ ...c, items: items.filter((i) => i.category === c.id) })).filter((g) => g.items.length);
  const summary = groups.map((g) => `${g.label} ${g.items.length}`).join(', ');
  const subject = `${items.length} new govt notification${items.length === 1 ? '' : 's'}: ${summary}`.slice(0, 150);

  const text = [];
  const html = [];
  for (const g of groups) {
    text.push(`== ${g.label} ==`);
    html.push(`<h3 style="margin:16px 0 4px">${escHtml(g.label)}</h3><ul style="padding-left:18px;margin:0">`);
    for (const it of g.items) {
      const d = detailLine(it);
      text.push(`* ${it.title}${d ? ` (${d})` : ''}`, `  ${it.url}`);
      html.push(`<li style="margin:4px 0"><a href="${escHtml(it.url)}">${escHtml(it.title)}</a>${d ? ` <small>(${escHtml(d)})</small>` : ''}</li>`);
    }
    text.push('');
    html.push('</ul>');
  }
  const foot = 'Verify the official notification before applying.';
  text.push(foot);
  if (siteUrl) text.push(siteUrl);
  html.push(`<p style="color:#555;margin-top:16px">${foot}</p>`);

  return { subject, text: text.join('\n'), html: html.join('') };
}

async function deliver({ subject, text, html }) {
  if (process.env.DRY_RUN) {
    console.log('--- DRY RUN EMAIL ---\n' + subject + '\n' + text + '\n');
    return;
  }
  await makeTransport().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to: process.env.MAIL_TO || 'snehildwivedi03@gmail.com',
    subject,
    text,
    html,
  });
  console.log('Emailed:', subject);
}

async function sendDigest(items) {
  await deliver(buildDigest(items, process.env.SITE_URL));
}

module.exports = { buildDigest, sendDigest };
