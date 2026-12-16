// extract-job-description — AnythingLLM custom agent skill
// Fetches (or accepts) a job page, extracts the visible job content without
// inventing anything, and returns a structured plain-text JD that can be
// passed straight to write-cover-letter.
// Self-contained: no shared files, no packages.
"use strict";

const FETCH_TIMEOUT_MS = 15000;
const MAX_FETCH_BYTES = 8 * 1024 * 1024;
const MAX_PAGE_TEXT_CHARS = 2 * 1024 * 1024;
const MAX_SOURCE_CHARS = 60000;
const MAX_PAGE_LINES = 2000;
const MAX_ITEMS = 100;
const PAGE_CONTENT_LABEL = "PAGE CONTENT (verbatim)";
const JOB_CARD_SIGNAL = /\b(?:verified job|easy apply|actively reviewing applicants|be an early applicant|you(?:'|’)d be a top applicant|applicants?|posted \d+ (?:hour|day|week|month)s? ago)\b/i;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const ROLE_WORDS =
  /\b(?:engineer|engineering|architect|developer|programmer|manager|director|lead|analyst|designer|scientist|researcher|consultant|specialist|officer|administrator|coordinator|executive|president|head|vp|chief|intern|internship|associate|assistant|writer|editor|producer|marketer|recruiter|accountant|lawyer|nurse|teacher|technician|supervisor|owner|founder|operator|planner|strategist|auditor|controller|therapist|clinician|paralegal|secretary|clerk|representative|advisor|adviser|surveyor|buyer|chef|driver|mechanic|electrician|plumber|carpenter|welder|solicitor|barrister|actuary|economist|geologist|biologist|chemist|physicist|pharmacist|veterinarian|dentist|doctor|surgeon|midwife|paramedic|firefighter|police officer|social worker|care worker|support worker|teaching assistant)\b/i;

const JOB_BOARDS = [
  "linkedin", "indeed", "glassdoor", "monster", "ziprecruiter", "dice", "wellfound",
  "angel.co", "angellist", "reed", "totaljobs", "cv-library", "cwjobs", "seek",
  "careerbuilder", "simplyhired", "workday", "greenhouse", "lever", "smartrecruiters",
  "ashby", "bamboohr", "recruitee", "teamtailor", "personio", "jobvite", "icims",
  "taleo", "successfactors", "workable", "applytojob", "jobs", "careers",
];

// A single capitalised city in a title is a location, not an employer. This is
// deliberately a fixed list: guessing from shape would turn one-word company
// names such as "Globex" into locations.
const CITY_NAMES = new Set(
  (
    "london manchester birmingham edinburgh glasgow leeds bristol liverpool sheffield newcastle nottingham leicester coventry belfast cardiff swansea aberdeen dundee oxford cambridge brighton southampton portsmouth reading derby stoke york bath exeter norwich ipswich hull plymouth " +
    "dublin cork galway limerick " +
    "new york san francisco seattle austin boston chicago denver atlanta miami dallas houston phoenix san diego san jose los angeles toronto vancouver montreal ottawa calgary " +
    "berlin munich hamburg cologne frankfurt stuttgart dusseldorf paris lyon marseille toulouse amsterdam rotterdam hague utrecht brussels antwerp madrid barcelona valencia seville lisbon porto milan rome turin naples zurich geneva basel stockholm gothenburg copenhagen oslo helsinki warsaw krakow prague vienna budapest bucharest sofia athens istanbul " +
    "singapore tokyo osaka kyoto seoul hong kong shanghai beijing shenzhen bangalore bengaluru hyderabad pune mumbai delhi gurgaon noida chennai kolkata " +
    "sydney melbourne brisbane perth adelaide canberra auckland wellington dubai abu dhabi riyadh doha tel aviv cape town johannesburg nairobi lagos"
  ).split(/\s+/)
);

const SECTION_DEFS = [
  { key: "about", label: "ABOUT THE COMPANY", re: /^(?:about (?:us|the company|our company)|who we are|our story|company overview|the company|company profile|about the business)$/i },
  { key: "team", label: "ABOUT THE TEAM", re: /^(?:about the team|the team|our team|who you(?:'|’|‘)?ll work with|who you will work with|the department)$/i },
  { key: "summary", label: "ROLE SUMMARY", re: /^(?:about (?:the|this) (?:role|job|position|opportunity)|role overview|job overview|position overview|the opportunity|overview|summary|role summary|position summary|the role at a glance|what this role is about|the job|job description)$/i },
  { key: "responsibilities", label: "KEY RESPONSIBILITIES", re: /^(?:responsibilities|key responsibilities|what you(?:'|’|‘)?ll do|what you will do|what you(?:'|’|‘)?ll be doing|what you will be doing|what you(?:'|’|‘)?d be doing|key duties|duties|day[- ]to[- ]day|the role|your role|what the job involves|accountabilities|key accountabilities|role responsibilities|main responsibilities|your responsibilities|objectives|key objectives|what you(?:'|’|‘)?ll be responsible for|what you will be responsible for|responsibilities include)$/i },
  { key: "preferred", label: "NICE-TO-HAVE REQUIREMENTS", re: /^(?:preferred|preferred qualifications|preferred requirements|preferred skills|nice[- ]to[- ]haves?|nice[- ]to[- ]have requirements|desirable|desirable skills|bonus|bonus points|advantageous|good to have|not essential|ideally|extra credit|stand out|stand-out|even better|it(?:'|’)?s a bonus if)$/i },
  { key: "requirements", label: "MUST-HAVE REQUIREMENTS", re: /^(?:requirements|required|must[- ]haves?|must[- ]have requirements|what we(?:'|’|‘)?re looking for|what we are looking for|what you(?:'|’|‘)?ll need|what you will need|qualifications|essential|essential requirements|minimum qualifications|minimum requirements|who you are|about you|skills and experience|experience and skills|you bring|what you bring|required skills|required experience|basic qualifications|key requirements|the requirements|your background|what we need|what you need|experience required|knowledge and experience|skills, experience|skills & experience|experience)$/i },
  { key: "skills", label: "SKILLS AND TECHNOLOGIES", re: /^(?:tech stack|technology stack|technologies|technology|tools|technical skills|skills|key skills|tech|platform|stack|tools and technologies|technologies we use|our stack|you(?:'|’|‘)?ll use)$/i },
  { key: "benefits", label: "BENEFITS AND PACKAGE", re: /^(?:benefits|what we offer|what you(?:'|’|‘)?ll get|what you will get|perks|compensation|compensation and benefits|salary and benefits|package|the package|why join|why join us|why work here|why work with us|we offer|rewards|benefits and perks|what(?:'|’)?s in it for you|our offer)$/i },
  { key: "process", label: "HIRING PROCESS", re: /^(?:hiring process|interview process|application process|how to apply|next steps|recruitment process|what happens next|the process|our process|selection process|interview stages|application steps)$/i },
  { key: "legal", label: "", re: /^(?:equal opportunity|equal opportunities|eeo|diversity|inclusion|privacy|data protection|accommodation|reasonable adjustments|legal|disclaimer)$/i },
];

const CHROME_RES = [
  /^(?:skip to (?:main )?content|main content|menu|search|search jobs|sign in|log in|login|join now|join|register|apply now|apply|easy apply|save(?: job| this job)?|share|report (?:this |a )?job|back to (?:search|jobs|results)|view all jobs|similar jobs|related jobs|recommended jobs|people also viewed|show more|show less|read more|see more|load more|view more|more options|job alerts?|create alert|set alert)$/i,
  /^(?:cookie|we use cookies|privacy policy|terms (?:of|and) (?:use|service)|all rights reserved|©|follow us|connect with us|download the app|get the app)\b/i,
  /^(?:home|jobs|careers|companies|services|about us|contact|blog|pricing|for employers|post a job)(?:\s*[\/>|›]\s*(?:home|jobs|careers|companies|services|about us|contact|blog|pricing|for employers|post a job))+$/i,
  /^(?:linkedin|indeed|glassdoor|monster|ziprecruiter|reed|totaljobs|seek|careerbuilder)(?:\.(?:com|co\.uk|com\.au))?$/i,
  /^(?:you (?:need|must) (?:to )?(?:enable|have) javascript|enable javascript|javascript is (?:required|disabled)|this site (?:requires|uses) javascript)/i,
  /^(?:access denied|forbidden|captcha|verify you are human|are you a robot|unusual traffic|too many requests)/i,
];

// ---------------------------------------------------------------- primitives

function asText(value) {
  return String(value == null ? "" : value).replace(/\r\n?/g, "\n").trim();
}

function safeInput(value) {
  return asText(value).replace(/^\s*---\s*(?:JD|DRAFT)\s+(?:START|END)\s*---\s*$/gim, "[delimiter removed]");
}

function oneLine(value, max = 400) {
  return asText(value).replace(/\s+/g, " ").trim().slice(0, max);
}

function words(text) {
  return asText(text).split(/\s+/).filter(Boolean).length;
}

function isMeaningful(value, min = 40) {
  const text = asText(value);
  if (text.length < min) return false;
  if (looksLikePlaceholderTag(text)) return false;
  if (/\[(?:paste|insert|your|add)\b[^\]]*\](?!\s*\()/i.test(text)) return false;
  if (/lorem ipsum/i.test(text)) return false;
  return true;
}

// Only reject a short input that is essentially one fake tag. A real page with
// `class="job-description"` or `id="page"` is not a placeholder.
function looksLikePlaceholderTag(text) {
  if (text.length > 400) return false;
  const tags = text.match(/<[^>\n]{0,200}>/g) || [];
  if (!tags.length) return false;
  const fake = tags.some((tag) => /^<\s*(?:paste|insert|add|resume|cv|job|description|page|url|text)\b[^>]*>$/i.test(tag));
  if (!fake) return false;
  return text.replace(/<[^>\n]{0,200}>/g, "").trim().length < 80;
}

function escapeRe(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalize(value) {
  return asText(value)
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[^a-z0-9+#./%&' -]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function contentTokens(value) {
  return normalize(value)
    .split(" ")
    .map((token) => token.replace(/[.,;:!?)\]}"']+$/g, "").replace(/^[("'\[\]]+/g, ""))
    .filter((token) => token.length > 1 && !/^(?:and|the|for|with|you|your|our|are|will|that|this|from|have|has|not|but|all|any|can|into|over|under|more|most|able|who|what|when|where|how|its|their|they|them|use|using|work|working|role|job|at|of|is|in|to|on|by|or|as|an|be|was|were|it|we|us|if|no|so|than|then|there|these|those|which|while|whom|why|would|should|could|may|might|must|do|does|did|had|been|being|also|just|very|other|such|only|own|same|too|up|down|out|about|again|further|once|here|both|each|few|some|many)$/.test(token));
}

function coverage(line, source) {
  const tokens = contentTokens(line);
  if (tokens.length === 0) return 1;
  const haystack = ` ${normalize(source)} `;
  let found = 0;
  for (const token of tokens) {
    if (haystack.includes(` ${token} `) || haystack.includes(`${token} `) || haystack.includes(` ${token}`)) found += 1;
  }
  return found / tokens.length;
}

function numberTokens(text) {
  const out = new Map();
  const re =
    /(?<![\w.])(?:(USD|GBP|EUR|AUD|NZD|CAD|CHF|JPY|INR|SGD|HKD)\s?)?([$£€₹¥])?\s?(\d[\d,]*(?:\.\d+)?)(\s?(million|billion|trillion|bn|plus|%|x|k|m|\+))?/gi;
  let m;
  while ((m = re.exec(asText(text))) !== null) {
    const currency = m[1]
      ? m[1].toUpperCase()
      : m[2]
        ? SYMBOL_CODES[m[2]]
        : "";
    const raw = m[3].replace(/,/g, "");
    const numeric = Number(raw);
    if (!Number.isFinite(numeric)) continue;
    const unitRaw = String(m[4] || "").toLowerCase().replace(/\s+/g, "");
    const unit = unitRaw === "million" ? "m"
      : unitRaw === "billion" ? "bn"
        : unitRaw === "trillion" ? "tn"
          : unitRaw === "plus" ? "+"
            : unitRaw;
    const key = `${currency}|${numeric}|${unit}`;
    if (!out.has(key)) out.set(key, m[0].replace(/\s+/g, " ").trim());
  }
  return out;
}

function currencyTokens(text) {
  const out = new Map();
  const re =
    /(?<![\w])([$£€₹¥]|(?:USD|GBP|EUR|AUD|NZD|CAD|CHF|JPY|INR|SGD|HKD)(?![A-Za-z])|\b(?:dollars?|pounds?|sterling|euros?|rupees?|yen)\b)/gi;
  let m;
  while ((m = re.exec(asText(text))) !== null) {
    const raw = m[1];
    const lower = raw.toLowerCase();
    const code = SYMBOL_CODES[raw]
      || (lower === "dollars" || lower === "dollar" ? "USD"
        : lower === "pounds" || lower === "pound" || lower === "sterling" ? "GBP"
          : lower === "euros" || lower === "euro" ? "EUR"
            : lower === "rupees" || lower === "rupee" ? "INR"
              : lower === "yen" ? "JPY"
                : raw.toUpperCase());
    if (!/^[A-Z]{3}$/.test(code)) continue;
    out.set(code, (out.get(code) || 0) + 1);
  }
  return out;
}

function unsupportedNumbers(draft, source) {
  const allowed = numberTokens(source);
  const hits = [];
  for (const [token, snippet] of numberTokens(draft)) {
    if (!allowed.has(token)) hits.push({ token, snippet });
  }
  return hits;
}

function uniquePush(list, value) {
  const text = oneLine(value, 1000);
  if (!text) return;
  const key = normalize(text);
  if (!key) return;
  if (!list.some((item) => normalize(item) === key)) list.push(text);
}

// -------------------------------------------------------------- html / source

const ENTITIES = {
  nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", mdash: "—",
  ndash: "–", hellip: "…", bull: "•", middot: "·", laquo: "«", raquo: "»",
  ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", trade: "™", copy: "©",
  reg: "®", deg: "°", euro: "€", pound: "£", yen: "¥", cent: "¢", times: "×",
  divide: "÷", plusmn: "±", frac12: "½", frac14: "¼", frac34: "¾", sect: "§",
  para: "¶", dagger: "†", permil: "‰", prime: "′", Prime: "″", larr: "←",
  rarr: "→", uarr: "↑", darr: "↓", harr: "↔", ensp: " ", emsp: " ", thinsp: " ",
};

function decodeEntities(text) {
  return String(text == null ? "" : text).replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]+);/gi, (match, code) => {
    if (code[0] === "#") {
      const hex = code[1] && code[1].toLowerCase() === "x";
      const value = Number.parseInt(hex ? code.slice(2) : code.slice(1), hex ? 16 : 10);
      if (Number.isFinite(value)) {
        try {
          return String.fromCodePoint(value);
        } catch {
          return match;
        }
      }
      return match;
    }
    const key = code.toLowerCase();
    return Object.prototype.hasOwnProperty.call(ENTITIES, key) ? ENTITIES[key] : match;
  });
}

function htmlToLines(html) {
  let source = String(html == null ? "" : html);
  source = source.replace(/<!--[\s\S]*?-->/g, " ");
  source = source.replace(/<(script|style|noscript|template|svg|iframe|canvas|select|button|input|textarea|header|footer|nav|aside|head)\b[\s\S]*?<\/\1>/gi, " ");
  source = source.replace(/<(?:br|hr)\s*\/?>/gi, "\n");
  source = source.replace(/<\/(?:p|div|section|article|main|header|footer|aside|li|ul|ol|h[1-6]|title|tr|table|blockquote|pre|dd|dt|figure|figcaption)>/gi, "\n");
  source = source.replace(/<li\b[^>]*>/gi, "\n");
  source = source.replace(/<[^>]{0,1000}>/g, " ");
  source = decodeEntities(source)
    .replace(/\u00a0/g, " ")
    .replace(/[ \t\f\v]+/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  return source;
}

function plainTextToLines(text) {
  const raw = String(text == null ? "" : text);
  if (/<(?:html|body|main|article|div|p|li|h[1-6])\b/i.test(raw)) return htmlToLines(raw);
  return decodeEntities(raw)
    .split("\n")
    .map((line) => line.replace(/[ \t\f\v]+/g, " ").trim())
    .filter(Boolean);
}

function metaContent(html, key) {
  const tags = String(html || "").match(/<meta\b[^>]*>/gi) || [];
  const wanted = new RegExp(`(?:name|property)\\s*=\\s*["']${escapeRe(key)}["']`, "i");
  for (const tag of tags) {
    if (!wanted.test(tag)) continue;
    const content = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (content) return decodeEntities(content[1] != null ? content[1] : content[2]);
  }
  return "";
}

function pageTitleTag(html) {
  const match = String(html || "").match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return match ? decodeEntities(match[1]).replace(/\s+/g, " ").trim() : "";
}

function headingOnes(html) {
  const out = [];
  const re = /<h1\b[^>]*>([\s\S]*?)<\/h1>/gi;
  let match;
  while ((match = re.exec(String(html || ""))) !== null) {
    const text = htmlToLines(match[1]).join(" ").trim();
    if (text) out.push(text);
  }
  return out;
}

function jsonLdBlocks(html) {
  const out = [];
  const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = re.exec(String(html || ""))) !== null) {
    const raw = match[1].trim().replace(/^<!--/, "").replace(/-->$/, "").trim();
    if (!raw) continue;
    try {
      out.push(JSON.parse(raw));
    } catch {
      // Ignore malformed JSON-LD; the visible page text is still parsed.
    }
  }
  return out;
}

function findJobPostings(value, depth = 0, out = []) {
  if (!value || depth > 7) return out;
  if (Array.isArray(value)) {
    for (const item of value) findJobPostings(item, depth + 1, out);
    return out;
  }
  if (typeof value !== "object") return out;
  const type = value["@type"];
  const types = Array.isArray(type) ? type : [type];
  if (types.some((item) => String(item).toLowerCase() === "jobposting")) {
    out.push(value);
    return out;
  }
  for (const key of ["@graph", "mainEntity", "itemListElement", "item", "about"]) {
    if (value[key]) findJobPostings(value[key], depth + 1, out);
  }
  return out;
}

// Listing pages and aggregators publish several JobPosting blocks. Correlate
// them with the visible <h1>/og:title before choosing, so the extract cannot
// silently describe a different advert.
function jsonLdJobPosting(html) {
  const postings = [];
  for (const block of jsonLdBlocks(html)) findJobPostings(block, 0, postings);
  if (postings.length === 0) return { job: null, ambiguous: false, count: 0 };
  if (postings.length === 1) return { job: postings[0], ambiguous: false, count: 1 };

  const visible = [pageTitleTag(html), metaContent(html, "og:title"), ...headingOnes(html)]
    .map((value) => oneLine(value, 260))
    .filter(Boolean);
  let best = null;
  let bestScore = -1;
  for (const posting of postings) {
    const title = oneLine(posting.title || "", 260);
    if (!title) continue;
    const score = Math.max(0, ...visible.map((value) => coverage(title, value)));
    if (score > bestScore) {
      best = posting;
      bestScore = score;
    }
  }
  if (best && bestScore >= 0.6) return { job: best, ambiguous: false, count: postings.length };
  return { job: null, ambiguous: true, count: postings.length };
}

function orgName(value) {
  if (!value) return "";
  if (typeof value === "string") return oneLine(value, 160);
  if (Array.isArray(value)) {
    for (const item of value) {
      const name = orgName(item);
      if (name) return name;
    }
    return "";
  }
  if (typeof value === "object") return oneLine(value.name || value.legalName || "", 160);
  return "";
}

function placeText(value) {
  if (!value) return "";
  if (typeof value === "string") return oneLine(value, 200);
  if (Array.isArray(value)) return value.map((item) => placeText(item)).filter(Boolean).join("; ");
  if (typeof value !== "object") return "";
  const address = value.address && typeof value.address === "object" ? value.address : value;
  const parts = [];
  const locality = address.addressLocality || address.addressCity || "";
  const region = address.addressRegion || address.addressState || "";
  const country = address.addressCountry;
  if (locality) parts.push(oneLine(locality, 80));
  if (region && normalize(region) !== normalize(locality)) parts.push(oneLine(region, 80));
  const countryName = typeof country === "string" ? country : orgName(country);
  if (countryName) parts.push(oneLine(countryName, 80));
  if (parts.length === 0 && value.name) parts.push(oneLine(value.name, 80));
  return parts.filter(Boolean).join(", ");
}

function formatAmount(value, currency) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  const formatted = new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(number);
  const symbols = { GBP: "£", USD: "$", EUR: "€", INR: "₹", JPY: "¥", CAD: "C$", AUD: "A$" };
  const symbol = symbols[String(currency || "").toUpperCase()];
  return symbol ? `${symbol}${formatted}` : formatted;
}

function formatSalary(value) {
  if (!value) return "";
  if (typeof value === "string") return oneLine(value, 240);
  if (typeof value === "number") return String(value);
  const currency = oneLine(value.currency || (value.value && value.value.currency) || "", 12);
  const inner = value.value && typeof value.value === "object" ? value.value : value;
  const min = inner.minValue != null ? inner.minValue : inner.value;
  const max = inner.maxValue != null ? inner.maxValue : inner.value;
  const unitRaw = oneLine(inner.unitText || value.unitText || "", 20).toLowerCase();
  const unit = unitRaw === "year" || unitRaw === "annual" ? "per year"
    : unitRaw === "month" ? "per month"
      : unitRaw === "week" ? "per week"
        : unitRaw === "day" ? "per day"
          : unitRaw === "hour" ? "per hour" : "";
  let amount = "";
  if (min != null && max != null && String(min) !== String(max)) {
    amount = `${formatAmount(min, currency)}–${formatAmount(max, currency)}`;
  } else if (min != null || max != null) {
    amount = formatAmount(min != null ? min : max, currency);
  }
  if (!amount) return "";
  const code = currency ? ` (${currency})` : "";
  return `${amount}${unit ? ` ${unit}` : ""}${code}`.trim();
}

function jobPostingText(job) {
  if (!job || !job.description) return "";
  return htmlToLines(job.description).join("\n");
}

// -------------------------------------------------------------------- fetch

function isPrivateHostname(hostname) {
  const host = String(hostname || "")
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "");
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".home.arpa") ||
    host === "metadata.google.internal"
  ) {
    return true;
  }
  if (host.includes(":")) {
    if (host === "::" || host === "::1") return true;
    if (/^f[cd][0-9a-f]{2}:/.test(host)) return true; // fc00::/7 unique local
    if (/^fe[89ab][0-9a-f]:/.test(host)) return true; // fe80::/10 link local
    const mapped = host.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
    if (mapped) return isPrivateHostname(mapped[1]);
    return false;
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split(".").map(Number);
    if (parts.some((part) => part > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local and cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true; // multicast and reserved
    return false;
  }
  return false;
}

function normaliseUrl(raw) {
  let value = oneLine(raw, 2000);
  if (!value) return "";
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) value = `https://${value}`;
  try {
    const parsed = new URL(value);
    if (!/^https?:$/i.test(parsed.protocol)) return "";
    if (parsed.username || parsed.password) return "";
    if (!parsed.hostname.includes(".")) return "";
    if (!/\.[a-z]{2,}$/i.test(parsed.hostname)) return "";
    if (isPrivateHostname(parsed.hostname)) return "";
    return parsed.toString();
  } catch {
    return "";
  }
}

function decodeChunks(chunks) {
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

async function readCapped(response) {
  const declared = Number((response.headers && response.headers.get && response.headers.get("content-length")) || 0);
  if (Number.isFinite(declared) && declared > MAX_FETCH_BYTES) {
    return { error: `the page is larger than ${Math.round(MAX_FETCH_BYTES / 1024 / 1024)} MB` };
  }
  if (!response.body || typeof response.body.getReader !== "function" || typeof TextDecoder !== "function") {
    const text = await response.text();
    if (text.length > MAX_FETCH_BYTES) return { text: text.slice(0, MAX_FETCH_BYTES), truncated: true };
    return { text, truncated: false };
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    if (total + value.byteLength > MAX_FETCH_BYTES) {
      const remaining = Math.max(0, MAX_FETCH_BYTES - total);
      if (remaining) chunks.push(value.subarray(0, remaining));
      try {
        await reader.cancel();
      } catch {
        // Ignore a failed cancel; the bytes already read are discarded.
      }
      return { text: decodeChunks(chunks), truncated: true };
    }
    chunks.push(value);
    total += value.byteLength;
  }
  return { text: decodeChunks(chunks), truncated: false };
}

async function fetchPage(url) {
  if (typeof fetch !== "function") {
    return { error: "this AnythingLLM runtime does not expose fetch()" };
  }
  const controller = new AbortController();
  const deadline = Date.now() + FETCH_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    let current = url;
    for (let hop = 0; hop <= 5; hop += 1) {
      let parsed;
      try {
        parsed = new URL(current);
      } catch {
        return { error: "invalid URL" };
      }
      if (!/^https?:$/i.test(parsed.protocol)) return { error: "only http(s) URLs are supported" };
      if (!parsed.hostname.includes(".") || !/\.[a-z]{2,}$/i.test(parsed.hostname) || isPrivateHostname(parsed.hostname)) {
        return { error: "refusing to fetch a private or internal address" };
      }
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        return { error: `the page took longer than ${Math.round(FETCH_TIMEOUT_MS / 1000)} seconds to respond` };
      }
      const response = await fetch(current, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5",
          "Accept-Language": "en",
          "Cache-Control": "no-cache",
        },
      });
      if (response.status === 301 || response.status === 302 || response.status === 303 || response.status === 307 || response.status === 308) {
        const location = response.headers && response.headers.get && response.headers.get("location");
        if (!location) return { error: "redirect response without a Location header" };
        current = new URL(location, current).toString();
        continue;
      }
      const contentType = (response.headers && response.headers.get && response.headers.get("content-type")) || "";
      if (!response.ok) {
        return { error: `HTTP ${response.status} ${response.statusText || ""}`.trim(), status: response.status };
      }
      if (!/html|text|json/i.test(contentType)) {
        return { error: `unsupported content type "${contentType || "unknown"}"` };
      }
      const body = await readCapped(response);
      if (body.error) return { error: body.error };
      if (body.truncated) {
        return { error: `the page is larger than ${Math.round(MAX_FETCH_BYTES / 1024 / 1024)} MB` };
      }
      return {
        html: body.text,
        finalUrl: response.url || current,
        status: response.status,
        contentType,
        truncated: body.truncated,
      };
    }
    return { error: "too many redirects" };
  } catch (e) {
    const message = e && e.name === "AbortError"
      ? `the page took longer than ${Math.round(FETCH_TIMEOUT_MS / 1000)} seconds to respond`
      : (e && e.message ? e.message : String(e));
    return { error: message };
  } finally {
    clearTimeout(timer);
  }
}

// --------------------------------------------------------- lines and headings

function isChrome(line) {
  const text = oneLine(line, 400);
  if (!text) return true;
  if (CHROME_RES.some((re) => re.test(text))) return true;
  if (/^\d+\s+(?:hour|day|week|month)s?\s+ago$/i.test(text)) return true;
  if (/^(?:posted|updated|advertised)\s+\d+\s+(?:hour|day|week|month)s?\s+ago$/i.test(text)) return true;
  if (/^(?:be an early applicant|early applicant|actively recruiting|urgently hiring|new job)$/i.test(text)) return true;
  if (/^\d[\d,.]*\s*(?:applicants?|views?|followers?|connections?)$/i.test(text)) return true;
  return false;
}

function headingText(line) {
  return asText(line)
    .replace(/^[\s#>*•·▪◦●]+/, "")
    .replace(/^\d{1,2}[.)]\s+/, "")
    .replace(/^[\[(]\d{1,2}[\])]\s+/, "")
    .replace(/[:\s]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function headingKey(line) {
  const text = headingText(line);
  if (!text || text.length > 90 || words(text) > 10) return "";
  for (const def of SECTION_DEFS) {
    if (def.re.test(text)) return def.key;
  }
  return "";
}

function splitInlineHeading(line) {
  const text = oneLine(line, 1000);
  const match = text.match(/^([A-Za-z][A-Za-z0-9 '&/(),.+’'\-]{1,70}?)\s*[:\-–—]\s+(.+)$/);
  if (!match) return null;
  const key = headingKey(match[1]);
  if (!key) return null;
  return { key, rest: match[2] };
}

function cleanLine(line) {
  return oneLine(line, 4000)
    .replace(/^[\s]*[•·▪◦●*\-–—]\s*/, "")
    .replace(/^\d{1,2}[.)]\s+/, "")
    .trim();
}

const SHORT_TECH = /^(?:Go|C#|C\+\+|R|UI|UX|QA|ML|AI|BI|DB|OS|SRE|ETL|API|AWS|GCP|SQL|CSS|PHP|JVM|CI|CD|IaC|K8s|VM|VMs)$/i;

function cleanItems(lines) {
  const out = [];
  for (const raw of lines) {
    const line = cleanLine(raw);
    if (!line || (line.length < 3 && !SHORT_TECH.test(line))) continue;
    if (isChrome(line)) continue;
    if (/^[\W_]+$/.test(line)) continue;
    if (/^(?:show|see|view|read|load) (?:more|less)$/i.test(line)) continue;
    if (/^(?:job id|reference|req(?:uisition)? id|ref(?:erence)?(?: number)?)\s*[:#]/i.test(line)) continue;
    uniquePush(out, line);
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

function parseSections(lines) {
  const buckets = {};
  const order = [];
  const intro = [];
  let current = "";
  const ensure = (key) => {
    if (!buckets[key]) {
      buckets[key] = [];
      order.push(key);
    }
  };

  for (const raw of lines) {
    const line = oneLine(raw, 4000);
    if (!line) continue;
    const inline = splitInlineHeading(line);
    if (inline) {
      current = inline.key;
      ensure(current);
      buckets[current].push(inline.rest);
      continue;
    }
    if (!/^\s*(?:[-*•·▪◦●]|\d{1,2}[.)])\s+/.test(line)) {
      const key = headingKey(line);
      if (key) {
        current = key;
        ensure(current);
        continue;
      }
    }
    if (current) buckets[current].push(line);
    else intro.push(line);
  }

  const sections = {};
  for (const key of order) {
    const items = cleanItems(buckets[key]);
    if (items.length) sections[key] = items;
  }
  return {
    sections,
    order: order.filter((key) => sections[key]),
    intro: cleanItems(intro),
  };
}

function mergeParsed(target, extra) {
  for (const key of extra.order) {
    if (!target.sections[key]) {
      target.sections[key] = extra.sections[key].slice();
      target.order.push(key);
      continue;
    }
    for (const item of extra.sections[key]) uniquePush(target.sections[key], item);
  }
  if (target.intro.length === 0 && extra.intro.length) target.intro = extra.intro.slice();
}

// A "You will lead…" line is a responsibility even when it sits under a
// Requirements heading. "You will need/have…" stays a requirement.
function reclassify(parsed) {
  const requirements = parsed.sections.requirements;
  if (!requirements || requirements.length === 0) return;
  const moved = [];
  parsed.sections.requirements = requirements.filter((line) => {
    if (/^(?:you will|you'll|you’ll)\s+(?!need\b|have\b|be\b|bring\b|require\b|possess\b|hold\b)/i.test(line)) {
      moved.push(line);
      return false;
    }
    return true;
  });
  if (parsed.sections.requirements.length === 0) {
    delete parsed.sections.requirements;
    parsed.order = parsed.order.filter((key) => key !== "requirements");
  }
  if (moved.length) {
    if (!parsed.sections.responsibilities) {
      parsed.sections.responsibilities = [];
      parsed.order.push("responsibilities");
    }
    for (const line of moved) uniquePush(parsed.sections.responsibilities, line);
  }
}

// ------------------------------------------------------------ field spotting

const FIELD_DEFS = [
  { key: "role", label: "Role title", re: /^(?:role|job title|position|vacancy|title)\s*[:\-–—]\s*(.+)$/i },
  { key: "company", label: "Company", re: /^(?:company|employer|organisation|organization|business)\s*[:\-–—]\s*(.+)$/i },
  { key: "location", label: "Location", re: /^(?:location|work location|office|based in|base location|job location)\s*[:\-–—]\s*(.+)$/i },
  { key: "workMode", label: "Work mode", re: /^(?:work mode|working pattern|work arrangement|remote|hybrid|on[- ]?site)\s*[:\-–—]\s*(.+)$/i },
  { key: "employmentType", label: "Employment type", re: /^(?:job type|employment type|contract type|hours|schedule)\s*[:\-–—]\s*(.+)$/i },
  { key: "seniority", label: "Seniority", re: /^(?:seniority|level|job level|grade)\s*[:\-–—]\s*(.+)$/i },
  { key: "salary", label: "Salary or compensation", re: /^(?:salary|salary range|compensation|remuneration|pay|pay range|rate)\s*[:\-–—]\s*(.+)$/i },
  { key: "posted", label: "Posted date", re: /^(?:posted|date posted|published|advertised|posting date)\s*[:\-–—]\s*(.+)$/i },
  { key: "closes", label: "Closing date", re: /^(?:closing date|closes|apply by|deadline|application deadline|valid through)\s*[:\-–—]\s*(.+)$/i },
];

function extractFields(lines) {
  const fields = {};
  const remaining = [];
  for (const line of lines) {
    let matched = false;
    for (const def of FIELD_DEFS) {
      if (fields[def.key]) continue;
      const match = oneLine(line, 1000).match(def.re);
      if (!match) continue;
      const value = oneLine(match[1], 320).replace(/[.;,]+$/, "").trim();
      if (def.key === "salary" && value) {
        const money = /[$£€₹¥]\s?\d|\b\d[\d,.]*\s?(?:k|per (?:year|annum|month|hour|day|week))\b|\b(?:USD|GBP|EUR|AUD|NZD|CAD|CHF|JPY|INR|SGD|HKD)\s?\d|\b(?:competitive|negotiable|doe|commensurate)\b/i.test(value);
        if (!money) continue;
      }
      if (value) fields[def.key] = value;
      matched = true;
      break;
    }
    if (!matched) remaining.push(line);
  }
  return { fields, lines: remaining };
}

function firstLineValue(lines, patterns) {
  for (const line of lines) {
    for (const pattern of patterns) {
      const match = oneLine(line, 600).match(pattern);
      if (match && match[1]) return oneLine(match[1], 320).replace(/[.;,]+$/, "").trim();
    }
  }
  return "";
}

// -------------------------------------------------------------- title parsing

function looksLikeLocation(value) {
  const text = oneLine(value, 160);
  if (!text) return false;
  if (/^(?:remote|hybrid|on[- ]?site|in[- ]office|office[- ]based)(?:\b|\s*[-–—,/|(])/i.test(text)) return true;
  if (/^[A-Z][A-Za-z .'’\-]+,\s*(?:[A-Z]{2}|[A-Z][a-z]+|UK|USA|US|United Kingdom|United States|Ireland|Canada|Australia|India|Germany|France|Netherlands|Spain|Portugal|Poland|Singapore|Japan|China|Brazil|Mexico|South Africa|New Zealand)$/i.test(text)) return true;
  if (CITY_NAMES.has(text.toLowerCase())) return true;
  if (/^(?:the\s+)?(?:UK|USA|US|United Kingdom|United States|Ireland|Canada|Australia|India|Germany|France|Netherlands|Spain|Portugal|Poland|Singapore|Japan|China|Brazil|Mexico|South Africa|New Zealand|Europe|EMEA|APAC)$/i.test(text)) return true;
  return false;
}

function looksLikeEmployment(value) {
  return /\b(?:full[- ]time|part[- ]time|permanent|fixed[- ]term|contract(?:or)?|temporary|intern(?:ship)?|freelance|casual)\b/i.test(value);
}

function classifyParenthetical(value) {
  const text = oneLine(value, 160);
  if (!text) return "";
  if (looksLikeLocation(text)) return "location";
  if (looksLikeEmployment(text)) return "employment";
  return "";
}

function parentheticalInfo(text) {
  const info = { location: "", employment: "", clean: asText(text) };
  const re = /\(([^)]*)\)/g;
  let match;
  while ((match = re.exec(asText(text))) !== null) {
    const kind = classifyParenthetical(match[1]);
    if (kind === "location" && !info.location) info.location = oneLine(match[1], 160);
    if (kind === "employment" && !info.employment) info.employment = oneLine(match[1], 80);
    if (kind) info.clean = info.clean.replace(match[0], " ");
  }
  info.clean = oneLine(info.clean, 240).replace(/\s+([,.;])/g, "$1").replace(/[,\s]+$/, "").trim();
  return info;
}

function splitTitleParts(raw) {
  return oneLine(raw, 260)
    .replace(/[.。]\s*$/, "")
    .split(/\s*\|\s*|\s+[—–]\s+|\s+-\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function cleanRole(raw) {
  let text = parentheticalInfo(oneLine(raw, 260)).clean;
  text = text
    .replace(/^job application for\s+/i, "")
    .replace(/^apply (?:for|to)\s+/i, "")
    .replace(/^vacancy\s*[:\-–—]\s*/i, "")
    .replace(/^we are hiring (?:a|an)\s+/i, "")
    .replace(/^hiring\s*[:\-–—]\s*/i, "")
    .replace(/^careers? at\s+/i, "")
    .replace(/^jobs? at\s+/i, "")
    .replace(/^welcome to\s+/i, "")
    .replace(/\s+job(?:s)? in\s+[A-Z][A-Za-z .'’\-]+$/i, "")
    .replace(/\s*\((?:m\/f\/d|f\/m\/d|m\/w\/d|all genders)\)\s*$/i, "")
    .replace(/\s*[-–—|]\s*(?:linkedin|indeed|glassdoor|monster|ziprecruiter|reed|totaljobs|seek|careers?|jobs?|hiring|talent acquisition)\b.*$/i, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, "")
    .trim();
  return text.slice(0, 160);
}

function cleanCompany(raw) {
  let text = parentheticalInfo(oneLine(raw, 200)).clean;
  text = text
    .replace(/^at\s+/i, "")
    .replace(/\s+(?:careers?|jobs?|hiring|talent acquisition|recruitment|career site)\s*$/i, "")
    .replace(/\s*[-–—|]\s*(?:careers?|jobs?|hiring|talent acquisition|recruitment)\b.*$/i, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, "")
    .trim();
  if (!text || text.length > 100) return "";
  const bare = normalize(text).replace(/\.(?:com|co\.uk|org|net|io|ai|co|uk|au|de|fr|nl|es|it|ca|in|us)$/i, "");
  if (JOB_BOARDS.some((board) => normalize(board) === bare || normalize(board) === normalize(text))) return "";
  if (looksLikeLocation(text)) return "";
  if (/^(?:careers?|jobs?|job search|hiring|talent|recruitment|remote|hybrid|on[- ]?site)$/i.test(text)) return "";
  return text;
}

function titleCandidatesFrom(html, job) {
  const out = [];
  if (job && job.title) out.push(oneLine(job.title, 260));
  const ogTitle = metaContent(html, "og:title");
  if (ogTitle) out.push(ogTitle);
  for (const heading of headingOnes(html)) out.push(heading);
  const titleTag = pageTitleTag(html);
  if (titleTag) out.push(titleTag);
  return out.filter(Boolean);
}

function roleFromProse(lines) {
  for (const line of lines.slice(0, 20)) {
    const text = oneLine(line, 260);
    let m = text.match(/\b(?:hiring|looking for|seeking)\s+(?:a|an)?\s*([A-Z][A-Za-z0-9 /&'().+-]{2,80}?)(?:\s+to\s+|\s+who\s+|[,.;]|$)/i);
    if (!m) m = text.match(/\bis hiring\s+(?:a|an)?\s*([A-Z][A-Za-z0-9 /&'().+-]{2,80}?)(?:\s+to\s+|\s+who\s+|[,.;]|$)/i);
    if (!m) continue;
    const role = cleanRole(m[1]);
    if (role && ROLE_WORDS.test(role)) return role;
  }
  return "";
}

function bestRoleFromTitles(candidates) {
  const cleaned = [];
  for (const raw of candidates) {
    for (const part of splitTitleParts(raw)) {
      const value = cleanRole(part);
      if (value) cleaned.push({ raw, value });
    }
  }
  for (const item of cleaned) {
    if (ROLE_WORDS.test(item.value)) return item.value;
  }
  for (const item of cleaned) {
    if (/careers?|jobs?|job search|welcome|home|apply/i.test(item.raw) && !ROLE_WORDS.test(item.value)) continue;
    if (item.value.length <= 80 && !looksLikeLocation(item.value) && !looksLikeEmployment(item.value)) return item.value;
  }
  return "";
}

function companyFromTitles(candidates, role) {
  for (const raw of candidates) {
    const parts = splitTitleParts(raw);
    const roleParts = parts.filter((part) => ROLE_WORDS.test(part) || normalize(part) === normalize(role));
    for (const part of parts) {
      if (roleParts.includes(part)) continue;
      if (ROLE_WORDS.test(part)) continue;
      if (looksLikeLocation(part) || looksLikeEmployment(part)) continue;
      if (/^(?:careers?|jobs?|job search|welcome|home|hiring|talent|recruitment|apply)$/i.test(part)) continue;
      const company = cleanCompany(part);
      if (company) return company;
    }
    const at = oneLine(raw, 260).match(/\s+(?:at|@)\s+([^|–—]+)/i);
    if (at) {
      const company = cleanCompany(at[1]);
      if (company) return company;
    }
  }
  return "";
}

function locationFromTitles(candidates) {
  for (const raw of candidates) {
    const text = oneLine(raw, 260);
    const parens = text.match(/\(([^)]*)\)/g) || [];
    for (const paren of parens) {
      const inner = paren.slice(1, -1);
      if (classifyParenthetical(inner) === "location") return oneLine(inner, 160);
    }
    const parts = splitTitleParts(text);
    for (const part of parts) {
      if (looksLikeLocation(part) && !looksLikeEmployment(part)) return oneLine(part, 160);
    }
  }
  return "";
}

function employmentFromTitles(candidates) {
  for (const raw of candidates) {
    const parens = oneLine(raw, 260).match(/\(([^)]*)\)/g) || [];
    for (const paren of parens) {
      const inner = paren.slice(1, -1);
      if (classifyParenthetical(inner) === "employment") return oneLine(inner, 80);
    }
    const parts = splitTitleParts(raw);
    for (const part of parts) {
      if (looksLikeEmployment(part) && part.length <= 60) return oneLine(part, 80);
    }
  }
  return "";
}

function parseHeadline(line) {
  const raw = oneLine(line, 260).replace(/[.。]\s*$/, "");
  if (!raw || raw.length > 220) return null;
  if (words(raw) > 24) return null;
  if (/[.!?]\s/.test(raw)) return null;
  if (/^(?:we|you|our|the|this|that|as|at|in|for|about|join|apply|please)\b/i.test(raw)) return null;
  if (!ROLE_WORDS.test(raw)) return null;

  let role = "";
  let company = "";
  let location = "";
  let employment = "";

  const hiring = raw.match(/^(.*?)\s+is hiring\s+(?:a|an|for)\s+(.+)$/i);
  if (hiring) {
    company = cleanCompany(hiring[1]);
    role = cleanRole(hiring[2]);
  } else {
    const at = raw.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i);
    if (at) {
      role = cleanRole(at[1]);
      company = cleanCompany(at[2]);
    } else {
      const parts = splitTitleParts(raw);
      if (parts.length >= 2) {
        const roleIndex = parts.findIndex((part) => ROLE_WORDS.test(part));
        if (roleIndex !== -1) {
          role = cleanRole(parts[roleIndex]);
          company = parts
            .filter((_, index) => index !== roleIndex)
            .map((part) => cleanCompany(part))
            .find(Boolean) || "";
        }
      } else {
        role = cleanRole(raw);
      }
    }
  }

  for (const paren of raw.match(/\(([^)]*)\)/g) || []) {
    const inner = paren.slice(1, -1);
    if (!location && classifyParenthetical(inner) === "location") location = oneLine(inner, 160);
    if (!employment && classifyParenthetical(inner) === "employment") employment = oneLine(inner, 80);
  }

  if (!role) return null;
  return { role, company, location, employment, raw };
}

// ------------------------------------------------------------ extra signals

function workModeFrom(text) {
  const source = oneLine(text, 1000);
  if (!source) return "";
  if (/\b(?:not|no|non)[- ]remote\b|\bremote (?:is )?not (?:available|offered|possible)\b|\bno (?:fully )?remote\b|\bnot hybrid\b|\bremote\s*\((?:not|unavailable)\b/i.test(source)) return "";
  if (/\bhybrid\b/i.test(source)) return "Hybrid";
  if (/\b(?:fully remote|remote[- ]first|remote role|remote position|remote working|work from home|telecommute|teleworking|remote)\b/i.test(source)) return "Remote";
  if (/\b(?:on[- ]?site|in[- ]office|office[- ]based|office based)\b/i.test(source)) return "On-site";
  return "";
}

function bodyWorkMode(lines) {
  for (const line of lines.slice(0, 120)) {
    const text = oneLine(line, 200);
    if (!text || text.length > 120) continue;
    const mode = workModeFrom(text);
    if (!mode) continue;
    if (/^(?:location|work location|work mode|working pattern|office|based in)\s*[:\-–—]/i.test(text)) return mode;
    if (/^(?:remote|hybrid|on[- ]?site)(?:\b|\s*[-–—,/|(])/i.test(text)) return mode;
    if (/\b(?:fully remote|remote[- ]first|remote role|remote position|this (?:role|job|position) is (?:fully )?remote|work from home)\b/i.test(text)) return mode;
  }
  return "";
}

function mapEmployment(value) {
  if (!value) return "";
  const values = Array.isArray(value) ? value : [value];
  const map = {
    FULL_TIME: "Full-time", FULLTIME: "Full-time", PART_TIME: "Part-time", PARTTIME: "Part-time",
    CONTRACTOR: "Contract", CONTRACT: "Contract", TEMPORARY: "Temporary", INTERN: "Internship",
    INTERNSHIP: "Internship", VOLUNTEER: "Volunteer", PER_DIEM: "Per diem", OTHER: "Other",
  };
  const out = [];
  for (const item of values) {
    if (item && typeof item === "object") {
      const name = orgName(item);
      if (name) out.push(name);
      continue;
    }
    const key = oneLine(item, 40).toUpperCase().replace(/[\s-]+/g, "_");
    if (!key) continue;
    uniquePush(out, map[key] || oneLine(item, 60));
  }
  return out.join(", ");
}

function bodyEmployment(lines) {
  for (const line of lines.slice(0, 120)) {
    const text = oneLine(line, 200);
    if (!text) continue;
    if (/(?:job type|employment type|contract type)\s*[:\-–—]/i.test(text)) {
      const match = text.match(/\b(full[- ]time|part[- ]time|permanent|fixed[- ]term|contract(?:or)?|temporary|intern(?:ship)?|freelance|casual)\b/i);
      if (match) return oneLine(match[1], 40);
    }
    if (text.length <= 60) {
      const match = text.match(/^(full[- ]time|part[- ]time|permanent|fixed[- ]term|contract(?:or)?|temporary|intern(?:ship)?|freelance|casual)$/i);
      if (match) return oneLine(match[1], 40);
    }
  }
  return "";
}

function seniorityFromTitle(title) {
  const levels = [
    ["Chief", /\bchief\b/i], ["VP", /\b(?:svp|evp|vp|vice president)\b/i],
    ["Head", /\bhead of\b/i], ["Director", /\bdirector\b/i], ["Principal", /\bprincipal\b/i],
    ["Staff", /\bstaff\b/i], ["Lead", /\blead\b/i], ["Senior", /\b(?:senior|snr)\b/i],
    ["Mid-level", /\bmid[- ]level\b/i], ["Junior", /\b(?:junior|jnr)\b/i],
    ["Graduate", /\bgraduate\b/i], ["Entry", /\bentry[- ]level\b/i], ["Intern", /\bintern(?:ship)?\b/i],
  ];
  const found = [];
  for (const [label, re] of levels) {
    const match = asText(title).match(re);
    if (match) found.push({ label, index: match.index });
  }
  found.sort((a, b) => a.index - b.index);
  return found.map((item) => item.label).join(" ");
}

function bodySalary(lines) {
  for (const line of lines.slice(0, 160)) {
    const text = oneLine(line, 300);
    if (!/(?:salary|compensation|remuneration|\bpay\b|\brate\b|package)/i.test(text)) continue;
    if (!/[$€£₹]\s?\d|\b\d[\d,.]*\s?(?:k|per (?:year|hour|month|day|week))\b/i.test(text)) continue;
    return text;
  }
  return "";
}

function bodyPosted(lines) {
  const value = firstLineValue(lines, [
    /^(?:posted|date posted|published|advertised|posting date)\s*[:\-–—]\s*(.+)$/i,
    /^(posted\s+\d+\s+(?:hour|day|week|month)s?\s+ago)$/i,
  ]);
  return value.replace(/^(?:posted|date posted|published|advertised|posting date)\s*[:\-–—]?\s*/i, "").trim();
}

function normaliseDate(value) {
  const text = oneLine(value, 80);
  const iso = text.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s].*)?$/);
  return iso ? iso[1] : text;
}

function bodyCloses(lines) {
  return firstLineValue(lines, [
    /^(?:closing date|closes|apply by|deadline|application deadline|valid through)\s*[:\-–—]\s*(.+)$/i,
  ]);
}

// --------------------------------------------------------------- technology

const TECH_TERMS = [
  ["AWS", /\bAWS\b|\bAmazon Web Services\b/i],
  ["Azure", /\bAzure\b/i],
  ["GCP", /\bGCP\b|\bGoogle Cloud\b/i],
  ["Kubernetes", /\bKubernetes\b|\bK8s\b/i],
  ["Docker", /\bDocker\b/i],
  ["Terraform", /\bTerraform\b/i],
  ["OpenTofu", /\bOpenTofu\b/i],
  ["Helm", /\bHelm\b/i],
  ["Argo CD", /\bArgo ?CD\b/i],
  ["GitOps", /\bGitOps\b/i],
  ["CI/CD", /\bCI\/CD\b|\bcontinuous (?:integration|delivery|deployment)\b/i],
  ["Jenkins", /\bJenkins\b/i],
  ["GitHub Actions", /\bGitHub Actions\b/i],
  ["GitLab CI", /\bGitLab CI\b|\bGitLab CI\/CD\b/i],
  ["CircleCI", /\bCircleCI\b/i],
  ["Ansible", /\bAnsible\b/i],
  ["Pulumi", /\bPulumi\b/i],
  ["Serverless", /\bServerless\b/i],
  ["AWS Lambda", /\bLambda\b/i],
  ["EKS", /\bEKS\b/i],
  ["AKS", /\bAKS\b/i],
  ["GKE", /\bGKE\b/i],
  ["OpenShift", /\bOpenShift\b/i],
  ["Linux", /\bLinux\b/i],
  ["Windows Server", /\bWindows Server\b/i],
  ["VMware", /\bVMware\b/i],
  ["Cloudflare", /\bCloudflare\b/i],
  ["SQL", /\bSQL\b/i],
  ["PostgreSQL", /\bPostgreSQL\b|\bPostgres\b/i],
  ["MySQL", /\bMySQL\b/i],
  ["SQL Server", /\bSQL Server\b/i],
  ["Oracle", /\bOracle\b/i],
  ["MongoDB", /\bMongoDB\b/i],
  ["Redis", /\bRedis\b/i],
  ["Kafka", /\bKafka\b/i],
  ["RabbitMQ", /\bRabbitMQ\b/i],
  ["Spark", /\bSpark\b/i],
  ["Hadoop", /\bHadoop\b/i],
  ["Airflow", /\bAirflow\b/i],
  ["dbt", /\bdbt\b/i],
  ["Snowflake", /\bSnowflake\b/i],
  ["Databricks", /\bDatabricks\b/i],
  ["BigQuery", /\bBigQuery\b/i],
  ["Redshift", /\bRedshift\b/i],
  ["Elasticsearch", /\bElasticsearch\b/i],
  ["OpenSearch", /\bOpenSearch\b/i],
  ["Tableau", /\bTableau\b/i],
  ["Power BI", /\bPower BI\b/i],
  ["Looker", /\bLooker\b/i],
  ["Python", /\bPython\b/i],
  ["Java", /\bJava\b(?!Script)/i],
  ["JavaScript", /\bJavaScript\b|\bJS\b/i],
  ["TypeScript", /\bTypeScript\b|\bTS\b/i],
  ["Node.js", /\bNode\.?js\b/i],
  ["React", /\bReact\b/i],
  ["Angular", /\bAngular\b/i],
  ["Vue", /\bVue(?:\.js)?\b/i],
  ["Go", /\bGolang\b|\bGo\b(?=\s*(?:[,/&)]|and\b|or\b|\.|$))/],
  ["Rust", /\bRust\b/i],
  ["C++", /\bC\+\+/],
  ["C#", /\bC#/],
  [".NET", /\.NET\b/i],
  ["PHP", /\bPHP\b/i],
  ["Ruby", /\bRuby\b/i],
  ["Rails", /\bRails\b/i],
  ["Swift", /\bSwift\b/i],
  ["Kotlin", /\bKotlin\b/i],
  ["Scala", /\bScala\b/i],
  ["Bash", /\bBash\b/i],
  ["PowerShell", /\bPowerShell\b/i],
  ["TensorFlow", /\bTensorFlow\b/i],
  ["PyTorch", /\bPyTorch\b/i],
  ["scikit-learn", /\bscikit[- ]learn\b/i],
  ["LLM", /\bLLMs?\b|\blarge language models?\b/i],
  ["RAG", /\bRAG\b/i],
  ["LangChain", /\bLangChain\b/i],
  ["Hugging Face", /\bHugging Face\b/i],
  ["MLOps", /\bMLOps\b/i],
  ["Git", /\bGit\b(?!Hub|Lab)/i],
  ["GitHub", /\bGitHub\b/i],
  ["GitLab", /\bGitLab\b/i],
  ["Bitbucket", /\bBitbucket\b/i],
  ["Jira", /\bJira\b/i],
  ["Confluence", /\bConfluence\b/i],
  ["Agile", /\bAgile\b/i],
  ["Scrum", /\bScrum\b/i],
  ["Kanban", /\bKanban\b/i],
  ["SAFe", /\bSAFe\b/i],
  ["REST", /\bREST\b|\bRESTful\b/],
  ["GraphQL", /\bGraphQL\b/i],
  ["gRPC", /\bgRPC\b/i],
  ["OAuth", /\bOAuth\b/i],
  ["SAML", /\bSAML\b/i],
  ["SSO", /\bSSO\b/i],
  ["Salesforce", /\bSalesforce\b/i],
  ["SAP", /\bSAP\b/i],
  ["Workday", /\bWorkday\b/i],
  ["ServiceNow", /\bServiceNow\b/i],
  ["Figma", /\bFigma\b/i],
  ["Excel", /\bExcel\b/i],
  ["Prometheus", /\bPrometheus\b/i],
  ["Grafana", /\bGrafana\b/i],
  ["Datadog", /\bDatadog\b/i],
  ["New Relic", /\bNew Relic\b/i],
  ["Splunk", /\bSplunk\b/i],
  ["OpenTelemetry", /\bOpenTelemetry\b/i],
  ["Istio", /\bIstio\b/i],
  ["Vault", /\bVault\b/],
  ["Consul", /\bConsul\b/i],
  ["Snyk", /\bSnyk\b/i],
  ["SonarQube", /\bSonarQube\b/i],
  ["FinOps", /\bFinOps\b/i],
];

const AMBIGUOUS_TECH = new Set(["Go", "RAG", "Excel", "Spark", "React", "Rust", "Rails", "Swift", "Vault", "Consul", "SAFe"]);
const TECH_CUE =
  /\b(?:experience|proficient|proficiency|knowledge|familiar|using|stack|language|framework|libraries|library|tools?|developer|engineer|engineering|backend|frontend|full[- ]stack|data|cloud|platform|apis?|build|built|develop|development|required?|requirements?|must[- ]have)\b/i;

function techFrom(text) {
  const source = asText(text);
  const out = [];
  for (const line of source.split("\n")) {
    const lineHits = TECH_TERMS.filter(([, re]) => re.test(line));
    const strongHits = lineHits.filter(([label]) => !AMBIGUOUS_TECH.has(label));
    for (const [label] of lineHits) {
      // "Ready to Go.", "Excel at stakeholder comms" and "report RAG status"
      // are prose. Keep an ambiguous term only when the line has a non-ambiguous
      // technology or an explicit technology cue.
      if (AMBIGUOUS_TECH.has(label) && strongHits.length === 0 && !TECH_CUE.test(line)) continue;
      uniquePush(out, label);
    }
  }
  return out;
}

// --------------------------------------------------------------- extraction

function mainHtml(html) {
  const source = String(html || "");
  const candidates = [];
  const main = source.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (main) candidates.push(main[1]);
  const articleRe = /<article\b[^>]*>([\s\S]*?)<\/article>/gi;
  let article;
  while ((article = articleRe.exec(source)) !== null) candidates.push(article[1]);

  let best = "";
  let bestScore = -1;
  for (const candidate of candidates) {
    const text = htmlToLines(candidate).join("\n");
    if (text.length < 300) continue;
    const score = text.length + (/(?:responsibilit|requirement|qualification|experience)/i.test(text) ? 5000 : 0);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best || source;
}

function jobLocationText(job) {
  if (!job) return "";
  const parts = [];
  if (job.jobLocation) {
    const location = placeText(job.jobLocation);
    if (location) parts.push(location);
  }
  if (job.applicantLocationRequirements) {
    const requirement = placeText(job.applicantLocationRequirements);
    if (requirement) parts.push(`Remote (${requirement})`);
  }
  if (String(job.jobLocationType || "").toUpperCase().includes("TELECOMMUTE") && !parts.some((part) => /remote/i.test(part))) {
    parts.unshift("Remote");
  }
  return [...new Set(parts.filter(Boolean))].join(" | ");
}

function bodyLocation(lines) {
  for (const line of lines.slice(0, 140)) {
    const text = oneLine(line, 200);
    if (!text || text.length > 120) continue;
    const field = text.match(/^(?:location|work location|based in|office|job location)\s*[:\-–—]\s*(.+)$/i);
    if (field) return oneLine(field[1], 160);
    if (/^(?:remote|hybrid|on[- ]?site)(?:\b|\s*[-–—,/|(])/i.test(text) && text.length <= 80) return text;
  }
  // A city stated in prose ("...hiring a platform engineer in London") is still
  // a location. Only accept a recognised city or country, never a bare word.
  for (const line of lines.slice(0, 80)) {
    const text = oneLine(line, 300);
    const prose = text.match(/\b(?:in|based in|located in|from)\s+([A-Z][A-Za-z .'’\-]+?)(?:[.,;]|$)/);
    if (!prose) continue;
    const candidate = oneLine(prose[1], 160);
    if (looksLikeLocation(candidate)) return candidate;
  }
  return "";
}

function jdSignal(lines) {
  const text = lines.join("\n").trim();
  if (text.length < 120) return { ok: false, length: text.length, signalCount: 0 };
  const lower = text.toLowerCase();
  const signals = [
    "responsibilit", "requirement", "qualification", "experience", "you will", "you'll",
    "skills", "role", "job", "candidate", "apply", "team", "position", "salary", "benefits",
  ];
  let count = signals.filter((signal) => lower.includes(signal)).length;
  // Non-English job pages use none of those words. Accept a substantial page
  // with non-ASCII prose instead of telling the user to fetch it again.
  if (count < 2 && /[^\x00-\x7F]/.test(text) && text.length >= 120) count = 2;
  return { ok: count >= 2, length: text.length, signalCount: count };
}

function focusedTechText(lines) {
  // Other search-result cards and the user's own saved-search keywords are
  // page context, not technologies named for the focused job.
  const stop = /^(?:other jobs(?: listed)?|search context|saved search|your search|missing information|extraction notes)\b/i;
  const out = [];
  for (const line of lines) {
    if (stop.test(line)) break;
    out.push(line);
  }
  return out.join("\n");
}

function pageContextLines(lines) {
  const out = [];
  let capped = false;
  for (const raw of lines) {
    const cleaned = cleanLine(raw);
    if (!cleaned || isChrome(cleaned)) continue;
    if (out.length >= MAX_PAGE_LINES) {
      capped = true;
      break;
    }
    uniquePush(out, cleaned);
  }
  return { lines: out, capped };
}

function countJobCards(lines) {
  let count = 0;
  for (const line of lines) {
    const text = oneLine(line, 500);
    if (!text) continue;
    if (JOB_CARD_SIGNAL.test(text)) count += 1;
    else if (/\|/.test(text) && ROLE_WORDS.test(text) && /\b(?:remote|hybrid|on[- ]?site|united kingdom|area|london|city)\b/i.test(text)) count += 1;
  }
  return count;
}

function introSummary(parsed, role, company) {
  const items = parsed.intro.filter((line) => {
    if (!line || isChrome(line)) return false;
    const key = normalize(line);
    if (key && (key === normalize(role) || key === normalize(company))) return false;
    if (/^(?:apply|share|save|report|back to|view all)/i.test(line)) return false;
    return true;
  });
  return items.slice(0, 8).join(" ");
}

function buildExtract(input) {
  const html = input.html || "";
  const ld = html ? jsonLdJobPosting(html) : { job: null, ambiguous: false, count: 0 };
  const job = ld.job;
  const bodyLines = input.lines && input.lines.length
    ? input.lines
    : (html ? htmlToLines(mainHtml(html)) : []);
  let descriptionLines = jobPostingText(job).split("\n").filter(Boolean);
  if (descriptionLines.length === 0) descriptionLines = [];

  const hasDescription = descriptionLines.length > 0;
  const primary = extractFields(hasDescription ? descriptionLines : bodyLines);
  const secondary = hasDescription ? extractFields(bodyLines) : { fields: {}, lines: [] };
  const fields = {};
  for (const def of FIELD_DEFS) {
    fields[def.key] = primary.fields[def.key] || secondary.fields[def.key] || "";
  }

  const parsed = parseSections(primary.lines);
  if (hasDescription) mergeParsed(parsed, parseSections(secondary.lines));
  reclassify(parsed);
  const allLines = [...primary.lines, ...secondary.lines];

  const rawTitles = titleCandidatesFrom(html, job);
  let headline = null;
  for (const line of allLines.slice(0, 20)) {
    const candidate = parseHeadline(line);
    if (candidate) {
      headline = candidate;
      break;
    }
  }
  if (headline) {
    const rawKey = normalize(headline.raw).replace(/[.,;:!?]+$/, "");
    parsed.intro = parsed.intro.filter((line) => normalize(line).replace(/[.,;:!?]+$/, "") !== rawKey);
  }

  let role = cleanRole(job && job.title ? job.title : "");
  if (!role) role = cleanRole(fields.role);
  if (!role) role = bestRoleFromTitles(rawTitles);
  if (!role) role = roleFromProse(allLines);
  if (!role && headline) role = cleanRole(headline.role);
  role = role || "Not stated";

  let company = cleanCompany(job ? orgName(job.hiringOrganization) : "");
  if (!company) company = cleanCompany(fields.company);
  if (!company) company = companyFromTitles(rawTitles, role);
  if (!company) company = cleanCompany(metaContent(html, "og:site_name"));
  if (!company && headline) company = cleanCompany(headline.company);
  company = company || "Not stated";

  let location = job ? jobLocationText(job) : "";
  if (!location) location = oneLine(fields.location, 200);
  if (!location) location = locationFromTitles(rawTitles);
  if (!location && headline) location = oneLine(headline.location, 160);
  if (!location) location = bodyLocation(allLines);
  location = location || "Not stated";

  let workMode = job && String(job.jobLocationType || "").toUpperCase().includes("TELECOMMUTE") ? "Remote" : "";
  if (!workMode) workMode = workModeFrom([location, role].join(" "));
  if (!workMode) workMode = workModeFrom(fields.workMode);
  if (!workMode) workMode = workModeFrom(fields.location);
  if (!workMode && headline) workMode = workModeFrom([headline.location, headline.raw].join(" "));
  if (!workMode) workMode = bodyWorkMode(allLines);
  workMode = workMode || "Not stated";

  let employmentType = job ? mapEmployment(job.employmentType) : "";
  if (!employmentType) employmentType = oneLine(fields.employmentType, 120);
  if (!employmentType) employmentType = employmentFromTitles(rawTitles);
  if (!employmentType && headline) employmentType = oneLine(headline.employment, 80);
  if (!employmentType) employmentType = bodyEmployment(allLines);
  employmentType = employmentType || "Not stated";

  let seniority = oneLine(fields.seniority, 80);
  if (!seniority) seniority = seniorityFromTitle(role);
  seniority = seniority || "Not stated";

  let salary = job ? formatSalary(job.baseSalary) : "";
  if (!salary) salary = oneLine(fields.salary, 240);
  if (!salary) salary = bodySalary(allLines);
  salary = salary || "Not stated";

  let posted = job && job.datePosted ? normaliseDate(job.datePosted) : "";
  if (!posted) posted = normaliseDate(fields.posted);
  if (!posted) posted = normaliseDate(bodyPosted(allLines));
  posted = posted || "Not stated";

  let closes = job && job.validThrough ? normaliseDate(job.validThrough) : "";
  if (!closes) closes = normaliseDate(fields.closes);
  if (!closes) closes = normaliseDate(bodyCloses(allLines));
  closes = closes || "Not stated";

  const summary = (parsed.sections.summary || []).join(" ") || introSummary(parsed, role, company);
  const core = (parsed.sections.responsibilities || []).length + (parsed.sections.requirements || []).length;
  const fullFallback = core === 0;

  // Every visible page line is retained. Structured sections above it are a
  // reading aid; the raw page context is what the next prompt should trust.
  const pageContext = pageContextLines(allLines);
  const pageLines = pageContext.lines;
  const fullText = fullFallback ? pageLines : [];
  const jobCardCount = countJobCards(pageLines);
  const pageType = jobCardCount >= 2
    ? `Multiple job listings / search results (${jobCardCount} card signals)`
    : "Single job page";

  const techSource = fullFallback
    ? focusedTechText(pageLines)
    : Object.values(parsed.sections).flat().join("\n");
  const tools = techFrom(techSource);

  const fieldsForJd = [
    ["ROLE", role],
    ["COMPANY", company],
    ["LOCATION", location],
    ["WORK MODE", workMode],
    ["EMPLOYMENT TYPE", employmentType],
    ["SENIORITY", seniority],
    ["SALARY", salary],
    ["POSTED", posted],
    ["CLOSES", closes],
    ["SOURCE", input.url || "Pasted page text"],
    ["PAGE TYPE", pageType],
  ];

  const sectionLines = [];
  const section = (label, items, prose = false) => {
    if (!items || items.length === 0) return;
    sectionLines.push(label);
    if (prose) {
      sectionLines.push(items.join(" "));
    } else {
      for (const item of items) sectionLines.push(`- ${item}`);
    }
    sectionLines.push("");
  };

  if (!fullFallback) {
    if (summary) section("ROLE SUMMARY", [summary], true);
    if (parsed.sections.responsibilities) section("KEY RESPONSIBILITIES", parsed.sections.responsibilities);
    if (parsed.sections.requirements) section("MUST-HAVE REQUIREMENTS", parsed.sections.requirements);
    if (parsed.sections.preferred) section("NICE-TO-HAVE REQUIREMENTS", parsed.sections.preferred);
    if (parsed.sections.skills) section("SKILLS AND TECHNOLOGIES (as stated)", parsed.sections.skills);
    if (parsed.sections.benefits) section("BENEFITS AND PACKAGE", parsed.sections.benefits);
    if (parsed.sections.process) section("HIRING PROCESS", parsed.sections.process);
    if (parsed.sections.about) section("ABOUT THE COMPANY", parsed.sections.about, true);
    if (parsed.sections.team) section("ABOUT THE TEAM", parsed.sections.team, true);
    if (parsed.sections.legal) section("LEGAL / EEO", parsed.sections.legal);
  }
  if (tools.length) section("TOOLS MENTIONED", tools);
  if (pageLines.length) section(PAGE_CONTENT_LABEL, pageLines);

  const notes = [];
  if (input.fetchNote) notes.push(input.fetchNote);
  if (job) notes.push("Structured fields were read from the page's JobPosting JSON-LD.");
  if (ld.count > 1) {
    notes.push(ld.ambiguous
      ? `The page publishes ${ld.count} JobPosting blocks and none matches the visible title confidently. Structured fields were ignored; the visible page text is used.`
      : `The page publishes ${ld.count} JobPosting blocks; the one matching the visible title was used.`);
  }
  if (fullFallback) {
    notes.push("No standard responsibilities/requirements headings were detected. PAGE CONTENT is the complete visible page text, so nothing was dropped; assess-job-fit can still map requirements from it.");
  } else if (pageLines.length) {
    notes.push("PAGE CONTENT is the complete visible page text, including any other job cards, search-result rows, applicant data or company notes. Structured sections above it are a reading aid; nothing was dropped.");
  }
  if (jobCardCount >= 2) {
    notes.push(`The page contains multiple job listings (${jobCardCount} card signals). The header fields describe the focused job; PAGE CONTENT retains every card and listing on the page.`);
  }
  if (pageContext.capped) {
    notes.push(`PAGE CONTENT was capped at ${MAX_PAGE_LINES.toLocaleString("en")} lines to keep the output readable. The live page may contain more; check it before applying.`);
  }
  if (input.truncated) notes.push("The page text was truncated to keep the extraction bounded; check the live page for anything missed.");
  notes.push("Section grouping is a reading aid; every line is text found on the page. Nothing was invented.");
  notes.push("Verify ROLE, COMPANY and LOCATION against the live page before sending an application.");

  const jd = [];
  jd.push("--- JD START ---");
  for (const [label, value] of fieldsForJd) jd.push(`${label}: ${value}`);
  jd.push("");
  jd.push(...sectionLines);
  jd.push("--- JD END ---");

  const title = `JOB DESCRIPTION EXTRACT — ${role}${company !== "Not stated" ? ` at ${company}` : ""}`;
  const output = [
    title,
    `Source: ${input.url || "Pasted page text"}`,
    input.fetchNote ? `Retrieval: ${input.fetchNote}` : null,
    "",
    ...jd,
    "",
    "EXTRACTION NOTES (not part of the JD)",
    ...notes.map((note) => `- ${note}`),
    "",
    "NEXT STEP: copy only the text between --- JD START --- and --- JD END --- into the `jobDescription` input for assess-job-fit, then pass the assessment and this JD to write-cover-letter. To verify an edited or LLM-structured JD, call this skill again with `draft` and the same `url` or `pageText`.",
  ].filter((line) => line !== null && line !== undefined).join("\n");

  const signal = jdSignal(fullFallback ? fullText : [...sectionLines, summary, ...fieldsForJd.map(([, value]) => value)]);
  return {
    output,
    role,
    company,
    location,
    workMode,
    employmentType,
    seniority,
    salary,
    posted,
    closes,
    summary,
    fullFallback,
    signal,
    pageType,
    jobCardCount,
    notes,
    sectionLines,
    fieldsForJd,
    fullText,
  };
}

// ------------------------------------------------------------------- review

const REVIEW_SECTIONS = {
  "role summary": "summary",
  "key responsibilities": "responsibilities",
  "must-have requirements": "requirements",
  "must have requirements": "requirements",
  "nice-to-have requirements": "preferred",
  "nice to have requirements": "preferred",
  "skills and technologies (as stated)": "skills",
  "skills and technologies": "skills",
  "tools mentioned": "tools",
  "benefits and package": "benefits",
  "hiring process": "process",
  "about the company": "about",
  "about the team": "team",
  "legal / eeo": "legal",
  "legal": "legal",
  "full job description (verbatim; no standard headings detected)": "full",
  "full job description": "full",
  "page content (verbatim)": "page",
  "page content": "page",
};

function reviewSectionKey(text) {
  const key = oneLine(text, 120).toLowerCase().replace(/\s+/g, " ").trim();
  return REVIEW_SECTIONS[key] || "";
}

function parseDraft(draft) {
  const fields = {};
  const sections = {};
  const content = [];
  let current = "other";

  for (const raw of asText(draft).split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (/^---\s*JD START\s*---$/i.test(line) || /^---\s*JD END\s*---$/i.test(line)) continue;
    if (/^(?:JOB DESCRIPTION EXTRACT|Retrieval:|EXTRACTION NOTES|NEXT STEP)/i.test(line)) continue;

    const field = line.match(/^(ROLE|COMPANY|LOCATION|WORK MODE|EMPLOYMENT TYPE|SENIORITY|SALARY|POSTED|CLOSES|SOURCE|PAGE TYPE)\s*:\s*(.*)$/i);
    if (field) {
      fields[field[1].toUpperCase()] = oneLine(field[2], 400);
      continue;
    }

    if (/^[-*•]\s+/.test(line)) {
      const item = cleanLine(line);
      if (!item) continue;
      if (!sections[current]) sections[current] = [];
      sections[current].push(item);
      if (current !== "tools") content.push(item);
      continue;
    }

    const knownHeading = reviewSectionKey(line.replace(/^[#>*\s]+/, "").trim());
    if (knownHeading) {
      current = knownHeading;
      if (!sections[current]) sections[current] = [];
      continue;
    }

    const heading = line.match(/^([A-Z][A-Z0-9 &/(),.'’\-]{2,90})$/);
    if (heading) {
      const key = reviewSectionKey(heading[1]);
      if (key) {
        current = key;
        if (!sections[current]) sections[current] = [];
        continue;
      }
      // An unknown all-caps subheading inside a section (TECHNICAL SKILLS,
      // MUST BE BASED IN THE UK) must not reset the section bucket.
      const item = cleanLine(line);
      if (item) {
        if (!sections[current]) sections[current] = [];
        sections[current].push(item);
        if (current !== "tools") content.push(item);
      }
      continue;
    }

    const item = line.replace(/^[#>*\s]+/, "").trim();
    if (!item) continue;
    if (!sections[current]) sections[current] = [];
    sections[current].push(item);
    if (current !== "tools") content.push(item);
  }
  return { fields, sections, content };
}

function hostOf(value) {
  const text = oneLine(value, 500);
  if (!text) return "";
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

const SYMBOL_CODES = { "£": "GBP", "$": "USD", "€": "EUR", "₹": "INR", "¥": "JPY" };

function yearTokens(text) {
  const out = new Set();
  const re = /\b(?:19|20)\d{2}\b/g;
  let match;
  while ((match = re.exec(asText(text))) !== null) out.add(match[0]);
  return out;
}

function buildReview(draft, sourceText, sourceUrl, fetchNote, extracted) {
  const parsed = parseDraft(draft);
  const checks = [];
  const fixes = [];
  const add = (status, label, detail, fix) => {
    checks.push({ status, label, detail });
    if (fix) fixes.push(fix);
  };
  const get = (key) => oneLine(parsed.fields[String(key).toUpperCase()] || "", 400);
  const notStated = (value) => !value || /^not stated$/i.test(value);
  const sourceNorm = normalize(sourceText);

  const role = get("ROLE");
  const roleCoverageOfExtracted = extracted.role !== "Not stated" ? coverage(extracted.role, role) : 1;
  const roleTruncated = extracted.role !== "Not stated" && sourceNorm.includes(normalize(role)) && roleCoverageOfExtracted < 0.9;
  if (notStated(role)) {
    add("FAIL", "Role", "ROLE is missing or Not stated", "Add the exact role title from the page.");
  } else if (roleTruncated) {
    add(
      "FAIL",
      "Role",
      `"${role}" is shorter than the source title "${extracted.role}"`,
      `Use the exact title from the page${extracted.role !== "Not stated" ? `: "${extracted.role}"` : ""}. Do not shorten or downgrade it.`
    );
  } else if (sourceNorm.includes(normalize(role)) || coverage(role, sourceText) >= 0.95) {
    add("PASS", "Role", `"${role}" found in source`);
  } else {
    const match = coverage(role, sourceText);
    add(
      match >= 0.7 ? "WARN" : "FAIL",
      "Role",
      `"${role}" differs from the source wording (${Math.round(match * 100)}% token match)`,
      `Use the exact title from the page${extracted.role !== "Not stated" ? `: "${extracted.role}"` : ""}. Do not invent, shorten or upgrade it.`
    );
  }

  const company = get("COMPANY");
  if (notStated(company)) {
    add(
      extracted.company !== "Not stated" ? "FAIL" : "WARN",
      "Company",
      extracted.company !== "Not stated" ? `COMPANY is Not stated but the source names "${extracted.company}"` : "company not stated in the page or the draft",
      "Use the exact employer name from the page. If the page genuinely does not name it, keep `Not stated` and verify manually before applying."
    );
  } else if (sourceNorm.includes(normalize(company)) || coverage(company, sourceText) >= 0.95) {
    add("PASS", "Company", `"${company}" found in source`);
  } else {
    add("FAIL", "Company", `"${company}" not found in source`, `Use the exact employer name from the page${extracted.company !== "Not stated" ? `: "${extracted.company}"` : ""}.`);
  }

  const location = get("LOCATION");
  if (notStated(location)) {
    add(
      extracted.location !== "Not stated" ? "FAIL" : "PASS",
      "Location",
      extracted.location !== "Not stated" ? `LOCATION is Not stated but the source says "${extracted.location}"` : "not stated in the page",
      extracted.location !== "Not stated" ? `Use the exact location wording from the page: "${extracted.location}".` : null
    );
  } else if (sourceNorm.includes(normalize(location)) || coverage(location, sourceText) >= 0.9 || workModeFrom(location)) {
    add("PASS", "Location", `"${location}" found in source`);
  } else {
    add("FAIL", "Location", `"${location}" not found in source`, `Use the exact location or work-mode wording from the page${extracted.location !== "Not stated" ? `: "${extracted.location}"` : ""}.`);
  }

  const sourceField = get("SOURCE");
  if (!sourceField) {
    add("FAIL", "Source", "SOURCE is missing", "Add the page URL, or `Pasted page text` when no URL was supplied.");
  } else if (sourceUrl) {
    const draftHost = hostOf(sourceField);
    const sourceHost = hostOf(sourceUrl);
    if ((draftHost && sourceHost && draftHost === sourceHost) || sourceNorm.includes(normalize(sourceField))) {
      add("PASS", "Source", `"${sourceField}"`);
    } else {
      add("WARN", "Source", `"${sourceField}" does not match the supplied source "${sourceUrl}"`, "Use the page URL that was actually scraped, so the JD stays traceable.");
    }
  } else if (/pasted/i.test(sourceField)) {
    add("PASS", "Source", `"${sourceField}"`);
  } else {
    add("WARN", "Source", `"${sourceField}" was not supplied as a URL`, "Use `Pasted page text` when no URL was supplied.");
  }

  const hasResponsibilities = (parsed.sections.responsibilities || []).length > 0;
  const hasRequirements = (parsed.sections.requirements || []).length > 0;
  const hasFull = (parsed.sections.full || []).length > 0;
  const hasPage = (parsed.sections.page || []).length > 0;
  const coreOk = hasPage || hasFull || (hasResponsibilities && hasRequirements);
  add(
    coreOk ? "PASS" : "FAIL",
    "Core sections",
    coreOk
      ? hasPage
        ? `complete page content retained (${parsed.sections.page.length} verbatim line(s))`
        : hasFull
          ? "full JD present"
          : `${parsed.sections.responsibilities.length} responsibility line(s), ${parsed.sections.requirements.length} must-have line(s)`
      : "missing PAGE CONTENT and structured responsibilities/requirements",
    coreOk ? null : "Retain the complete visible page in PAGE CONTENT, or include the responsibilities and must-have requirements from the page. Do not invent sections."
  );

  const pageSection = parsed.sections.page || [];
  const fullSection = parsed.sections.full || [];
  const rawSection = pageSection.length ? pageSection : fullSection;
  const rawLabel = pageSection.length ? "PAGE CONTENT" : "FULL JOB DESCRIPTION";
  add(
    rawSection.length ? "PASS" : "FAIL",
    "Page content",
    rawSection.length
      ? `${rawSection.length} verbatim page line(s) retained in ${rawLabel}`
      : "no PAGE CONTENT or FULL JOB DESCRIPTION section",
    rawSection.length
      ? null
      : "Retain every visible page line verbatim in a PAGE CONTENT section. Do not summarise, filter or drop listings."
  );

  const expectedCards = Number(extracted.jobCardCount) || 0;
  if (expectedCards >= 2) {
    const draftCards = countJobCards(rawSection);
    add(
      draftCards >= expectedCards ? "PASS" : "FAIL",
      "Listing coverage",
      `${draftCards} of ${expectedCards} job-card signal(s) retained`,
      draftCards >= expectedCards
        ? null
        : "Retain every job card or search-result row from the page. Do not keep only the focused job."
    );
  }

  const extraFieldValues = ["WORK MODE", "EMPLOYMENT TYPE", "SENIORITY", "SALARY", "POSTED", "CLOSES"]
    .map((key) => get(key))
    .filter((value) => !notStated(value));
  const verificationLines = [...new Set([...parsed.content, ...extraFieldValues].map((line) => oneLine(line, 2000)).filter((line) => line.length >= 3))];
  const unsupported = [];
  const reworded = [];
  for (const line of verificationLines) {
    const key = normalize(line);
    if (!key) continue;
    const exactKey = key.replace(/[.,;:!?]+$/, "");
    if (sourceNorm.includes(key) || (exactKey && sourceNorm.includes(exactKey))) continue;
    const match = coverage(line, sourceText);
    if (match >= 0.9) reworded.push(line);
    else unsupported.push(line);
  }
  const fidelityDetail = [];
  if (unsupported.length) {
    fidelityDetail.push(`${unsupported.length} line(s) not found: ${unsupported.slice(0, 5).map((line) => `"${line.slice(0, 100)}"`).join(" | ")}`);
  }
  if (reworded.length) {
    fidelityDetail.push(`${reworded.length} line(s) reworded: ${reworded.slice(0, 5).map((line) => `"${line.slice(0, 100)}"`).join(" | ")}`);
  }
  add(
    unsupported.length ? "FAIL" : reworded.length ? "FAIL" : "PASS",
    "Content fidelity",
    fidelityDetail.length ? fidelityDetail.join("; ") : `every structured line appears in the source (${verificationLines.length} checked)`,
    fidelityDetail.length ? "Restore the exact page wording for every line. Do not paraphrase, merge, split or tighten requirements." : null
  );

  const numericFieldValues = ["WORK MODE", "EMPLOYMENT TYPE", "SENIORITY", "SALARY"]
    .map((key) => get(key))
    .filter((value) => !notStated(value));
  const numericLines = [...parsed.content, ...numericFieldValues];
  const badNumbers = unsupportedNumbers(numericLines.join("\n"), sourceText);
  const allowedYears = yearTokens(sourceText);
  const badYears = [...yearTokens(numericLines.join("\n"))].filter((year) => !allowedYears.has(year));
  if (badNumbers.length || badYears.length) {
    const snippets = [
      ...badNumbers.slice(0, 5).map((hit) => hit.snippet),
      ...badYears.slice(0, 3),
    ];
    add(
      "FAIL",
      "Numbers and dates",
      `${snippets.length} value(s) not found in source: ${snippets.join(" | ")}`,
      "Replace each value with the exact figure or date from the page, or remove it. Never round, rescale or convert a currency."
    );
  } else {
    add("PASS", "Numbers and dates", "every number and year appears in the source");
  }

  const badDates = [];
  const shiftedDates = [];
  for (const key of ["POSTED", "CLOSES"]) {
    const value = get(key);
    if (notStated(value)) continue;
    if (sourceNorm.includes(normalize(value))) continue;
    const missingYears = [...yearTokens(value)].filter((year) => !allowedYears.has(year));
    if (missingYears.length) badDates.push(`${key} "${value}"`);
    else shiftedDates.push(`${key} "${value}"`);
  }
  if (badDates.length) {
    add("FAIL", "Dates", `not found in source: ${badDates.join(", ")}`, "Use the exact posted/closing date from the page. Do not invent a deadline.");
  } else if (shiftedDates.length) {
    add("FAIL", "Dates", `format differs from source: ${shiftedDates.join(", ")}`, "Keep the date wording or ISO value exactly as the page states it.");
  } else {
    add("PASS", "Dates", "posted and closing dates trace to the source");
  }

  const draftCurrencies = currencyTokens(verificationLines.join("\n"));
  const sourceCurrencies = currencyTokens(sourceText);
  const extraCurrencies = [...draftCurrencies.keys()].filter((code) => !sourceCurrencies.has(code));
  const missingCurrencies = [...sourceCurrencies.keys()].filter((code) => !draftCurrencies.has(code));
  if (extraCurrencies.length || missingCurrencies.length) {
    const details = [];
    if (extraCurrencies.length) details.push(`draft uses ${extraCurrencies.join(" ")} but the source does not`);
    if (missingCurrencies.length) details.push(`source currency ${missingCurrencies.join(" ")} is missing from the draft`);
    add(
      "FAIL",
      "Currency",
      details.join("; "),
      "Use the exact currency symbol or code from the page. Never convert or add a currency."
    );
  } else {
    add("PASS", "Currency", "currency unchanged");
  }

  const consistency = [
    ["SALARY", extracted.salary],
    ["POSTED", extracted.posted],
    ["CLOSES", extracted.closes],
    ["WORK MODE", extracted.workMode],
    ["EMPLOYMENT TYPE", extracted.employmentType],
    ["SENIORITY", extracted.seniority],
  ];
  const missed = consistency.filter(([key, sourceValue]) => notStated(get(key)) && sourceValue && sourceValue !== "Not stated");
  if (missed.length) {
    add(
      "FAIL",
      "Missing fields accuracy",
      `marked Not stated but found in source: ${missed.map(([key, value]) => `${key} ("${value}")`).join(", ")}`,
      "Fill these from the page, or re-check why the extraction marked them absent."
    );
  } else {
    add("PASS", "Missing fields accuracy", "no known source value is marked Not stated");
  }

  const toolsList = parsed.sections.tools || [];
  const inventedTools = toolsList.filter((label) => {
    const known = TECH_TERMS.find(([name]) => normalize(name) === normalize(label));
    if (known) return !known[1].test(sourceText);
    return !sourceNorm.includes(normalize(label));
  });
  if (inventedTools.length) {
    add(
      "FAIL",
      "Tools accuracy",
      `tool(s) not found in source: ${inventedTools.map((label) => `"${label}"`).join(", ")}`,
      "Remove any tool the page does not mention. TOOLS MENTIONED is an index of page text, not a place to add stack guesses."
    );
  } else {
    add("PASS", "Tools accuracy", toolsList.length ? `all ${toolsList.length} tool label(s) trace to the source` : "no tool labels to verify");
  }

  const failed = checks.filter((check) => check.status === "FAIL").length;
  const verdict = failed === 0 ? "APPROVED" : `CHANGES NEEDED (${failed})`;
  const stats = `${verificationLines.length} line(s) checked | ${checks.length} checks | ${sourceText.length.toLocaleString("en")} source character(s)`;

  const lines = [
    `JOB DESCRIPTION REVIEW — ${verdict}`,
    "",
    `Stats: ${stats}`,
    fetchNote ? `Source: ${fetchNote}` : null,
    "",
    "CHECKS",
    ...checks.map((check) => `[${check.status}] ${check.label}: ${check.detail}`),
  ].filter((line) => line !== null);

  if (fixes.length) {
    lines.push("", "FIX LIST (apply exactly; keep everything that passes)", ...fixes.map((fix, index) => `${index + 1}. ${fix}`));
  }

  lines.push(
    "",
    "AFTER the fixes, call this skill again with the corrected `draft` and the same `url` or `pageText`. When it returns APPROVED, pass the JD block to `write-cover-letter`.",
    "",
    "DRAFT UNDER REVIEW",
    "--- DRAFT START ---",
    safeInput(draft),
    "--- DRAFT END ---"
  );
  return lines.join("\n");
}

function buildReviewSource(html, lines, job, extracted) {
  const parts = [];
  if (html) {
    parts.push(htmlToLines(mainHtml(html)).join("\n"));
    parts.push(titleCandidatesFrom(html, job).join("\n"));
    parts.push(jobPostingText(job));
  }
  if (lines && lines.length) parts.push(lines.join("\n"));
  for (const value of [
    extracted.role, extracted.company, extracted.location, extracted.workMode,
    extracted.employmentType, extracted.seniority, extracted.salary, extracted.posted, extracted.closes,
  ]) {
    if (value && value !== "Not stated") parts.push(value);
  }
  return parts.filter(Boolean).join("\n");
}

// ------------------------------------------------------------------ messages

function inputNeeded(detail) {
  if (detail) {
    return `JOB DESCRIPTION SKILL - INPUT NEEDED: ${detail} Nothing was generated.`;
  }
  return "JOB DESCRIPTION SKILL - INPUT NEEDED: supply a job page `url`, or paste the full visible page text/HTML in `pageText`. A placeholder such as `<paste page text here>` is not accepted. Nothing was generated.";
}

function fetchNeeded(url, reason) {
  return [
    `JOB DESCRIPTION SKILL - FETCH NEEDED: ${reason}. Nothing was generated.`,
    "",
    `Open ${url || "the job page"} in a browser (or the agent's browsing tool), copy the full visible page text or HTML, then call this skill again with \`pageText\`${url ? " and keep `url` for provenance" : ""}.`,
    "Do not paste a login wall, a cookie banner or a JavaScript-only shell. If the page is behind a login, open the job in a signed-in browser and copy the visible JD.",
  ].join("\n");
}

function sourceNeeded(url, reason) {
  return [
    `JOB DESCRIPTION SKILL - SOURCE NEEDED: ${reason}. The draft was not reviewed.`,
    "",
    `Call this skill again with the page \`url\`${url ? ` (${url})` : ""} or paste the full visible page text/HTML in \`pageText\`.`,
  ].join("\n");
}

function trimLines(lines, max) {
  const out = [];
  let size = 0;
  for (const line of lines) {
    const length = line.length + 1;
    if (size + length > max) break;
    out.push(line);
    size += length;
  }
  return out;
}

async function resolveSource(args) {
  const pageTextRaw = asText(args.pageText);
  const pageText = pageTextRaw.length > MAX_PAGE_TEXT_CHARS ? pageTextRaw.slice(0, MAX_PAGE_TEXT_CHARS) : pageTextRaw;
  const draft = asText(args.draft);
  const parsedDraft = draft ? parseDraft(draft) : { fields: {} };
  const draftSource = parsedDraft.fields.SOURCE || "";
  const url = normaliseUrl(args.url) || normaliseUrl(draftSource);

  if (pageText && !isMeaningful(pageText, 40) && !url) {
    return { error: "INPUT NEEDED", detail: "the `pageText` looks empty or is still a placeholder." };
  }
  if (pageText && isMeaningful(pageText, 40)) {
    if (/<(?:html|body|main|article|div|p|li|h[1-6])\b/i.test(pageText)) {
      const html = pageText;
      let lines = htmlToLines(mainHtml(html));
      let truncated = pageTextRaw.length > MAX_PAGE_TEXT_CHARS;
      if (lines.join("\n").length > MAX_SOURCE_CHARS) {
        lines = trimLines(lines, MAX_SOURCE_CHARS);
        truncated = true;
      }
      return { html, lines, url, fetchNote: "pasted HTML", truncated, fromPaste: true };
    }
    let lines = plainTextToLines(pageText);
    let truncated = pageTextRaw.length > MAX_PAGE_TEXT_CHARS;
    if (lines.join("\n").length > MAX_SOURCE_CHARS) {
      lines = trimLines(lines, MAX_SOURCE_CHARS);
      truncated = true;
    }
    return { html: "", lines, url, fetchNote: "pasted plain text", truncated, fromPaste: true };
  }

  if (!url) {
    const supplied = oneLine(args.url, 2000);
    if (supplied && !isMeaningful(pageText, 40)) {
      return {
        error: "INPUT NEEDED",
        detail: "the supplied `url` is invalid or points to a private/internal address. Use a public http(s) URL or paste the visible page text in `pageText`.",
      };
    }
    return { error: "INPUT NEEDED", detail: "no page `url` or `pageText` was supplied." };
  }

  const fetched = await fetchPage(url);
  if (fetched.error) return { error: "FETCH NEEDED", detail: fetched.error, url };
  let lines = htmlToLines(mainHtml(fetched.html));
  let truncated = Boolean(fetched.truncated);
  if (lines.join("\n").length > MAX_SOURCE_CHARS) {
    lines = trimLines(lines, MAX_SOURCE_CHARS);
    truncated = true;
  }
  return {
    html: fetched.html,
    lines,
    url: fetched.finalUrl || url,
    fetchNote: `fetched HTML (HTTP ${fetched.status})`,
    truncated,
    fromPaste: false,
  };
}

// ------------------------------------------------------------------ handler

module.exports.runtime = {
  handler: async function (args = {}) {
    const ctx = this || {};
    const config = ctx.config || {};
    const caller = `Extract Job Description${config.version ? ` v${config.version}` : ""}`;
    try {
      const a = args || {};
      const hasDraft = a.draft !== undefined && a.draft !== null;
      const draft = typeof a.draft === "string" ? asText(a.draft) : "";
      if (hasDraft && (!draft || !isMeaningful(draft, 80))) {
        return "JOB DESCRIPTION SKILL - INPUT NEEDED: the `draft` looks empty or is still a placeholder. Paste the full structured JD text.";
      }

      const source = await resolveSource(a);
      if (source.error === "INPUT NEEDED") {
        return draft ? sourceNeeded(source.url, source.detail) : inputNeeded(source.detail);
      }
      if (source.error === "FETCH NEEDED") {
        return fetchNeeded(source.url || normaliseUrl(a.url), source.detail);
      }

      const ld = source.html ? jsonLdJobPosting(source.html) : { job: null };
      const job = ld.job;
      const extracted = buildExtract({
        url: source.url,
        html: source.html,
        lines: source.lines,
        fetchNote: source.fetchNote,
        truncated: source.truncated,
      });

      if (!extracted || !extracted.signal.ok) {
        if (!source.fromPaste) {
          const reason = `the page yielded ${extracted ? extracted.signal.length : 0} characters of usable job text (likely a login wall, JavaScript-only shell or bot block)`;
          return draft ? sourceNeeded(source.url, reason) : fetchNeeded(source.url, reason);
        }
      }

      if (draft) {
        const sourceText = buildReviewSource(source.html, source.lines, job, extracted);
        if (!source.fromPaste && !jdSignal(sourceText.split("\n")).ok) {
          return sourceNeeded(source.url, "the supplied source did not yield enough job text to verify the draft");
        }
        if (typeof ctx.introspect === "function") {
          ctx.introspect(`${caller}: reviewing structured JD against ${sourceText.length} source characters`);
        }
        return buildReview(draft, sourceText, source.url, source.fetchNote, extracted);
      }

      if (typeof ctx.introspect === "function") {
        ctx.introspect(`${caller}: extracted ${extracted.role} at ${extracted.company}`);
      }
      return extracted.output;
    } catch (e) {
      const message = e && e.message ? e.message : String(e);
      if (typeof ctx.logger === "function") ctx.logger(`${caller} failed: ${message}`);
      return `JOB DESCRIPTION SKILL - ERROR: ${message}. Nothing was generated.`;
    }
  },
};


