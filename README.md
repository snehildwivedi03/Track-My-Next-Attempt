# Track My Next Attempt - government exam and recruitment notification tracker

A **GitHub Actions** job runs **twice a day**, collects new government exam and
recruitment notifications, and **emails one digest** of whatever is new. A small
one-page site on **Netlify** lists everything that is currently open. No server,
no database.

## What it tracks

Everything across: Defence, UPSC, SSC, Railways, Banking, PSU & Engineering, Police,
Teaching, Medical, State Govt and Central Govt. Admit cards are kept for major
exams only (CDS, NDA, AFCAT, SSC, RRB, IBPS, SBI ...). Results, answer keys,
syllabus and exam-date posts are ignored.

There is no eligibility scoring: every notification is just listed and emailed.

## How it stays clean

- The same exam seen on several sites or URLs is **one** entry.
- A newer cycle of an exam (CDS I 2027) retires the older one (CDS II 2026).
- An entry disappears the day its application deadline or exam date passes.
- Entries no longer listed anywhere are pruned (see [`src/config.js`](src/config.js)).

## Layout

| File | Role |
| --- | --- |
| [`src/config.js`](src/config.js) | feed pages and limits - add a source here |
| [`src/categories.js`](src/categories.js) | categories, known exams, noise filters |
| [`src/feeds.js`](src/feeds.js) | fetch, classify, dedupe |
| [`src/cleaner.js`](src/cleaner.js) | date parsing and expiry rules |
| [`src/track.js`](src/track.js) | one run: collect, merge, clean, email, save |
| [`public/`](public) | the site (reads `data/notifications.json`) |

The first run on an empty state records what is already open **without** emailing it.

## Setup

### 1. Email secrets (Gmail example)

Create a Gmail **App Password**, then in the repo: **Settings > Secrets and variables
> Actions > New secret**:

| Secret | Value |
| --- | --- |
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | your gmail address |
| `SMTP_PASS` | the 16-char app password |
| `MAIL_TO` | where to receive alerts |
| `MAIL_FROM` | (optional) same as `SMTP_USER` |

### 2. Enable the workflow

The schedule in [`.github/workflows/track.yml`](.github/workflows/track.yml) runs at
10:00 and 22:00 IST. Trigger a manual run from the **Actions** tab.

### 3. Deploy the UI on Netlify

New site from the repo. Netlify reads [`netlify.toml`](netlify.toml)
(`publish = "public"`). Each tracker commit redeploys the site.

## Local run (no email sent)

```powershell
npm install
$env:DRY_RUN='1'; npm run track   # prints the digest it WOULD send
npm test
```

> The official notification is always the final authority. Verify it before applying.
