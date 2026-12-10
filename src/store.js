'use strict';

const fs = require('fs');
const path = require('path');
const { PRUNE_DAYS_DATED, PRUNE_DAYS_UNDATED } = require('./config');

const FILE = path.join(__dirname, '..', 'public', 'data', 'notifications.json');

function load() {
  try {
    const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (!data.records) data.records = {};
    // Records from the old eligibility-based tracker have no category; drop them.
    for (const [k, r] of Object.entries(data.records)) {
      if (!r.category) delete data.records[k];
      else delete r.emailed;
    }
    return data;
  } catch {
    return { updatedAt: null, records: {} };
  }
}

function save(data) {
  data.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
}

// Drop records whose listing has disappeared from every feed for too long.
function prune(data, now = new Date()) {
  let removed = 0;
  for (const [key, rec] of Object.entries(data.records)) {
    const days = rec.closesOn || rec.examDate ? PRUNE_DAYS_DATED : PRUNE_DAYS_UNDATED;
    if (!rec.lastSeen || new Date(rec.lastSeen).getTime() < now.getTime() - days * 86400000) {
      delete data.records[key];
      removed++;
    }
  }
  if (removed) console.log(`Pruned ${removed} record(s) no longer listed.`);
  return data;
}

module.exports = { load, save, prune, FILE };
