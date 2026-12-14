// edit-british-english — AnythingLLM custom agent skill
// Converts business text to British English (UK usage) and reviews the result.
// Self-contained: no shared files, no packages.
"use strict";

// --------------------------------------------------------------- dictionaries

// Unambiguous US → UK spellings. Context-dependent words (program, license,
// practice, check, meter, draft, inquiry, tire, dialog, analog) are handled
// separately so a parking meter never becomes a "metre".
const SPELLING = {
  organize: "organise",
  organizes: "organises",
  organized: "organised",
  organizing: "organising",
  organization: "organisation",
  organizations: "organisations",
  realize: "realise",
  realized: "realised",
  realizing: "realising",
  recognize: "recognise",
  recognized: "recognised",
  recognizing: "recognising",
  prioritize: "prioritise",
  prioritized: "prioritised",
  prioritizing: "prioritising",
  optimize: "optimise",
  optimized: "optimised",
  optimizing: "optimising",
  standardize: "standardise",
  standardized: "standardised",
  customize: "customise",
  customized: "customised",
  summarize: "summarise",
  summarized: "summarised",
  emphasize: "emphasise",
  emphasized: "emphasised",
  utilize: "utilise",
  utilized: "utilised",
  minimize: "minimise",
  minimized: "minimised",
  maximize: "maximise",
  maximized: "maximised",
  authorize: "authorise",
  authorized: "authorised",
  categorize: "categorise",
  categorized: "categorised",
  characterize: "characterise",
  characterized: "characterised",
  criticize: "criticise",
  criticized: "criticised",
  finalize: "finalise",
  finalized: "finalised",
  initialize: "initialise",
  initialized: "initialised",
  localize: "localise",
  localized: "localised",
  modernize: "modernise",
  modernized: "modernised",
  normalize: "normalise",
  normalized: "normalised",
  personalize: "personalise",
  personalized: "personalised",
  publicize: "publicise",
  publicized: "publicised",
  stabilize: "stabilise",
  stabilized: "stabilised",
  symbolize: "symbolise",
  sympathize: "sympathise",
  synchronize: "synchronise",
  visualize: "visualise",
  apologize: "apologise",
  apologized: "apologised",
  analyze: "analyse",
  analyzed: "analysed",
  analyzing: "analysing",
  paralyze: "paralyse",
  practiced: "practised",
  practicing: "practising",

  color: "colour",
  colors: "colours",
  colored: "coloured",
  coloring: "colouring",
  behavior: "behaviour",
  behaviors: "behaviours",
  behavioral: "behavioural",
  favor: "favour",
  favors: "favours",
  favorite: "favourite",
  favorites: "favourites",
  honor: "honour",
  honors: "honours",
  honorable: "honourable",
  labor: "labour",
  labors: "labours",
  neighbor: "neighbour",
  neighbors: "neighbours",
  neighborhood: "neighbourhood",
  rumor: "rumour",
  rumors: "rumours",
  humor: "humour",
  flavor: "flavour",
  flavors: "flavours",
  harbor: "harbour",
  harbors: "harbours",
  endeavor: "endeavour",
  endeavors: "endeavours",
  savior: "saviour",
  splendor: "splendour",
  vigor: "vigour",
  valor: "valour",
  parlor: "parlour",
  armor: "armour",
  clamor: "clamour",
  odor: "odour",
  tumor: "tumour",
  vapor: "vapour",

  center: "centre",
  centers: "centres",
  centered: "centred",
  centering: "centring",
  theater: "theatre",
  theaters: "theatres",
  fiber: "fibre",
  fibers: "fibres",
  liter: "litre",
  liters: "litres",
  caliber: "calibre",
  somber: "sombre",
  specter: "spectre",
  maneuver: "manoeuvre",
  maneuvers: "manoeuvres",
  saber: "sabre",

  defense: "defence",
  defenses: "defences",
  offense: "offence",
  offenses: "offences",
  pretense: "pretence",

  catalog: "catalogue",
  catalogs: "catalogues",

  traveled: "travelled",
  traveler: "traveller",
  travelers: "travellers",
  traveling: "travelling",
  canceled: "cancelled",
  canceling: "cancelling",
  modeled: "modelled",
  modeling: "modelling",
  labeled: "labelled",
  labeling: "labelling",
  fueled: "fuelled",
  fueling: "fuelling",
  signaled: "signalled",
  signaling: "signalling",
  leveled: "levelled",
  leveling: "levelling",
  marvelous: "marvellous",
  skillful: "skilful",
  willful: "wilful",
  fulfillment: "fulfilment",
  fulfill: "fulfil",
  enroll: "enrol",
  enrollment: "enrolment",
  installment: "instalment",

  aluminum: "aluminium",
  airplane: "aeroplane",
  airplanes: "aeroplanes",
  cozy: "cosy",
  donut: "doughnut",
  donuts: "doughnuts",
  gray: "grey",
  jewelry: "jewellery",
  pajamas: "pyjamas",
  plow: "plough",
  plows: "ploughs",
  skeptical: "sceptical",
  skepticism: "scepticism",
  sulfur: "sulphur",
  mold: "mould",
  molds: "moulds",
  smolder: "smoulder",
  mustache: "moustache",
  omelet: "omelette",
  pediatric: "paediatric",
  estrogen: "oestrogen",
  aging: "ageing",
  ax: "axe",
};

