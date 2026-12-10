'use strict';

// Display order is also the order of the site chips.
const CATEGORIES = [
  { id: 'defence', label: 'Defence' },
  { id: 'upsc', label: 'UPSC' },
  { id: 'ssc', label: 'SSC' },
  { id: 'railway', label: 'Railways' },
  { id: 'banking', label: 'Banking' },
  { id: 'psu', label: 'PSU & Engineering' },
  { id: 'police', label: 'Police' },
  { id: 'teaching', label: 'Teaching' },
  { id: 'medical', label: 'Medical' },
  { id: 'state', label: 'State Govt' },
  { id: 'central', label: 'Central Govt' },
];

// First match wins, so order matters (IBPS "RRB" is banking, RRB NTPC is railway).
const KEYWORDS = [
  ['defence', /\b(army|navy|naval|air\s*force|iaf|afcat|cds|nda|agniveer|agnipath|coast\s*guard|crpf|bsf|cisf|itbp|ssb|capf|assam\s*rifles|defence|military|territorial|armed\s*forces)\b/i],
  ['banking', /\b(banks?|banking|ibps|sbi|rbi|nabard|sidbi|exim|lic|niacl|uiic|sebi|insurance|idbi|gramin)\b/i],
  ['railway', /\b(railways?|rrb|rrc|rpf|rites|irctc|konkan|dmrc|ircon|rvnl|dfccil|cris|loco\s*pilot)\b/i],
  ['upsc', /\b(upsc|civil\s*services|ias|ips|ifs|engineering\s*services|combined\s*medical|ese)\b/i],
  ['ssc', /\b(ssc|cgl|chsl|mts|stenographer|staff\s*selection)\b/i],
  ['police', /\b(police|constable|sub-?inspector|si|home\s*guard|fireman|jail|prison|excise)\b/i],
  ['teaching', /\b(teachers?|teaching|tet|ctet|lecturer|professor|faculty|kvs|nvs|pgt|tgt|prt|school|university|ugc|librarian|principal)\b/i],
  ['medical', /\b(nurse|nursing|medical|mbbs|aiims|pharmacist|paramedical|health|hospital|nhm|doctor|dental|ayush|esic|echs|polyclinics?)\b/i],
  ['psu', /\b(psu|ongc|iocl?|bpcl|hpcl|gail|ntpc|bhel|sail|nlc|bel|hal|drdo|isro|barc|npcil|powergrid|nhpc|bsnl|gate|engineers?|engineering|scientist|scientific|technician|apprentices?|iti|diploma)\b/i],
  ['state', /\b(psc|state\s*public\s*service)\b|\b[a-z]{2,4}psc\b/i],
];

// govtjobsalert tags each card with a leading label; these are authoritative.
const LABEL_CATEGORY = {
  defence: 'defence', banking: 'banking', ssc: 'ssc', upsc: 'upsc', railway: 'railway', psu: 'psu',
};

const KEYWORDS_BY_ID = Object.fromEntries(KEYWORDS);

function categorize(title, label) {
  const l = String(label || '').trim().toLowerCase();
  const fromLabel = LABEL_CATEGORY[l];
  // A teaching / medical post is that, whichever organisation is hiring.
  if (['defence', 'banking', 'psu'].includes(fromLabel)) {
    if (KEYWORDS_BY_ID.teaching.test(title)) return 'teaching';
    if (KEYWORDS_BY_ID.medical.test(title)) return 'medical';
  }
  if (fromLabel) return fromLabel;
  for (const [id, re] of KEYWORDS) if (re.test(title)) return id;
  // Any other leading label is a state / UT name.
  if (l && l !== 'central govt') return 'state';
  return 'central';
}

