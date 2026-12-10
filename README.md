# Track My Next Attempt - government exam and recruitment notification tracker

A **GitHub Actions** job runs **twice a day**, collects open government exam and
recruitment notifications, and saves them to `public/data/notifications.json`.
A small one-page site on **Netlify** shows them. No server, no database, no email.

## What it tracks

Defence, UPSC, SSC, Railways, Banking, PSU & Engineering, Police, Teaching, Medical,
State Govt and Central Govt. Admit cards are kept for major exams only (CDS, NDA,
AFCAT, SSC, RRB, IBPS, SBI ...). Results, answer keys, syllabus and exam-date posts
are ignored.

The site filters by **category** and by **education** (10th, 12th, ITI, Diploma,
Graduate, Post Graduate, Not stated), and can be searched and sorted.

## How it stays clean

- The same exam seen on several sites or URLs is **one** entry.
- A newer cycle of an exam (CDS I 2027) retires the older one (CDS II 2026).
- An entry disappears the day its application deadline or exam date passes.
- Entries no longer listed anywhere are pruned (see [`src/config.js`](src/config.js)).

## Layout

| File | Role |
| --- | --- |
| [`src/config.js`](src/config.js) | feed pages and limits - add a source here |
| [`src/categories.js`](src/categories.js) | categories, known exams, education levels, noise filters |
| [`src/feeds.js`](src/feeds.js) | fetch, classify, dedupe |
| [`src/cleaner.js`](src/cleaner.js) | date parsing and expiry rules |
| [`src/track.js`](src/track.js) | one run: collect, merge, clean, save |
| [`public/`](public) | the site (reads `data/notifications.json`) |

## Setup

1. Push the repo to GitHub. The schedule in
   [`.github/workflows/track.yml`](.github/workflows/track.yml) runs at 10:00 and
   22:00 IST; start a manual run from the **Actions** tab (`workflow_dispatch`).
2. On Netlify: new site from the repo. It reads [`netlify.toml`](netlify.toml)
   (`publish = "public"`). Each tracker commit redeploys the site.

## Local run

```powershell
npm install
npm run track   # updates public/data/notifications.json
npm test
```

> The official notification is always the final authority. Verify it before applying.