// Unambiguous US → UK vocabulary. Multi-word keys are matched as phrases.
const VOCAB = {
  "my resume": "my CV",
  "your resume": "your CV",
  "the resume": "the CV",
  "a resume": "a CV",
  "cell phone": "mobile",
  "cell phones": "mobiles",
  cellphone: "mobile",
  cellphones: "mobiles",
  "zip code": "postcode",
  "zip codes": "postcodes",
  vacation: "holiday",
  vacations: "holidays",
  apartment: "flat",
  apartments: "flats",
  elevator: "lift",
  elevators: "lifts",
  sidewalk: "pavement",
  sidewalks: "pavements",
  gasoline: "petrol",
  windshield: "windscreen",
  diaper: "nappy",
  diapers: "nappies",
  faucet: "tap",
  faucets: "taps",
  candy: "sweets",
  fries: "chips",
  eggplant: "aubergine",
  zucchini: "courgette",
  cilantro: "coriander",
  math: "maths",
  gotten: "got",
  movie: "film",
  movies: "films",
  mom: "mum",
  "trash can": "bin",
  garbage: "rubbish",
  closet: "wardrobe",
  sophomore: "second-year",
  freshman: "first-year",
  "real estate": "property",
  "vacation days": "holiday entitlement",
  "reach out": "get in touch",
  "reaches out": "gets in touch",
  "reaching out": "getting in touch",
  "reached out": "got in touch",
  "touch base": "check in",
  "circle back": "come back to",
  "could care less": "couldn't care less",
  "in the fall": "in the autumn",
  "this fall": "this autumn",
  "last fall": "last autumn",
  "next fall": "next autumn",
  "garbage can": "bin",
  "garbage cans": "bins",
  "garbage bag": "bin bag",
  "garbage bags": "bin bags",
};

// A bare `resume` is usually the document, but `resume work` is a verb. Match
// the noun form only; the phrase entries above cover the possessive cases.
const RESUME_NOUN =
  /(?<!\b(?:my|your|the|a|an|his|her|their|our|its)\s)\bresumes?\b(?!\s+(?:the|a|an|work|operations?|trading|services?|duties|service|production|employment|meetings?|sessions?|negotiations?|talks?|discussions?|activities|process|training|studies|classes|normal|business|your|his|her|their|our)\b)/gi;

// Words that are correct in one UK sense but wrong in another. Never blind-
// replace these; flag them for a context decision.
const CONTEXT = [
  {
    re: /\bprograms?\b/i,
    label: "program",
    note: "use `programme` for a plan or schedule; keep `program` for software",
  },
  {
    re: /\blicense\b/i,
    label: "license",
    note: "noun is `licence`; verb is `license`",
  },
  {
    re: /\bpractice\b/i,
    label: "practice",
    note: "noun is `practice`; verb is `practise`",
  },
  {
    re: /\bchecks?\b/i,
    label: "check",
    note: "payment is `cheque`; verify is `check`",
  },
  {
    re: /\bmeters?\b/i,
    label: "meter",
    note: "unit is `metre`; device is `meter`",
  },
  {
    re: /\bdrafts?\b/i,
    label: "draft",
    note: "document is `draft`; air current or beer is `draught`",
  },
  {
    re: /\binquiry\b/i,
    label: "inquiry",
    note: "general question is `enquiry`; formal or legal investigation is `inquiry`",
  },
  {
    re: /\bdialogs?\b/i,
    label: "dialog",
    note: "conversation is `dialogue`; a software dialog box stays `dialog`",
  },
  {
    re: /\banalogs?\b/i,
    label: "analog",
    note: "a signal or comparison is `analogue`; a US spelling of `analog` in code stays",
  },
  {
    re: /\btires?\b/i,
    label: "tire",
    note: "wheel is `tyre`; fatigue is `tire`",
  },
  {
    re: /\bcookies?\b/i,
    label: "cookie",
    note: "food is `biscuit`; a web cookie stays `cookie`",
  },
  {
    re: /\bcollege\b/i,
    label: "college",
    note: "UK `college` is not a university; keep the institution's real name",
  },
  {
    re: /\battorneys?\b/i,
    label: "attorney",
    note: "US `attorney` is approximately `solicitor` or `barrister`; use the correct role, never a blind swap",
  },
];

// American business idioms that are safe to flag, but may be literal.
const STYLE = [
  { re: /\bleverage\b/i, label: "leverage", suggestion: "use / make the most of (keep only in finance)" },
  { re: /\bdeep dive\b/i, label: "deep dive", suggestion: "closer look / detailed review" },
  { re: /\bbandwidth\b/i, label: "bandwidth", suggestion: "time / capacity (keep in technical contexts)" },
  { re: /\bdeliverables\b/i, label: "deliverables", suggestion: "what we'll provide / the work" },
  { re: /\bmoving forward\b/i, label: "moving forward", suggestion: "going forward / from here" },
  { re: /\bactionable insights\b/i, label: "actionable insights", suggestion: "useful findings" },
  { re: /\bloop in\b/i, label: "loop in", suggestion: "include / copy in" },
  { re: /\bon the team\b/i, label: "on the team", suggestion: "in the team" },
  { re: /\bbest[- ]in[- ]class\b/i, label: "best-in-class", suggestion: "leading / strong" },
  { re: /\bworld[- ]class\b/i, label: "world-class", suggestion: "excellent / leading" },
];

const HYPERBOLE = /\b(?:totally|super|incredibly|amazing|awesome|game-changing|super excited|pumped)\b/gi;

const FORCED = /\b(?:whilst|cheerio|pip pip|tally-ho|bloody|blimey|crikey|old chap|old boy|i dare say|awfully good)\b/gi;

const MONTHS =
  "January|February|March|April|May|June|July|August|September|October|November|December";
const MONTHS_SHORT = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";

const SALUTATION_RE =
  /^\s*(Dear[^\n,]{1,140},?|To Whom It May Concern[,:]?|Hi[^\n,]{1,80},?|Hello[^\n,]{1,80},?|Hey[^\n,]{1,80},?)/im;
