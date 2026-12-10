'use strict';

const GJA = 'https://govtjobsalert.in/';
const TB = 'https://testbook.com/news/';

// Pages polled for notifications. Each page is isolated: one failing never blocks
// the rest. `cards` feeds carry structured listings; `links` feeds are generic
// anchors, so they are only trusted for well-known exams (catalogOnly).
const FEEDS = [
  {
    site: 'govtjobsalert',
    kind: 'cards',
    urls: [
      'govt-jobs', 'upsc-jobs', 'ssc-jobs', 'railway-jobs', 'banking-jobs', 'defence-jobs',
      'psu-jobs', 'other-govt-jobs', 'teaching-faculty-govt-jobs', 'engineering-govt-jobs',
      'computer-it-govt-jobs', 'medical-healthcare-govt-jobs', 'admit-cards',
    ].map((p) => `${GJA}${p}/`),
  },
  {
    site: 'testbook',
    kind: 'links',
    catalogOnly: true,
    pathIncludes: '/news/',
    urls: ['defence-jobs', 'railway-jobs', 'bank-jobs', 'government-jobs'].map((p) => `${TB}${p}/`),
  },
];

// A record is dropped once its listing has not been seen for this long. Entries
// with a known deadline are also removed by the lifecycle cleaner the day the
// window closes; undated ones fall off sooner.
const PRUNE_DAYS_DATED = 45;
const PRUNE_DAYS_UNDATED = 14;

// Admit cards the aggregator last updated longer ago than this are ignored.
const ADMIT_MAX_AGE_DAYS = 14;

// One digest email per run; anything beyond this waits for the next run.
const MAX_EMAIL_ITEMS = 40;

// New listings get one detail-page read (deadline / exam date); bounded per run.
const MAX_DETAIL_FETCHES = 30;

module.exports = { FEEDS, PRUNE_DAYS_DATED, PRUNE_DAYS_UNDATED, ADMIT_MAX_AGE_DAYS, MAX_EMAIL_ITEMS, MAX_DETAIL_FETCHES };
