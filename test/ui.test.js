'use strict';

// Runs public/app.js against the committed data with a stubbed DOM, so a filter
// or expiry bug on the site fails here instead of being found in the browser.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const data = {
  updatedAt: '2026-12-10T05:00:00Z',
  records: {
    a: { title: 'AFCAT 01/2027 Flying', category: 'defence', exam: 'AFCAT', quals: ['graduate'], closesOn: '2099-01-01T00:00:00Z', examDate: null, firstSeen: '2026-12-01T00:00:00Z', url: 'https://x.test/a' },
    b: { title: 'UPSC CDS I 2027', category: 'defence', exam: 'CDS', quals: ['graduate'], closesOn: '2099-01-01T00:00:00Z', examDate: null, firstSeen: '2026-12-01T00:00:00Z', url: 'https://x.test/b' },
    c: { title: 'SBI Clerk 2027', category: 'banking', exam: 'SBI Clerk', quals: ['graduate'], closesOn: null, examDate: null, firstSeen: '2026-12-02T00:00:00Z', url: 'https://x.test/c' },
    f: { title: 'IFFCO Apprentice', category: 'psu', quals: ['iti', 'diploma'], closesOn: '2099-01-01T00:00:00Z', examDate: null, firstSeen: '2026-12-03T00:00:00Z', url: 'https://x.test/f' },
    g: { title: 'Anganwadi Worker', category: 'state', quals: ['12th'], closesOn: '2099-01-01T00:00:00Z', examDate: null, firstSeen: '2026-12-03T00:00:00Z', url: 'https://x.test/g' },
    h: { title: 'Sikkim Office Notice', category: 'central', quals: [], closesOn: '2099-01-01T00:00:00Z', examDate: null, firstSeen: '2026-12-03T00:00:00Z', url: 'https://x.test/h' },
    d: { title: 'Closed Thing', category: 'ssc', closesOn: '2020-01-01T00:00:00Z', examDate: null, firstSeen: '2026-12-01T00:00:00Z', url: 'https://x.test/d' },
    e: { title: 'Held Exam Admit Card', category: 'ssc', admitCard: true, examDate: '2020-01-01T00:00:00Z', firstSeen: '2026-12-01T00:00:00Z', url: 'https://x.test/e' },
  },
};

const mk = () => ({ innerHTML: '', textContent: '', value: '', handlers: {}, addEventListener(e, f) { this.handlers[e] = f; } });
const els = { list: mk(), filters: mk(), quals: mk(), updated: mk(), q: mk(), sort: mk() };
els.sort.value = 'major';

const ctx = {
  document: { getElementById: (id) => els[id], addEventListener() {}, hidden: false },
  fetch: async () => ({ ok: true, json: async () => data }),
  setInterval() {},
  Date, Infinity, Number, Object, String, Math, isNaN, Array, JSON, Promise,
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8'), ctx);

const titles = () => [...els.list.innerHTML.matchAll(/class="title">([^<]+)</g)].map((m) => m[1]);
const click = (f) => els.filters.handlers.click({ target: { closest: () => ({ dataset: { f } }) } });
const clickQual = (q) => els.quals.handlers.click({ target: { closest: () => ({ dataset: { q } }) } });
const chips = (el) => [...el.innerHTML.matchAll(/>([^<]+?) <span class="n">(\d+)</g)].map((m) => `${m[1]}=${m[2]}`);

setTimeout(() => {
  assert.deepStrictEqual(titles().sort(), ['AFCAT 01/2027 Flying', 'Anganwadi Worker', 'IFFCO Apprentice', 'SBI Clerk 2027', 'Sikkim Office Notice', 'UPSC CDS I 2027'], 'undated entries show; closed and held ones are hidden');
  assert.deepStrictEqual(titles().slice(0, 2).sort(), ['AFCAT 01/2027 Flying', 'UPSC CDS I 2027'], 'named exams lead the default sort');
  click('defence');
  assert.deepStrictEqual(titles().sort(), ['AFCAT 01/2027 Flying', 'UPSC CDS I 2027'], 'Defence chip shows CDS and AFCAT');
  click('banking');
  assert.deepStrictEqual(titles(), ['SBI Clerk 2027']);

  click('ALL');
  clickQual('iti');
  assert.deepStrictEqual(titles(), ['IFFCO Apprentice'], 'ITI filter');
  clickQual('12th');
  assert.deepStrictEqual(titles(), ['Anganwadi Worker'], '12th filter');
  clickQual('graduate');
  assert.deepStrictEqual(titles().sort(), ['AFCAT 01/2027 Flying', 'SBI Clerk 2027', 'UPSC CDS I 2027']);
  click('defence');
  assert.deepStrictEqual(titles().sort(), ['AFCAT 01/2027 Flying', 'UPSC CDS I 2027'], 'category and education filters combine');
  assert.ok(chips(els.quals).includes('Graduate=2'), 'education counts follow the category: ' + chips(els.quals));
  assert.ok(!chips(els.quals).some((c) => c.startsWith('ITI')), 'an education level with no results in this category is not offered');
  clickQual('ALL');
  assert.strictEqual(titles().length, 2);
  click('ALL');
  clickQual('none');
  assert.deepStrictEqual(titles(), ['Sikkim Office Notice'], 'entries with no stated level are still reachable');
  console.log('PASS: site shows open exams; category and education filters work');
}, 200);
