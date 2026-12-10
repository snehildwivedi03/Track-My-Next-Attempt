'use strict';

// No network and no test framework: global.fetch is mocked and DRY_RUN stops emails.
// Run with:  npm test

process.env.DRY_RUN = '1';

const assert = require('assert');

const NOW = new Date('2026-12-10T08:00:00Z');
const card = (href, title, meta, due, extra = '') =>
  `<a href="${href}" class="gja-hc" title="${title}"><h3 class="gja-hc-t">${title}<b class="gja-hc-tag">New</b></h3>` +
  `<span class="gja-hc-m"><span class="gja-hc-w">${meta}</span>${due ? `<span class="gja-hc-due">${due}</span>` : ''}${extra}</span></a>`;

const PAGE = `<html><body>
  ${card('/afcat-1-2027', 'AFCAT 01/2027 Flying, Ground Duty & More', 'Defence · 284 Posts', 'Last date 11 Dec')}
  ${card('/cds-1-2027', 'UPSC CDS I 2027 Recruitment', 'UPSC · 451 Posts', 'Last date 22 Dec')}
  ${card('/cds-2-2026', 'UPSC CDS II 2026 Recruitment', 'UPSC · 400 Posts', 'Last date 22 Jun')}
  ${card('/rrb-alp', 'RRB ALP Recruitment 2026', 'Railway · 9970 Posts', 'Last date 5 Jan')}
  ${card('/sbi-po', 'SBI PO Recruitment 2026', 'Banking · 600 Posts', 'Last date 3 Dec')}
  ${card('/sbi-so', 'SBI Specialist Officer Recruitment 2026', 'Banking · 60 Posts', 'Last date 20 Dec')}
  ${card('/tgt', 'Sainik School Kapurthala TGT Maths Recruitment 2026', 'Defence · 2 Posts', 'Last date 11 Jan 2027')}
  ${card('/up-si', 'UP Police SI Recruitment 2026', 'Uttar Pradesh · Graduate · 4000 Posts', 'Last date 30 Dec')}
  ${card('/exam-date', 'SSC CGL Exam Date 2026', 'SSC', '')}
  ${card('/other-admit', 'CSIR NEIST Driver Admit Card 2026', 'Central Govt', '', '<span class="gja-hc-type">Admit Card</span><span class="gja-hc-when">Updated 8 Dec</span>')}
  ${card('/cds-admit', 'UPSC CDS Admit Card 2026', 'UPSC', '', '<span class="gja-hc-type">Admit Card</span><span class="gja-hc-when">Updated 1 Oct</span>')}
  ${card('/chsl-admit', 'SSC CHSL Tier-I Admit Card 2026', 'SSC', '', '<span class="gja-hc-type">Admit Card</span><span class="gja-hc-when">Updated 8 Dec</span>')}
</body></html>`;

const TB_PAGE = `<html><body>
  <a href="https://testbook.com/news/afcat-1-2027-notification-pdf-out/">AFCAT Notification 2027 Out @afcat.edcil.co.in, For 284 IAF AFCAT 1 Vacancies</a>
  <a href="https://testbook.com/news/afcat-1-2027-notification-pdf-out/">AFCAT 1 2027</a>
  <a href="https://testbook.com/news/ibps-so-result/">IBPS SO Mains Result 2026 Out</a>
  <a href="https://testbook.com/news/random-job/">Some Random State Recruitment 2026 Notification</a>
  <a href="https://testbook.com/ssc-chsl">SSC CHSL Recruitment Course Page Notification</a>
</body></html>`;

const DETAIL = {
  'https://testbook.com/news/afcat-1-2027-notification-pdf-out/': 'Last Date to Apply for AFCAT 11th December 2026. The exam will be held on 31st January 2027.',
};

global.fetch = async (url) => {
  const u = String(url);
  let html;
  if (u.startsWith('https://govtjobsalert.in/')) html = u.endsWith('/govt-jobs/') ? PAGE : '<html></html>';
  else if (u === 'https://testbook.com/news/defence-jobs/') html = TB_PAGE;
  else if (u.startsWith('https://testbook.com/news/') && u.endsWith('-jobs/')) html = '<html></html>';
  else if (DETAIL[u]) html = `<html><body>${DETAIL[u]}</body></html>`;
  else throw new Error('unexpected fetch: ' + u);
  return { ok: true, status: 200, text: async () => html, arrayBuffer: async () => Buffer.from(html) };
};

const { categorize, matchExam, isUpdatePost } = require('../src/categories');
const { collectListings, editionOf } = require('../src/feeds');
const { merge, emailPending } = require('../src/track');
const { buildDigest } = require('../src/email');
const { prune } = require('../src/store');
const { dueDate, newestDate, applicationDeadline, isApplicationClosed, examDate, hasPassed, cleanState } = require('../src/cleaner');

