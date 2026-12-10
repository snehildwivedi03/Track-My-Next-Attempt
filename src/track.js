'use strict';

const { MAX_DETAIL_FETCHES } = require('./config');
const { collectListings } = require('./feeds');
const { extractText } = require('./fetcher');
const { load, save, prune } = require('./store');
const { cleanState, applicationDeadline, examDate, hasPassed } = require('./cleaner');

// Read an item's detail page once for its deadline / exam date, so closed or
// already-held entries never reach the site.
async function enrich(items) {
  // Only items missing the date that decides their lifecycle need a page read.
  const queue = items.filter((it) => (it.admitCard ? !it.examDate : !it.closesOn)).slice(0, MAX_DETAIL_FETCHES);
  let next = 0;
  const worker = async () => {
    while (next < queue.length) {
      const it = queue[next++];
      const text = await extractText(it.url);
      if (text.startsWith('__FETCH_ERROR__')) continue;
      const body = text.slice(0, 15000);
      if (!it.closesOn && !it.admitCard) {
        const d = applicationDeadline(body);
        if (d) it.closesOn = d.toISOString();
      }
      const e = examDate(body);
      if (e) it.examDate = e.toISOString();
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
}

const isDead = (it) => (!it.admitCard && it.closesOn && hasPassed(it.closesOn)) || (it.examDate && hasPassed(it.examDate));

// Merge this run's listings into state. Returns the number of new records.
async function merge(state, listings) {
  const nowIso = new Date().toISOString();
  const fresh = [];
  const retry = [];
  for (const it of listings) {
    const prev = state.records[it.key];
    if (prev) {
      prev.lastSeen = nowIso;
      prev.title = it.title;
      prev.url = it.url;
      prev.category = it.category;
      if (it.posts) prev.posts = it.posts;
      if (it.quals && it.quals.length) prev.quals = it.quals;
      if (it.closesOn) prev.closesOn = it.closesOn;
      // Undated and recent: an earlier detail read probably failed, try again.
      if (!prev.closesOn && !prev.examDate && !prev.admitCard && Date.now() - new Date(prev.firstSeen) < 7 * 86400000) {
        retry.push({ rec: prev, key: it.key });
      }
    } else {
      fresh.push(it);
    }
  }

  await enrich([...fresh, ...retry.map((r) => r.rec)]);
  for (const { rec, key } of retry) if (isDead(rec)) delete state.records[key];

  let added = 0;
  for (const it of fresh) {
    if (isDead(it)) continue;
    const { key, site, ...rest } = it;
    state.records[key] = { ...rest, origin: site, firstSeen: nowIso, lastSeen: nowIso };
    added++;
  }
  return added;
}

async function main() {
  const state = load();
  const listings = await collectListings();
  console.log(`Found ${listings.length} open notification(s) across all feeds.`);

  const added = await merge(state, listings);
  cleanState(state);
  prune(state);
  save(state);
  console.log(`Done. ${Object.keys(state.records).length} active, ${added} new.`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { main, merge, enrich };