// Well-known exams. Aggregators list the same exam under different URLs and
// titles, so these collapse into one entry. `ed` marks exams held more than once
// a year (edition 1 / 2). Order matters: specific patterns before general ones.
const EXAMS = [
  { id: 'CDS', re: /\bcds\b|combined\s*defence\s*services/i, ed: true, cat: 'defence' },
  { id: 'NDA', re: /\bnda\b(?:\s*(?:&|and)\s*na\b)?|national\s*defence\s*academy/i, ed: true, cat: 'defence' },
  { id: 'AFCAT', re: /afcat/i, ed: true, cat: 'defence' },
  { id: 'Army TGC', re: /\btgc\b|technical\s*graduate\s*course/i, cat: 'defence' },
  { id: 'CAPF AC', re: /\bcapf\b|central\s*armed\s*police\s*forces/i, cat: 'defence' },
  { id: 'UPSC CSE', re: /civil\s*services\s*(?:\(?prelims|exam|20)|\bupsc\s*cse\b/i },
  { id: 'UPSC ESE', re: /engineering\s*services\s*(?:exam|20)|\bupsc\s*ese\b/i },
  { id: 'SSC CGL', re: /\bcgl\b/i },
  { id: 'SSC CHSL', re: /\bchsl\b/i },
  { id: 'SSC MTS', re: /\bmts\b/i },
  { id: 'SSC GD', re: /\bssc\s*gd\b|gd\s*constable/i },
  { id: 'SSC CPO', re: /\bcpo\b/i },
  { id: 'SSC JE', re: /\bssc\s*je\b/i },
  { id: 'SSC Stenographer', re: /stenographer/i },
  { id: 'RRB NTPC UG', re: /rrb\s*ntpc.*(?:under\s*graduate|\bug\b)/i },
  { id: 'RRB NTPC', re: /rrb\s*ntpc/i },
  { id: 'RRB Group D', re: /rrb.*group\s*d|group\s*d.*rrb/i },
  { id: 'RRB ALP', re: /rrb.*\balp\b|\balp\b.*rrb/i },
  { id: 'RRB JE', re: /rrb\s*je\b/i },
  { id: 'RRB Technician', re: /rrb.*technician/i },
  { id: 'RRB Paramedical', re: /rrb.*paramedical/i },
  { id: 'RPF', re: /\brpf\b/i },
  { id: 'IBPS RRB PO', re: /ibps\s*rrb\s*po/i },
  { id: 'IBPS RRB Clerk', re: /ibps\s*rrb\s*(?:clerk|office\s*assistant)/i },
  { id: 'IBPS PO', re: /ibps\s*po\b/i },
  { id: 'IBPS Clerk', re: /ibps\s*clerk/i },
  { id: 'IBPS SO', re: /ibps\s*so\b/i },
  { id: 'SBI PO', re: /sbi\s*po\b/i },
  { id: 'SBI Clerk', re: /sbi\s*(?:clerk|junior\s*associate)/i },
  { id: 'RBI Grade B', re: /rbi\s*grade\s*b/i },
  { id: 'RBI Assistant', re: /rbi\s*assistant/i },
  { id: 'CTET', re: /\bctet\b/i },
  { id: 'UGC NET', re: /ugc\s*net/i },
  { id: 'GATE', re: /\bgate\s*20/i },
];

function matchExam(title) {
  for (const e of EXAMS) if (e.re.test(title)) return e;
  return null;
}

// Hard noise: never an actionable notification, even when the title mentions a
// tracked exam. (Admit cards ARE kept; results / answer keys are not.)
const NOISE = /previous\s*year|previous\s*paper|question\s*paper|answer\s*key|response\s*sheet|\bresults?\b|merit\s*list|cut\s*-?\s*off|syllabus|mock\s*test|\bbooks?\b|preparation|coaching|study\s*material|rank\s*predictor|guidelines|dos\s*and\s*don|installment|score\s*-?\s*card/i;

// Follow-up posts about an exam (dates, interviews, lists), not a new notice or
// admit card. Kept when the title also reads like a real notification.
const UPDATE = /exam\s*dates?|exam\s*schedule|exam\s*city|interview|reserve\s*list|\bmarks\b|application\s*count|verification|trials|schedule|shortlist|test\s*on\b|\bdv\b/i;
const NOTICE = /notification|recruitment|apply\s*online|vacanc|online\s*form/i;
const isUpdatePost = (title) => UPDATE.test(title) && !NOTICE.test(title);

// Generic anchors must read like a posting before they are trusted.
const SIGNAL = /notification|recruitment|apply|online\s*form|vacanc|bharti|advt|advertisement|admit\s*card|hall\s*ticket|call\s*letter/i;

const ADMIT = /admit\s*card|hall\s*ticket|e-?admit|call\s*letter/i;

// Education levels a post asks for (the site's qualification filter).
const QUALS = ['10th', '12th', 'iti', 'diploma', 'graduate', 'pg'];

// Aggregator qualification labels -> level. An engineering degree is a graduate level.
const QUAL_LABELS = { '10th': '10th', '12th': '12th', iti: 'iti', diploma: 'diploma', graduate: 'graduate', engineering: 'graduate', pg: 'pg' };

// Known exams' usual requirement, for listings that do not state one.
const EXAM_QUALS = {
  CDS: ['graduate'], NDA: ['12th'], AFCAT: ['graduate'], 'Army TGC': ['graduate'], 'CAPF AC': ['graduate'],
  'UPSC CSE': ['graduate'], 'UPSC ESE': ['graduate'],
  'SSC CGL': ['graduate'], 'SSC CHSL': ['12th'], 'SSC MTS': ['10th'], 'SSC GD': ['10th'], 'SSC CPO': ['graduate'],
  'SSC JE': ['diploma', 'graduate'], 'SSC Stenographer': ['12th'],
  'RRB NTPC': ['graduate'], 'RRB NTPC UG': ['12th'], 'RRB Group D': ['10th', 'iti'], 'RRB ALP': ['iti', 'diploma', 'graduate'],
  'RRB JE': ['diploma', 'graduate'], 'RRB Technician': ['iti', 'diploma'], 'RRB Paramedical': ['graduate'], RPF: ['10th', 'graduate'],
  'IBPS RRB PO': ['graduate'], 'IBPS RRB Clerk': ['graduate'], 'IBPS PO': ['graduate'], 'IBPS Clerk': ['graduate'], 'IBPS SO': ['graduate'],
  'SBI PO': ['graduate'], 'SBI Clerk': ['graduate'], 'RBI Grade B': ['graduate'], 'RBI Assistant': ['graduate'],
  CTET: ['graduate'], 'UGC NET': ['pg'], GATE: ['graduate'],
};

// "PSU · ITI, Diploma · 38 Posts" -> ['iti', 'diploma'].
function parseQuals(meta) {
  const out = new Set();
  for (const seg of String(meta || '').split('\u00b7').slice(1)) {
    for (const tok of seg.split(',')) {
      const q = QUAL_LABELS[tok.trim().toLowerCase()];
      if (q) out.add(q);
    }
  }
  return [...out];
}

// Last resort: read the level out of the title text.
function inferQuals(text) {
  const t = String(text || '');
  const out = [];
  if (/\b10th\b|matriculation/i.test(t)) out.push('10th');
  if (/\b12th\b|intermediate|\+2\b/i.test(t)) out.push('12th');
  if (/\biti\b/i.test(t)) out.push('iti');
  if (/diploma/i.test(t)) out.push('diploma');
  if (/(?<!post[\s-]?)graduate|degree|b\.?tech/i.test(t)) out.push('graduate');
  if (/post[\s-]?graduate|\bpg\b|master|m\.?tech/i.test(t)) out.push('pg');

  // Roles whose level is implied (a doctor holds a degree, a fitter an ITI).
  const add = (q) => out.includes(q) || out.push(q);
  if (/\b(fitter|electrician|welder|wireman|machinist|turner|mechanic)\b/i.test(t)) add('iti');
  if (/\b(medical\s*officer|resident|house\s*(?:staff|surgeon)|specialist|consultant|gdmo|sub[\s-]?inspector|tgt|officer|manager|scientist|engineer|judge)\b/i.test(t)) add('graduate');
  if (/\b(professor|lecturer|pgt|jrf|research\s*associate)\b/i.test(t)) add('pg');
  return out;
}

function qualsFor(exam, parsed, text) {
  if (parsed && parsed.length) return parsed;
  if (exam && EXAM_QUALS[exam.id]) return EXAM_QUALS[exam.id];
  return inferQuals(text);
}

module.exports = { CATEGORIES, EXAMS, QUALS, categorize, matchExam, isUpdatePost, parseQuals, inferQuals, qualsFor, NOISE, SIGNAL, ADMIT };