const pass = (m) => console.log('PASS:', m);

(async () => {
  // 1. Categories come from the aggregator label first, then keywords.
  assert.strictEqual(categorize('Anything 2026', 'Railway'), 'railway');
  assert.strictEqual(categorize('SBI PO 2026', ''), 'banking');
  assert.strictEqual(categorize('RRB NTPC 2026', ''), 'railway');
  assert.strictEqual(categorize('IBPS RRB PO 2026', ''), 'banking', 'IBPS RRB is banking, not railway');
  assert.strictEqual(categorize('UP Police SI Recruitment', 'Uttar Pradesh'), 'police');
  assert.strictEqual(categorize('Gram Panchayat Clerk Recruitment', 'Bihar'), 'state');
  assert.strictEqual(categorize('Sainik School TGT Maths', 'Defence'), 'teaching');
  assert.strictEqual(categorize('ESIC Insurance Medical Officer', 'Banking'), 'medical');
  assert.strictEqual(categorize('Odd Office Notice', 'Central Govt'), 'central');
  pass('category detection');

  // 2. Update posts are not notifications unless they also read like one.
  assert.strictEqual(isUpdatePost('SSC CGL Exam Date 2026'), true);
  assert.strictEqual(isUpdatePost('UPSC Civil Services Interview Schedule 2026'), true);
  assert.strictEqual(isUpdatePost('BARC Notification 2027 Out, Check Scientist Exam Dates'), false);
  pass('update posts filtered');

  // 3. Editions of twice-yearly exams are read from every title style.
  assert.strictEqual(editionOf('AFCAT 01/2027 Flying'), '1');
  assert.strictEqual(editionOf('UPSC CDS II 2026 Admit Card'), '2');
  assert.strictEqual(editionOf('UPSC NDA & NA I 2027'), '1');
  assert.strictEqual(editionOf('AFCAT Notification 2027 Out, 284 IAF AFCAT 1 Vacancies'), '1');
  assert.strictEqual(editionOf('AFCAT 2027 Notification'), '', '2027 is a year, not edition 2');
  assert.ok(matchExam('SSC CGL 2026') && matchExam('SSC CGL 2026').id === 'SSC CGL');
  pass('edition parsing');

  // 4. Collection: structured cards + generic links, one entry per notification.
  const items = await collectListings(NOW);
  const by = (re) => items.filter((i) => re.test(i.title));
  assert.strictEqual(by(/AFCAT/).length, 1, 'AFCAT listed on two sites is ONE entry');
  assert.strictEqual(by(/AFCAT/)[0].site, 'govtjobsalert', 'structured card wins over bare link');
  assert.strictEqual(by(/AFCAT/)[0].closesOn.slice(0, 10), '2026-12-11');
  assert.strictEqual(by(/AFCAT/)[0].posts, 284);
  assert.strictEqual(by(/CDS I 2027/).length, 1, 'newest CDS cycle kept');
  assert.strictEqual(by(/CDS I 2027/)[0].category, 'defence', 'CDS is filed under Defence, not UPSC');
  assert.strictEqual(by(/CDS II 2026/).length, 0, 'older CDS cycle superseded');
  assert.strictEqual(by(/SBI PO/).length, 0, 'closed application (3 Dec) dropped');
  assert.strictEqual(by(/Specialist Officer/).length, 1);
  assert.strictEqual(by(/RRB ALP/)[0].closesOn.slice(0, 10), '2027-01-05', 'yearless "5 Jan" in December is next year');
  assert.strictEqual(by(/CGL Exam Date/).length, 0, 'exam-date post dropped');
  assert.strictEqual(by(/Result/i).length, 0, 'results dropped');
  assert.strictEqual(by(/Random State/).length, 0, 'unknown exam on a generic feed is not trusted');
  assert.strictEqual(by(/CSIR NEIST/).length, 0, 'admit card of a minor recruitment dropped');
  assert.strictEqual(by(/CDS Admit/).length, 0, 'stale admit card dropped');
  assert.strictEqual(by(/CHSL/).length, 1, 'fresh admit card for a major exam kept');
  assert.ok(by(/CHSL/)[0].admitCard);
  assert.strictEqual(by(/Sainik/)[0].category, 'teaching');
  assert.strictEqual(by(/UP Police/)[0].category, 'police');
  pass('collection, dedupe, supersession, lifecycle');

  // 5. First run records what is open without emailing it.
  const state = { records: {} };
  const first = items.filter((i) => !/CHSL/.test(i.title));
  await merge(state, first, true);
  assert.ok(Object.values(state.records).every((r) => r.emailed), 'baseline entries are not emailed');
  assert.strictEqual(await emailPending(state), 0);
  pass('baseline run sends nothing');

  // 6. A new notification becomes a pending record and goes out in ONE digest.
  const more = [
    { key: 'k1', title: 'SSC GD Recruitment 2027', url: 'https://x.test/1', site: 'govtjobsalert', category: 'ssc', admitCard: false, posts: 100, closesOn: '2027-01-20T00:00:00.000Z', examDate: null, exam: null },
    { key: 'k2', title: 'IBPS Clerk Recruitment 2027', url: 'https://x.test/2', site: 'govtjobsalert', category: 'banking', admitCard: false, posts: null, closesOn: '2027-01-21T00:00:00.000Z', examDate: null, exam: null },
  ];
  await merge(state, more, false);
  const pending = Object.values(state.records).filter((r) => !r.emailed);
  assert.strictEqual(pending.length, 2);
  const mail = buildDigest(pending);
  assert.ok(/^2 new govt notifications/.test(mail.subject), mail.subject);
  assert.ok(mail.text.includes('https://x.test/1') && mail.text.includes('== Banking =='));
  assert.ok(mail.html.includes('<a href="https://x.test/2">'));
  assert.strictEqual(await emailPending(state), 2);
  assert.ok(Object.values(state.records).every((r) => r.emailed));
  assert.strictEqual(await emailPending(state), 0, 'nothing is emailed twice');
  pass('digest email, sent once');

  // 7. A failed send is retried next run instead of being lost.
  const saved = [process.env.DRY_RUN, process.env.SMTP_USER, process.env.SMTP_PASS];
  delete process.env.DRY_RUN;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  const retryState = { records: {} };
  await merge(retryState, more, false);
  assert.strictEqual(await emailPending(retryState), 0, 'send failed');
  assert.ok(Object.values(retryState.records).every((r) => !r.emailed), 'still pending');
  process.env.DRY_RUN = saved[0];
  assert.strictEqual(await emailPending(retryState), 2, 'retried once email works');
  pass('failed send is retried');

  // 8. Lifecycle: stored deadlines / exam dates retire entries; ordinal dates parse.
  assert.strictEqual(newestDate('apply by 11th June 2026', NOW).getUTCDate(), 11);
  const tgc = 'The Application Window to apply online is open from 13th May to 11th June 2026.';
  assert.strictEqual(applicationDeadline(tgc, NOW).getUTCMonth(), 5);
  assert.strictEqual(isApplicationClosed(tgc, NOW), true);
  assert.strictEqual(dueDate('Last date 5 Jan', NOW).getUTCFullYear(), 2027);
  assert.strictEqual(dueDate('Last date 11 Dec', NOW).getUTCFullYear(), 2026);
  assert.strictEqual(examDate('The exam will be held on 31 January', NOW).getUTCFullYear(), 2027, 'yearless exam date is the upcoming one');
  assert.strictEqual(hasPassed('2026-12-09T00:00:00Z', NOW), true);
  assert.strictEqual(hasPassed('2026-12-10T00:00:00Z', NOW), false, 'same day is not passed');
  const lifecycle = {
    records: {
      closed: { title: 'closed', closesOn: '2026-06-11T00:00:00.000Z', firstSeen: '2026-05-01T00:00:00Z' },
      held: { title: 'held', admitCard: true, examDate: '2026-12-01T00:00:00.000Z', firstSeen: '2026-11-25T00:00:00Z' },
      open: { title: 'open', closesOn: '2027-01-11T00:00:00.000Z', firstSeen: '2026-12-01T00:00:00Z' },
      undatedOld: { title: 'undated old', firstSeen: '2026-08-01T00:00:00Z' },
      undatedNew: { title: 'undated new', firstSeen: '2026-12-05T00:00:00Z' },
    },
  };
  assert.strictEqual(cleanState(lifecycle, NOW), 3);
  assert.deepStrictEqual(Object.keys(lifecycle.records).sort(), ['open', 'undatedNew']);
  pass('lifecycle cleaner');

  // 9. Records not listed any more are pruned; dated ones are kept longer.
  const day = 86400000;
  const pr = {
    records: {
      undated: { lastSeen: new Date(NOW - 20 * day).toISOString() },
      dated: { closesOn: '2027-01-01T00:00:00Z', lastSeen: new Date(NOW - 20 * day).toISOString() },
      ancient: { closesOn: '2027-01-01T00:00:00Z', lastSeen: new Date(NOW - 60 * day).toISOString() },
    },
  };
  prune(pr, NOW);
  assert.deepStrictEqual(Object.keys(pr.records), ['dated']);
  pass('prune window');

  console.log('\nAll tests passed.');
})().catch((err) => {
  console.error('TEST FAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
});