const SIGNOFF_RE =
  /^(Sincerely yours|Sincerely|Best regards|Warm regards|Warmest regards|Respectfully yours|Yours very truly|Yours truly|Regards|Kind regards|Yours sincerely|Yours faithfully|Best wishes|All the best|Best|Thanks|Many thanks|Cheers|Take care|Warmly)[,]?\s*$/i;

const PLAN_PROGRAM =
  /\b(?:training|orientation|onboarding|graduate|mentoring|wellness|benefits?|rewards?|loyalty|education|academic|research|summer|after[- ]school|exercise|fitness|health|weight|diet|vaccination|immunisation|immunization|assistance|aid|housing|support|development|change|transformation|implementation|rollout|migration)\s+programs?\b/i;
const SOFTWARE_CONTEXT = /\b(?:software|computer|application|app|code|compiler|debug|install|download|program files|firmware|driver)\b/i;

const ISE_EXCEPTIONS = new Set([
  "capsize", "capsizes", "capsized", "capsizing", "prize", "prizes", "prized",
  "size", "sizes", "sized", "sizing", "seize", "seizes", "seized", "seizing",
  "resize", "resizes", "resized", "resizing", "downsize", "downsizes", "downsized",
  "upsize", "upsizes", "upsized", "oversize", "supersize", "maize", "baize",
]);

// ---------------------------------------------------------------- primitives

function asText(value) {
  return String(value == null ? "" : value).replace(/\r\n?/g, "\n").trim();
}

// Neutralise delimiter lines supplied by the user so pasted text cannot forge
// a second envelope around the prompt.
function safeInput(value) {
  return asText(value).replace(/^\s*---\s*(?:TEXT|DRAFT)\s+(?:START|END)\s*---\s*$/gim, "[delimiter removed]");
}

function oneLine(value, max = 300) {
  return asText(value).replace(/\s+/g, " ").trim().slice(0, max);
}

function isMeaningful(value, min = 40) {
  const text = asText(value);
  if (text.length < min) return false;
  if (looksLikePlaceholderTag(text)) return false;
  if (/\[(?:paste|insert|your|add)\b[^\]]*\](?!\s*\()/i.test(text)) return false;
  if (/lorem ipsum/i.test(text)) return false;
  return true;
}

// A placeholder is a short input that is essentially one fake tag, such as
// `<paste text here>`. Real HTML attributes (`class="job-description"`) are not
// placeholders and must not be rejected.
function looksLikePlaceholderTag(text) {
  if (text.length > 400) return false;
  const tags = text.match(/<[^>\n]{0,200}>/g) || [];
  if (!tags.length) return false;
  const fake = tags.some((tag) => /^<\s*(?:paste|insert|add|resume|cv|job|description|page|url|text)\b[^>]*>$/i.test(tag));
  if (!fake) return false;
  return text.replace(/<[^>\n]{0,200}>/g, "").trim().length < 80;
}

function words(text) {
  return asText(text)
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/\*\*/g, "")
    .split(/\s+/)
    .filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

function escapeRe(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchCase(original, replacement) {
  if (original.length > 1 && original === original.toUpperCase()) return replacement.toUpperCase();
  if (/^[A-Z]/.test(original)) return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  return replacement;
}

function maskFences(text) {
  const lines = String(text).split("\n");
  const out = [];
  let fence = "";
  for (const line of lines) {
    if (fence) {
      out.push(" ".repeat(line.length));
      if (/^\s*`{3,}\s*$/.test(line) && line.trim().length >= fence.length) fence = "";
      continue;
    }
    if (!line.includes("```")) {
      out.push(line);
      continue;
    }
    const matches = [...line.matchAll(/`{3,}/g)];
    if (matches.length === 0) {
      out.push(line);
      continue;
    }
    const first = matches[0];
    if (matches.length >= 2) {
      const last = matches[matches.length - 1];
      const start = first.index;
      const end = last.index + last[0].length;
      out.push(`${line.slice(0, start)}${" ".repeat(end - start)}${line.slice(end)}`);
      continue;
    }
    // Opening fence: keep the prose before it, mask the rest of the line. The
    // block stays masked to the end of the input when it is never closed.
    out.push(`${line.slice(0, first.index)}${" ".repeat(line.length - first.index)}`);
    fence = first[0];
  }
  return out.join("\n");
}

function maskProtected(text) {
  let out = asText(text);
  // A fence closes only on the same number of backticks. An unclosed fence is
  // masked to the end of the input, so code cannot leak into the prose checks.
  if (out.includes("```")) out = maskFences(out);
  out = out.replace(/`[^`\n]*`/g, (m) => " ".repeat(m.length));
  out = out.replace(/https?:\/\/[^\s)>\]]+/gi, (m) => " ".repeat(m.length));
  out = out.replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, (m) => " ".repeat(m.length));
  out = out.replace(/\b(?:www\.)?(?:linkedin|github|gitlab)\.com\/[^\s)>\]]+/gi, (m) => " ".repeat(m.length));
  out = out.replace(/\bwww\.[^\s)>\]]+/gi, (m) => " ".repeat(m.length));
  out = out.replace(/(?<!\w)\/(?:[^\s/]+\/)+[^\s]+/g, (m) => " ".repeat(m.length));
  out = out.replace(/\b[A-Za-z]:\\[^\s]+/g, (m) => " ".repeat(m.length));
  out = out.replace(/(?:^|\n)\s*\+?[\d\s().-]{7,}\s*(?=\n|$)/g, (m) => {
    const digits = m.replace(/\D/g, "").length;
    const range = /^\s*\+?\d[\d,]{3,}\s*[-–—]\s*\d/.test(m);
    return digits >= 9 && !range ? " ".repeat(m.length) : m;
  });
  out = out.replace(/\+\d[\d\s().-]{6,}\d/g, (m) => " ".repeat(m.length));
  return out;
}

const CURRENCY_SYMBOLS = { $: "USD", "£": "GBP", "€": "EUR", "₹": "INR", "¥": "JPY" };
const CURRENCY_CODES = new Set(["USD", "GBP", "EUR", "AUD", "NZD", "CAD", "CHF", "JPY", "INR", "SGD", "HKD"]);
const CURRENCY_WORDS = {
  dollar: "USD", dollars: "USD", pound: "GBP", pounds: "GBP", sterling: "GBP",
  euro: "EUR", euros: "EUR", rupee: "INR", rupees: "INR", yen: "JPY",
};

function unitOf(raw) {
  const unit = String(raw || "").toLowerCase().replace(/\s+/g, "");
  if (!unit) return "";
  if (unit === "million") return "m";
  if (unit === "billion") return "bn";
  if (unit === "trillion") return "tn";
  if (unit === "plus") return "+";
  return unit;
}

// Key a number on its value, currency and unit so `2m` cannot pass as `2bn`,
// `40%` cannot pass as `40`, and a changed currency is caught here too.
function numberTokens(text) {
  const source = maskProtected(text);
  const out = new Map();
  const re =
    /(?<![\w.])(?:(USD|GBP|EUR|AUD|NZD|CAD|CHF|JPY|INR|SGD|HKD)\s?)?([$£€₹¥])?\s?(\d[\d,]*(?:\.\d+)?)(\s?(million|billion|trillion|bn|plus|%|x|k|m|\+))?/gi;
  let m;
  while ((m = re.exec(source)) !== null) {
    const currency = m[1]
      ? m[1].toUpperCase()
      : m[2]
        ? CURRENCY_SYMBOLS[m[2]]
        : "";
    const raw = m[3].replace(/,/g, "");
    const numeric = Number(raw);
    if (!Number.isFinite(numeric)) continue;
    const unit = unitOf(m[4]);
    const key = `${currency}|${numeric}|${unit}`;
    const hit = out.get(key) || { count: 0, snippet: m[0].replace(/\s+/g, " ").trim() };
    hit.count += 1;
    out.set(key, hit);
  }
  return out;
}

function currencyTokens(text) {
  const source = maskProtected(text);
  const out = new Map();
  const re =
    /(?<![\w])([$£€₹¥]|(?:USD|GBP|EUR|AUD|NZD|CAD|CHF|JPY|INR|SGD|HKD)(?![A-Za-z])|\b(?:dollars?|pounds?|sterling|euros?|rupees?|yen)\b)/gi;
  let m;
  while ((m = re.exec(source)) !== null) {
    const raw = m[1];
    const code = CURRENCY_SYMBOLS[raw] || CURRENCY_WORDS[raw.toLowerCase()] || raw.toUpperCase();
    if (!CURRENCY_CODES.has(code)) continue;
    const hit = out.get(code) || { count: 0, snippet: raw };
    hit.count += 1;
    out.set(code, hit);
  }
  return out;
}

function countDiff(source, draft) {
  const missing = [];
  const added = [];
  for (const [key, item] of source) {
    const have = draft.get(key);
    if (!have || have.count < item.count) missing.push(item.snippet);
  }
  for (const [key, item] of draft) {
    const allowed = source.get(key);
    if (!allowed || item.count > allowed.count) added.push(item.snippet);
  }
  return { missing, added };
}

// ------------------------------------------------------------------ scanning

function scanMap(source, map) {
  const masked = maskProtected(source);
  const keys = Object.keys(map).sort((a, b) => b.length - a.length);
  if (keys.length === 0) return [];
  const re = new RegExp(`\\b(?:${keys.map(escapeRe).join("|")})\\b`, "gi");
  const found = new Map();
  let m;
  while ((m = re.exec(masked)) !== null) {
    const key = m[0].toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(map, key)) continue;
    const hit = found.get(key) || { us: m[0], uk: matchCase(m[0], map[key]), count: 0 };
    hit.count += 1;
    found.set(key, hit);
  }
  return [...found.values()];
}

// The fixed dictionary cannot list every -ize/-ization/-izer form. Generate
// them, skipping words that are correct in British English (size, prize…).
function iseHits(text) {
  const masked = maskProtected(text);
  const out = new Map();
  const re = /\b([a-z]{3,}?)(iz(?:e|es|ed|ing|ation|ations|er|ers)|yz(?:e|es|ed|ing))\b/gi;
  let m;
  while ((m = re.exec(masked)) !== null) {
    const word = m[0];
    const key = word.toLowerCase();
    if (ISE_EXCEPTIONS.has(key)) continue;
    const uk = word.replace(/iz(e|es|ed|ing|ation|ations|er|ers)\b/i, (_, suffix) => `is${suffix}`)
      .replace(/yz(e|es|ed|ing)\b/i, (_, suffix) => `ys${suffix}`);
    if (uk === word) continue;
    const hit = out.get(key) || { us: word, uk, count: 0 };
    hit.count += 1;
    out.set(key, hit);
  }
  return [...out.values()];
}

function spellingHits(text) {
  const merged = new Map();
  for (const hit of [...scanMap(text, SPELLING), ...iseHits(text)]) {
    const key = hit.us.toLowerCase();
    const existing = merged.get(key);
    if (existing) existing.count = Math.max(existing.count, hit.count);
    else merged.set(key, { ...hit });
  }
  return [...merged.values()];
}

function resumeHits(text) {
  const masked = maskProtected(text);
  const out = new Map();
  let m;
  while ((m = RESUME_NOUN.exec(masked)) !== null) {
    const key = m[0].toLowerCase();
    const hit = out.get(key) || { us: m[0], uk: matchCase(m[0], key === "resumes" ? "CVs" : "CV"), count: 0 };
    hit.count += 1;
    out.set(key, hit);
  }
  RESUME_NOUN.lastIndex = 0;
  return [...out.values()];
}

function vocabHits(text) {
  const merged = new Map();
  for (const hit of [...scanMap(text, VOCAB), ...resumeHits(text)]) {
    const key = hit.us.toLowerCase();
    const existing = merged.get(key);
    if (existing) existing.count = Math.max(existing.count, hit.count);
    else merged.set(key, { ...hit });
  }
  return [...merged.values()];
}

function formatHits(hits, max = 8) {
  if (hits.length === 0) return "";
  const shown = hits.slice(0, max).map((h) => `${h.us} → ${h.uk} (${h.count})`);
  if (hits.length > max) shown.push(`+${hits.length - max} more`);
  return shown.join("; ");
}

function contextHits(text) {
  const masked = maskProtected(text);
  return CONTEXT.filter((c) => c.re.test(masked));
}

function styleHits(text) {
  const masked = maskProtected(text);
  return STYLE.filter((s) => s.re.test(masked));
}

function usDates(text) {
  const masked = maskProtected(text);
  const out = new Set();
  const full = new RegExp(`\\b(?:${MONTHS})\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,)?\\s+\\d{4}\\b`, "gi");
  const abbreviated = new RegExp(`\\b(?:${MONTHS_SHORT})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,)?\\s+\\d{4}\\b`, "gi");
  const short = new RegExp(
    `\\b(?:${MONTHS})\\s+\\d{1,2}(?:st|nd|rd|th)?(?!\\d)(?!\\s*,?\\s*\\d{4})\\b`,
    "gi"
  );
  const shortAbbreviated = new RegExp(
    `\\b(?:${MONTHS_SHORT})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?!\\d)(?!\\s*,?\\s*\\d{4})\\b`,
    "gi"
  );
  const numeric = /\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/g;
  let m;
  while ((m = full.exec(masked)) !== null) out.add(m[0]);
  while ((m = abbreviated.exec(masked)) !== null) out.add(m[0]);
  while ((m = short.exec(masked)) !== null) out.add(m[0]);
  while ((m = shortAbbreviated.exec(masked)) !== null) out.add(m[0]);
  while ((m = numeric.exec(masked)) !== null) {
    const first = Number(m[1]);
    const second = Number(m[2]);
    // 01/15/2026 is unambiguously US; 15/01/2026 is UK and 01/02/2026 is ambiguous.
    if (second > 12 && first <= 12) out.add(m[0]);
  }
  const all = [...out];
  return all.filter((d) => {
    if (/\b(?:19|20)\d{2}\b/.test(d)) return true;
    const key = d.toLowerCase().replace(/[.,]/g, "").replace(/\s+/g, " ");
    return !all.some((other) => {
      if (other === d) return false;
      const otherKey = other.toLowerCase().replace(/[.,]/g, "").replace(/\s+/g, " ");
      if (!otherKey.startsWith(key)) return false;
      // Only drop the same date without its year. `January 1` must not be
      // dropped because `January 15, 2026` happens to share the prefix.
      return !/\d/.test(otherKey.charAt(key.length));
    });
  });
}

function doubleQuotes(text) {
  return (maskProtected(text).match(/"[^"\n]{2,}"/g) || []).length;
}

function tailLines(text, count = 6) {
  return asText(text)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-count);
}

function findSalutation(text) {
  const head = asText(text).split("\n").slice(0, 12).join("\n");
  const m = head.match(SALUTATION_RE);
  return m ? m[1].replace(/,$/, "").trim() : "";
}

function findSignoff(text) {
  for (const line of tailLines(text)) {
    const m = line.match(SIGNOFF_RE);
    if (m) return m[1].trim();
  }
  return "";
}

// ------------------------------------------------------------------ guidance

function documentType(value) {
  const v = oneLine(value, 40).toLowerCase();
  if (/\bcover(?:ing)?[-\s]?letter\b|\bcover letter\b/.test(v)) return "cover-letter";
  if (/\bcv\b|\bresume\b|\bcurriculum vitae\b/.test(v)) return "cv";
  if (/\be-?mail\b|\bemail\b/.test(v)) return "email";
  return "general";
}

function typeLabel(type) {
  return {
    cv: "CV",
    "cover-letter": "Cover letter",
    email: "Email",
    general: "General business text",
  }[type];
}

function typeGuidance(type) {
  if (type === "cv") {
    return [
      "- This is a CV, not a résumé. Write `CV` in prose; never `resume` as a noun.",
      "- Dates stay Month YYYY (`January 2020 - Present`) or the CV's existing format; never Month Day, Year.",
      "- Do not add first-person pronouns, a personal statement or a sign-off if the CV does not already use them.",
    ];
  }
  if (type === "cover-letter") {
    return [
      "- Use British business-letter conventions.",
      "- Sign-off: `Yours sincerely,` if the salutation names the reader; `Yours faithfully,` if it does not. `Kind regards,` is acceptable in modern business, but less formal.",
      "- Use `CV`, `mobile` and `postcode`; dates as `15 January 2026`.",
    ];
  }
  if (type === "email") {
    return [
      "- Default sign-off: `Kind regards,`. Use `Thanks` or `Many thanks` when asking for something.",
      "- Avoid `Sincerely` (over-formal in UK email) and `Best` on its own (reads as American).",
      "- Contractions are fine; UK email is slightly more formal than US email but still human.",
    ];
  }
  return [
    "- Use `Kind regards,` for email-style text; `Yours sincerely,` (named) or `Yours faithfully,` (unnamed) for formal letters.",
    "- Dates as `15 January 2026`; never Month Day, Year.",
  ];
}

function signoffAdvice(type) {
  if (type === "cv") return "No sign-off belongs in a CV.";
  if (type === "email") return "Default to `Kind regards,`; `Thanks` or `Many thanks` when asking for something.";
  return "`Yours sincerely,` when the reader is named; `Yours faithfully,` when they are not.";
}

// -------------------------------------------------------------------- brief

function buildBrief(args) {
  const text = asText(args.text);
  const type = documentType(args.documentType);

  const spelling = spellingHits(text);
  const vocab = vocabHits(text);
  const context = contextHits(text);
  const style = styleHits(text);
  const dates = usDates(text);
  const quotes = doubleQuotes(text);
  const salutation = findSalutation(text);
  const signoff = findSignoff(text);
  const forced = (maskProtected(text).match(FORCED) || []).length;
  const hyperbole = (maskProtected(text).match(HYPERBOLE) || []).length;
  const planProgram = PLAN_PROGRAM.test(maskProtected(text)) && !SOFTWARE_CONTEXT.test(maskProtected(text));

  const lines = [
    "BRITISH ENGLISH BRIEF — follow this exactly. Do the analysis silently, then output ONLY the parts below.",
    "",
    "# Objective",
    "Convert the text to British English using UK business usage. Keep the meaning, structure, formatting and the author's voice. This is a language pass, not a content edit.",
    "Aim for a competent British professional: polite, measured, direct. Never a caricature.",
    "",
    `# Document Type: ${typeLabel(type)}`,
    ...typeGuidance(type),
    "",
    "# Spelling (EN-GB)",
    "- `-our`: colour, favour, honour, behaviour.",
    "- `-ise`: organise, realise, specialise, recognise. Prefer `-ise` consistently; `-ize` is accepted in British English but mixed spelling is not.",
    "- `-re`: centre, fibre, metre, theatre.",
    "- `-ence`: defence, offence, licence (noun).",
    "- Double `l`: travelling, cancelling, modelling.",
    "- `-ogue`: catalogue, dialogue, analogue.",
    "- Noun/verb: licence/license, practice/practise, advice/advise.",
    "- Traps: enquiry (general) vs inquiry (formal/legal), kerb, tyre, programme (general) vs program (computing), cheque (payment), grey, judgement/acknowledgement.",
    "",
    "# Vocabulary",
    "- `CV` not `resume` (noun); `mobile` not `cell phone`; `postcode` not `zip code`; `holiday` not `vacation`.",
    "- `flat`, `lift`, `pavement`, `petrol`, `windscreen`, `nappy`, `tap`, `sweets`, `chips`, `aubergine`, `courgette`, `coriander`, `maths`, `film`, `mum`, `rubbish`, `wardrobe`.",
    "- `got` not `gotten`; `in the autumn` not `in the fall`; `Monday to Friday` not `Monday through Friday`.",
    "- Replace American business idioms: `reach out` → `get in touch`, `touch base` → `check in`, `circle back` → `come back to`, `leverage` → `use`, `deep dive` → `closer look`, `bandwidth` → `capacity`.",
    "",
    "# Dates, Money and Measurements",
    "- Date format: Day Month Year, no comma — `15 January 2026`; abbreviated `15 Jan 2026`. Never `January 15, 2026`.",
    "- Keep every number exactly as written. Do not convert currencies, units, measurements or percentages.",
    "- Keep the original currency symbol or code (`$`, `£`, `€`, `USD`, `GBP`); a British pass does not mean changing the currency.",
    "",
    "# Tone",
    "- Lead with the point; context comes after. Short paragraphs, one idea each.",
    "- Understate rather than overstate. Delete American superlatives (`awesome`, `amazing`, `game-changing`, `super excited`).",
    "- Do not add forced Britishisms: `whilst` (overuse), `cheerio`, `pip pip`, `tally-ho`, `bloody`, `blimey`, `crikey`, `old chap`, `I dare say`, `awfully good`.",
    "- Keep the author's contractions and rhythm; do not rewrite sentences that are already correct.",
    "",
    `# Sign-off`,
    signoffAdvice(type),
    "Avoid `Best` on its own, `Warmest regards`, `Warm regards` and `Respectfully yours`.",
    "",
    "# Preserve (hard)",
    "- Proper nouns, brand names, product names, job titles and people's names.",
    "- Code spans and fences, URLs, email addresses, file paths, commands, API names and quoted titles. A CSS `color` or a software `program` is not prose.",
    "- Headings, bullet order, tables, links, numbers and the overall length.",
    "- Do not add or remove claims, examples or details.",
    "",
    "# Deterministic Hints (verify in context, never apply blindly)",
    `- US spellings found: ${formatHits(spelling) || "none detected"}`,
    `- US vocabulary found: ${formatHits(vocab) || "none detected"}`,
    `- Context-dependent words: ${context.length ? context.map((c) => `${c.label} (${c.note})`).join("; ") : "none detected"}`,
    `- Plan/schedule \`program\` (not software): ${planProgram ? "found — use `programme`" : "none detected"}`,
    `- US date formats: ${dates.length ? dates.join("; ") : "none detected"}`,
    `- Double-quoted phrases: ${quotes} (UK business often uses single quotation marks; change only if it suits the document)`,
    `- American business idioms: ${style.length ? style.map((s) => `${s.label} → ${s.suggestion}`).join("; ") : "none detected"}`,
    `- Salutation: ${salutation ? `"${salutation}"` : "none found"}`,
    `- Sign-off: ${signoff ? `"${signoff}"` : "none found"}`,
    `- Forced Britishisms: ${forced} (remove; do not add more)`,
    `- Hyperbole/superlatives: ${hyperbole} (reduce)`,
    "",
    "# Input",
    "--- TEXT START ---",
    safeInput(text),
    "--- TEXT END ---",
    "",
    "# Output",
    "PART A — BRITISH ENGLISH TEXT",
    "Return the full converted text, preserving its structure and formatting. Do not wrap it in commentary.",
    "",
    "PART B — CHANGES",
    "A compact table, maximum 10 rows: `| Before | After | Why |`. Group repeated spelling fixes.",
    "If nothing needs changing, repeat the text unchanged and write `No changes needed.`",
  ];

  return lines.join("\n");
}

// ------------------------------------------------------------------- review

function buildReview(args) {
  const source = asText(args.text);
  const draft = asText(args.draft);
  const type = documentType(args.documentType);

  const checks = [];
  const fixes = [];
  const add = (status, label, detail, fix) => {
    checks.push({ status, label, detail });
    if (fix) fixes.push(fix);
  };

  const spelling = spellingHits(draft);
  const softSpelling = spelling.filter((hit) => /^[A-Z][a-z]/.test(hit.us));
  const hardSpelling = spelling.filter((hit) => !/^[A-Z][a-z]/.test(hit.us));
  add(
    hardSpelling.length ? "FAIL" : softSpelling.length ? "WARN" : "PASS",
    "US spellings",
    spelling.length === 0
      ? "none remaining"
      : `${formatHits(hardSpelling.length ? hardSpelling : softSpelling)}${softSpelling.length && hardSpelling.length ? `; capitalised (check proper nouns): ${formatHits(softSpelling, 4)}` : ""}`,
    hardSpelling.length
      ? "Convert every listed spelling to EN-GB; keep code spans, proper nouns and brand names untouched."
      : softSpelling.length
        ? "Capitalised hits may be proper nouns (`Rockefeller Center`, `Gray code`, `Fiber Channel`). Convert only if the word is ordinary prose."
        : null
  );

  const vocab = vocabHits(draft);
  add(
    vocab.length === 0 ? "PASS" : "FAIL",
    "US vocabulary",
    vocab.length === 0 ? "none remaining" : formatHits(vocab),
    vocab.length === 0 ? null : "Replace the listed vocabulary with the UK equivalent; do not change proper nouns."
  );

  const context = contextHits(draft);
  const planProgram = PLAN_PROGRAM.test(maskProtected(draft)) && !SOFTWARE_CONTEXT.test(maskProtected(draft));
  add(
    context.length === 0 && !planProgram ? "PASS" : planProgram ? "FAIL" : "WARN",
    "Context-dependent words",
    context.length === 0
      ? planProgram ? "plan/schedule `program` found" : "none"
      : `${context.map((c) => `${c.label} (${c.note})`).join("; ")}${planProgram ? "; plan/schedule `program` found — use `programme`" : ""}`,
    planProgram
      ? "Use `programme` for a plan or schedule. Keep `program` only for software."
      : context.length === 0
        ? null
        : "Decide each context-dependent word by meaning; do not replace software terms or proper nouns."
  );

  const dates = usDates(draft);
  add(
    dates.length === 0 ? "PASS" : "FAIL",
    "Date format",
    dates.length === 0 ? "no US date format found" : dates.join("; "),
    dates.length === 0 ? null : "Rewrite as Day Month Year: `15 January 2026`, not `January 15, 2026`."
  );

  const quotes = doubleQuotes(draft);
  add(
    quotes === 0 ? "PASS" : "WARN",
    "Quote style",
    quotes === 0 ? "no double-quoted phrases" : `${quotes} double-quoted phrase(s) — UK business often uses single quotes`,
    quotes === 0 ? null : "Use single quotation marks for prose quotations, with punctuation outside unless it belongs to the quoted text."
  );

  const sourceNums = numberTokens(source);
  const draftNums = numberTokens(draft);
  const numberDiff = countDiff(sourceNums, draftNums);
  const numbersOk = numberDiff.missing.length === 0 && numberDiff.added.length === 0;
  add(
    numbersOk ? "PASS" : "FAIL",
    "Numbers preserved",
    numbersOk
      ? "every number, unit and occurrence matches the source"
      : `${numberDiff.missing.length ? `missing: ${numberDiff.missing.join(", ")}` : ""}${numberDiff.missing.length && numberDiff.added.length ? " | " : ""}${numberDiff.added.length ? `added: ${numberDiff.added.join(", ")}` : ""}`,
    numbersOk ? null : "Restore every number, unit, currency and occurrence to the source value. This pass must not change amounts, dates, percentages or measurements."
  );

  const sourceCur = currencyTokens(source);
  const draftCur = currencyTokens(draft);
  const currencyDiff = countDiff(sourceCur, draftCur);
  const currencyOk = currencyDiff.missing.length === 0 && currencyDiff.added.length === 0;
  add(
    currencyOk ? "PASS" : "FAIL",
    "Currency unchanged",
    `source: ${[...sourceCur.keys()].join(", ") || "none"} | draft: ${[...draftCur.keys()].join(", ") || "none"}${currencyOk ? "" : ` | missing: ${currencyDiff.missing.join(", ") || "none"} | added: ${currencyDiff.added.join(", ") || "none"}`}`,
    currencyOk ? null : "Keep the original currency symbol, code and count. British English does not mean converting the currency."
  );

  const style = styleHits(draft);
  add(
    style.length === 0 ? "PASS" : "WARN",
    "American business idioms",
    style.length === 0 ? "none" : style.map((s) => `${s.label} → ${s.suggestion}`).join("; "),
    style.length === 0 ? null : "Replace the idiom unless it is a genuine technical or financial term."
  );

  const salutation = findSalutation(draft);
  if (!salutation) {
    add("PASS", "Salutation", "no salutation line found — check skipped");
  } else if (/to whom it may concern/i.test(salutation)) {
    add("FAIL", "Salutation", `"${salutation}" is dated and impersonal`, "Use `Dear Hiring Team,` or a named recipient. Never `To Whom It May Concern`.");
  } else if (/^dear (?:sirs?|madams?)(?:\s*(?:\/|or)\s*(?:sirs?|madams?))?\s*[,:]?$/i.test(salutation)) {
    add("WARN", "Salutation", `"${salutation}" is dated and impersonal`, "Use `Dear Hiring Team,` or a named recipient. Keep `Dear Sir/Madam` only for a formal letter with no named contact.");
  } else if (/^hey\b/i.test(salutation)) {
    add("WARN", "Salutation", `"${salutation}" is too casual for first contact`, "Use `Hi <Name>` once you know them, or `Dear <Name>` for a formal letter.");
  } else {
    add("PASS", "Salutation", `"${salutation}"`);
  }

  const signoff = findSignoff(draft);
  if (type === "cv") {
    add(
      signoff ? "FAIL" : "PASS",
      "Sign-off",
      signoff ? `"${signoff}" should not appear in a CV` : "none (correct for a CV)",
      signoff ? "Remove the sign-off and signature; a CV ends with the last section." : null
    );
  } else if (!signoff) {
    add("PASS", "Sign-off", "no sign-off line found — check skipped");
  } else if (/^sincerely$/i.test(signoff)) {
    if (type === "email") {
      add("WARN", "Sign-off", `"${signoff}" is over-formal in UK email`, "Use `Kind regards,` (or `Thanks` when asking for something).");
    } else {
      add("FAIL", "Sign-off", `"${signoff}" is the US form`, "Use `Yours sincerely,` if the reader is named, or `Yours faithfully,` if not.");
    }
  } else if (/^(best|warm regards|warmest regards|respectfully yours)$/i.test(signoff)) {
    add("WARN", "Sign-off", `"${signoff}" is not the UK default`, "Use `Kind regards,` for email or `Yours sincerely,` / `Yours faithfully,` for a formal letter.");
  } else if (/^best regards$/i.test(signoff)) {
    add("WARN", "Sign-off", `"${signoff}" is acceptable but Kind regards is the UK default`, "Use `Kind regards,` unless the correspondence is very formal.");
  } else if (/^(regards|kind regards|yours sincerely|yours faithfully|thanks|many thanks|best wishes)$/i.test(signoff)) {
    add("PASS", "Sign-off", `"${signoff}"`);
  } else {
    add("PASS", "Sign-off", `"${signoff}"`);
  }

  const forced = maskProtected(draft).match(FORCED) || [];
  add(
    forced.length === 0 ? "PASS" : "WARN",
    "Forced Britishisms",
    forced.length === 0 ? "none" : [...new Set(forced.map((f) => f.toLowerCase()))].join(", "),
    forced.length === 0 ? null : "Remove forced Britishisms. Keep the writing natural; do not replace them with more slang."
  );

  const hyperbole = maskProtected(draft).match(HYPERBOLE) || [];
  add(
    hyperbole.length === 0 ? "PASS" : "WARN",
    "Tone (hyperbole)",
    hyperbole.length === 0 ? "none" : [...new Set(hyperbole.map((h) => h.toLowerCase()))].join(", "),
    hyperbole.length === 0 ? null : "Replace superlatives with specific facts. British business writing understates."
  );

  const failed = checks.filter((c) => c.status === "FAIL").length;
  const verdict = failed === 0 ? "APPROVED" : `CHANGES NEEDED (${failed})`;

  const lines = [
    `BRITISH ENGLISH REVIEW — ${verdict}`,
    "",
    `Stats: ${words(draft)} words | ${spelling.length} US spelling group(s) | ${vocab.length} US vocabulary group(s) | ${dates.length} date issue(s)`,
    "",
    "CHECKS",
    ...checks.map((c) => `[${c.status}] ${c.label}: ${c.detail}`),
  ];

  if (fixes.length > 0) {
    lines.push("", "FIX LIST (apply exactly; keep everything that passes)", ...fixes.map((f, i) => `${i + 1}. ${f}`));
  }

  lines.push("", "DRAFT UNDER REVIEW", "--- DRAFT START ---", safeInput(draft), "--- DRAFT END ---");
  return lines.join("\n");
}

// ------------------------------------------------------------------ handler

module.exports.runtime = {
  handler: async function (args = {}) {
    const ctx = this || {};
    const config = ctx.config || {};
    const caller = `Edit British English${config.version ? ` v${config.version}` : ""}`;
    try {
      const a = args || {};
      const text = asText(a.text);
      const hasDraft = a.draft !== undefined && a.draft !== null;
      const draft = typeof a.draft === "string" ? asText(a.draft) : "";

      if (!isMeaningful(text, 12)) {
        return "BRITISH ENGLISH SKILL - INPUT NEEDED: paste the text to convert in `text`. A placeholder such as `<paste text here>` is not accepted.";
      }

      if (hasDraft) {
        if (!draft || !isMeaningful(draft, 12)) {
          return "BRITISH ENGLISH SKILL - INPUT NEEDED: the `draft` looks empty or is still a placeholder. Paste the converted text you want reviewed.";
        }
        if (typeof ctx.introspect === "function") ctx.introspect(`${caller}: reviewing ${words(draft)}-word draft`);
        return buildReview(a);
      }

      if (typeof ctx.introspect === "function") ctx.introspect(`${caller}: ${words(text)} words to convert`);
      return buildBrief(a);
    } catch (e) {
      const message = e && e.message ? e.message : String(e);
      if (typeof ctx.logger === "function") ctx.logger(`${caller} failed: ${message}`);
      return `BRITISH ENGLISH SKILL - ERROR: ${message}. Nothing was changed.`;
    }
  },
};
