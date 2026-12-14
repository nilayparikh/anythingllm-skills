// write-cover-letter — AnythingLLM custom agent skill
// Generates and reviews a 420-560 word cover letter that curates a long CV,
// states what the role is asking, separates direct matches from partial
// matches, and names the gaps with a concrete plan to close them.
// Self-contained: no shared files, no packages.
"use strict";

const CLICHES = [
  { re: /\bkeen interest\b/i, label: "keen interest" },
  { re: /\bpassionate\b/i, label: "passionate" },
  { re: /\bself[- ]starter\b/i, label: "self-starter" },
  { re: /\bhit the ground running\b/i, label: "hit the ground running" },
  { re: /\bgreat fit\b/i, label: "great fit" },
  { re: /\bperfect fit\b/i, label: "perfect fit" },
  { re: /\bproven track record\b/i, label: "proven track record" },
  { re: /\bteam player\b/i, label: "team player" },
  { re: /\bresults?[- ]driven\b/i, label: "results-driven" },
  { re: /\bthought leader\b/i, label: "thought leader" },
  { re: /\bdynamic (?:individual|professional|leader|person|team|environment|candidate|workforce|company)\b/i, label: "dynamic" },
  { re: /\bsynerg(?:y|ies|istic)\b/i, label: "synergy" },
  { re: /\bgo[- ]getter\b/i, label: "go-getter" },
  { re: /\bexcellent communication skills\b/i, label: "excellent communication skills" },
  { re: /\bwealth of experience\b/i, label: "wealth of experience" },
  { re: /\bseasoned (?:professional|leader|executive)\b/i, label: "seasoned professional" },
  { re: /\bto whom it may concern\b/i, label: "to whom it may concern" },
  { re: /\bdear sir(?: or madam)?\b/i, label: "Dear Sir/Madam" },
  { re: /\bdear madam\b/i, label: "Dear Madam" },
];

// Self-deprecating, pleading or apology-first framing. Naming a gap honestly is
// required; apologising for it is not.
const HARD_APOLOGY = [
  { re: /\balthough I (?:have not|haven't|do not|don't|lack)\b/i, label: "\"although I have not…\"" },
  { re: /\bI (?:have not|haven't) (?:used|worked(?: (?:directly|extensively))? with|led|managed|built|shipped|owned|run)\b/i, label: "\"I haven't …\"" },
  { re: /\bI (?:have )?no (?:direct |hands-on )?(?:experience|exposure|background) (?:with|in)\b/i, label: "\"I have no experience with…\"" },
  { re: /\bI (?:do not|don't) have (?:direct |hands-on )?(?:experience|exposure|background) (?:with|in)\b/i, label: "\"I don't have experience with…\"" },
  { re: /\bmy (?:main )?(?:gap|weakness)\b/i, label: "self-deprecating gap framing" },
  { re: /\black(?:ing)? (?:of )?(?:experience|exposure|knowledge)\b/i, label: "\"lacking experience\"" },
  { re: /\bI am (?:a )?(?:fast|quick) learner\b/i, label: "\"fast learner\"" },
  { re: /\bwilling to learn\b/i, label: "\"willing to learn\"" },
  { re: /\bnot (?:an|a) expert\b/i, label: "\"not an expert\"" },
  { re: /\bplease (?:overlook|excuse|give me a chance)\b/i, label: "pleading" },
  { re: /\bI (?:know|realise|realize) I (?:am|'m) not\b/i, label: "self-rejection" },
  { re: /\b(?:sorry|apologize|apologise)\b/i, label: "apology" },
];

// Weaker gap phrasing. Allowed, but flagged so the writer can replace it with
// the difference + shared principle.
const SOFT_GAP = [
  { re: /\bclosest (?:equivalents?|matches?|comparisons?|things?)\b/i, label: "\"closest equivalent\" framing" },
  { re: /\bno direct (?:experience|match|exposure|background)\b/i, label: "\"no direct …\"" },
  { re: /\bnot a direct (?:match|fit)\b/i, label: "\"not a direct match\"" },
  { re: /\bwould (?:need|have) to (?:learn|pick up)\b/i, label: "\"would need to learn\"" },
];

// Company-directed promises, invented company claims and advice to the hiring
// manager. Personal development plans belong in the gap section only.
const SPECULATION = [
  { re: /\bI would (?:bring|build|introduce|propose|recommend|prioriti[sz]e|focus|start|begin|deliver|add|change|set|own|create|establish|implement|ship|run|make|do|lead|drive|put|ramp|learn|pick up|adapt|grow|contribute|help|ensure|improve|transform|fix|solve)\b/i, label: "future promise (\"I would …\")" },
  { re: /\bwhat I would (?:bring|do|add|change)\b/i, label: "future promise (\"what I would …\")" },
  { re: /\bI will\b/i, label: "future promise (\"I will …\")" },
  { re: /\bI'll\b/i, label: "future promise (\"I'll …\")" },
  { re: /\bI (?:plan|intend|aim) to (?:transform|fix|rebuild|overhaul|change|lead|drive|deliver|improve|grow|scale) (?:your|the company|the team|the platform)\b/i, label: "company-directed plan" },
  { re: /\bin (?:my|the) first (?:month|quarter|\d{1,3}\s*(?:days|weeks|months))\b/i, label: "first-30/60/90-day promise" },
  { re: /\bwithin (?:my|the) first (?:month|quarter|\d{1,3}\s*(?:days|weeks|months))\b/i, label: "first-30/60/90-day promise" },
  { re: /\bfrom day one\b/i, label: "\"from day one\" promise" },
  { re: /\bmy (?:recommendation|proposal|advice|verdict)\b/i, label: "unsolicited recommendation" },
  { re: /\bI (?:suspect|imagine)\b/i, label: "inference about the company" },
  { re: /\b(?:probably|likely|clearly|obviously) (?:facing|struggling|dealing with|missing|torn|behind)\b/i, label: "invented company problem" },
  { re: /\byou(?:'re| are) (?:facing|struggling|dealing|torn)\b/i, label: "invented company problem" },
  { re: /\byour (?:team|company|organi[sz]ation) (?:is|are) (?:likely|probably|clearly|obviously)\b/i, label: "invented company state" },
  { re: /\bif I (?:were|was) (?:in|you|the)\b/i, label: "hypothetical (\"if I were …\")" },
  { re: /\b(?:we|you) should\b/i, label: "advice to the employer" },
  { re: /\bI am confident (?:I|that I) can\b/i, label: "unproven capability claim" },
];

const CURATION = /\b(?:\d{2}\+?\s*(?:years?|yrs?)|two decades?|three decades?|four decades?|long career|career (?:span|spans|length)|selective(?:ly)? (?:account|focus|presentation|record|approach|selection|emphasis)|deliberately (?:focus|select|compress|selective)|curat(?:e|ed|ing)|not (?:a )?(?:second|another) CV|rather than (?:a )?(?:full|second|another) (?:career|CV))\b/i;
const ROLE_UNDERSTANDING = /\b(?:as I (?:read|understand) (?:it|the role|your posting)|what (?:this|the) role (?:is asking|needs|requires|calls for)|the role (?:is|reads as|sits)|your (?:brief|mandate|posting) (?:is|asks)|the (?:core|central) (?:mandate|challenge|ask)|success in this role|the job (?:is|comes down to)|you (?:are|'re) looking for|this role (?:needs|requires|is about|sits at|centres on|centers on|focuses on|is centred on|is centered on)|(?:the role|this role|it) (?:comes down to|revolves around|is fundamentally about)|centres on|centers on|focuses on)\b/i;
const PARTIAL_SIGNAL = /\b(?:partial(?:ly)?|adjacent|transferable|equivalent|same principles?|same (?:operating|engineering|change|review) (?:model|primitives|discipline)|parallel (?:track|path|role|experience|discipline|team)|comparable|analogous|tool(?:set|ing)? (?:differs|is different|difference|gap)|different (?:tool|toolset|stack)|not (?:the same|identical) tool|sibling|same (?:pattern|discipline|mechanics))\b/i;
const NO_PARTIAL = /\b(?:no|without) (?:material )?(?:partial|transferable) (?:matches?|requirements?|areas?)\b/i;
const GAP_SIGNAL = /\b(?:(?:gap|gaps)\b(?!\s+between)|not yet|thinnest|least direct|less direct|where I (?:need|have) to (?:grow|develop|build|deepen)|area (?:where|that) I (?:need|have) to (?:grow|develop|build|deepen)|have not yet|do not yet|currently (?:building|developing|completing|studying)|development area)\b/i;
const PLAN_SIGNAL = /\b(?:plan(?:ning)? to|working (?:towards|toward)|currently (?:completing|studying|building|enrolled|taking|doing)|my next step|(?:am|i'm) (?:taking|completing|studying|building|enrolled in)|(?:taking|completing|doing) (?:a|an|the) [^.]{0,40}\b(?:course|certification)|hands-on project|side project|mentor(?:ship)?|learning path|shadowing|rotation|practical project)\b/i;
const NO_GAP = /\b(?:no|without) (?:material )?(?:gaps?|unmet requirements?|requirements? unmet)\b(?!\s+between)|\b(?:100%\s*(?:match|fit)|all (?:the )?(?:requirements?|must[- ]haves?) (?:are )?met)\b/i;

const BANNED_SALUTATION = /to whom it may concern|dear sir|dear madam|dear sir or madam/i;
const PLACEHOLDER_ADDRESS = /\b(?:recipient|company name|role title|wrong|tbd|todo|xxx|insert|your name|placeholder)\b/i;

const MIN_WORDS = 420;
const MAX_WORDS = 560;

// ---------------------------------------------------------------- primitives

function asText(value) {
  return String(value == null ? "" : value).replace(/\r\n?/g, "\n").trim();
}

// Neutralise delimiter lines supplied by the user so pasted text cannot forge
// a second envelope around the prompt.
function safeInput(value) {
  return asText(value).replace(/^\s*---\s*(?:RESUME|JOB DESCRIPTION|ASSESSMENT|DRAFT)\s+(?:START|END)\s*---\s*$/gim, "[delimiter removed]");
}

function oneLine(value, max = 300) {
  return asText(value).replace(/\s+/g, " ").trim().slice(0, max);
}

function indent(text) {
  return asText(text)
    .split("\n")
    .map((line) => (line ? `  ${line}` : line))
    .join("\n");
}

function isMeaningful(value, min = 40) {
  const text = asText(value);
  if (text.length < min) return false;
  if (looksLikePlaceholderTag(text)) return false;
  if (/\[(?:paste|insert|your|add)\b[^\]]*\](?!\s*\()/i.test(text)) return false;
  if (/lorem ipsum/i.test(text)) return false;
  return true;
}

// Only reject a short input that is essentially one fake tag. Real HTML with a
// `class="job-description"` attribute is not a placeholder.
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

function firstWords(text, count) {
  return asText(text).split(/\s+/).filter(Boolean).slice(0, count).join(" ");
}

function yearsExperience(text) {
  const source = asText(text);
  let years = 0;
  const explicit = source.matchAll(/\b(\d{1,2})\+?\s*(?:years?|yrs?)\b/gi);
  for (const m of explicit) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 50) years = Math.max(years, n);
  }
  const currentYear = new Date().getFullYear();
  const spans = source.matchAll(/\b((?:19|20)\d{2})\s*(?:-|–|—|to)\s*(present|current|now|(?:19|20)\d{2})\b/gi);
  for (const m of spans) {
    const start = Number(m[1]);
    if (start < 1950 || start > currentYear) continue;
    const end = /^\d{4}$/.test(m[2]) ? Number(m[2]) : currentYear;
    if (end < start || end > currentYear) continue;
    years = Math.max(years, end - start);
  }
  return years;
}

function firstSentenceMatching(text, pattern) {
  const sentences = asText(text).split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  return sentences.find((s) => pattern.test(s)) || "";
}

function hasGapPlan(text) {
  const sentences = asText(text).split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  for (let i = 0; i < sentences.length; i += 1) {
    if (!GAP_SIGNAL.test(sentences[i])) continue;
    const window = sentences.slice(i, i + 3).join(" ");
    if (PLAN_SIGNAL.test(window)) return true;
  }
  return false;
}

function assessmentRequirements(text) {
  const out = { met: [], partial: [], gap: [] };
  const re = /^\s*(?:[-*•]\s*|\d+[.)]\s*|\|\s*)?\[(MET|PARTIAL|GAP|UNVERIFIED)\]\s*(.+?)\s*\|?\s*$/gim;
  let m;
  while ((m = re.exec(asText(text))) !== null) {
    const status = m[1].toUpperCase();
    const term = m[2].replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").replace(/\s*\|\s*$/, "").trim();
    if (!term) continue;
    if (status === "MET") out.met.push(term);
    else if (status === "PARTIAL") out.partial.push(term);
    else out.gap.push(term);
  }
  return out;
}

function assessmentKeywords(text) {
  const stop = new Set([
    "the", "and", "with", "for", "from", "that", "this", "your", "you", "our",
    "experience", "experienced", "skills", "skill", "years", "year", "plus",
    "ability", "knowledge", "strong", "excellent", "good", "working", "work",
    "using", "use", "must", "have", "has", "are", "is", "of", "in", "on", "to",
    "a", "an", "or", "as", "at", "by", "be", "will", "can", "role", "job",
    "across", "multiple", "various", "several", "deep", "depth", "level",
    "environment", "environments", "production", "platform", "platforms",
    "team", "teams",
  ]);
  return (asText(text).toLowerCase().match(/[a-z][a-z0-9+#.-]{1,}/g) || [])
    .filter((word) => !stop.has(word))
    .slice(0, 6);
}

function coverageOfAssessment(draft, assessment) {
  const reqs = assessmentRequirements(assessment);
  const text = asText(draft).toLowerCase();
  const mentioned = (term) => {
    const keys = assessmentKeywords(term);
    if (keys.length === 0) return true;
    const found = keys.filter((keyword) => text.includes(keyword)).length;
    // A single shared word (often `production` or `platform`) does not mean the
    // gap was addressed. Short requirement terms must be fully covered; longer
    // ones need most of their distinctive terms.
    const needed = keys.length <= 3 ? keys.length : Math.ceil(keys.length * 0.7);
    return found >= needed;
  };
  return {
    gaps: reqs.gap.length,
    gapsMentioned: reqs.gap.filter(mentioned).length,
    partials: reqs.partial.length,
    partialsMentioned: reqs.partial.filter(mentioned).length,
  };
}

function sentenceCount(text) {
  return asText(text)
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0).length;
}

function maskContacts(text) {
  return asText(text)
    .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, (m) => " ".repeat(m.length))
    .replace(/https?:\/\/[^\s)>\]]+/gi, (m) => " ".repeat(m.length))
    .replace(/\b(?:www\.)?(?:linkedin|github|gitlab)\.com\/[^\s)>\]]+/gi, (m) => " ".repeat(m.length))
    .replace(/\+\d[\d\s().-]{6,}\d/g, (m) => " ".repeat(m.length))
    .replace(/\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g, (m) => " ".repeat(m.length));
}

const CURRENCY_SYMBOLS = { $: "USD", "£": "GBP", "€": "EUR", "₹": "INR", "¥": "JPY" };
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

// Key a number on its value, currency and unit so `2,400,000` cannot pass as
// `2,500,000`, `38%` cannot pass as `$38M`, and `2015` cannot pass as `2019`.
function numberTokens(text) {
  const source = maskContacts(text);
  const out = new Map();
  const re =
    /(?<![\w.])(?:(USD|GBP|EUR|AUD|NZD|CAD|CHF|JPY|INR|SGD|HKD)\s?)?([$£€₹¥])?\s?(\d[\d,]*(?:\.\d+)?)(\s?(million|billion|trillion|bn|plus|%|x|k|m|\+))?(?:\s+(dollars?|pounds?|sterling|euros?|rupees?|yen))?/gi;
  let m;
  while ((m = re.exec(source)) !== null) {
    const currency = m[1]
      ? m[1].toUpperCase()
      : m[2]
        ? CURRENCY_SYMBOLS[m[2]]
        : m[6]
          ? CURRENCY_WORDS[m[6].toLowerCase()] || ""
          : "";
    const raw = m[3].replace(/,/g, "");
    const numeric = Number(raw);
    if (!Number.isFinite(numeric)) continue;
    const unit = unitOf(m[4]);
    const key = `${currency}|${numeric}|${unit}`;
    if (!out.has(key)) out.set(key, m[0].replace(/\s+/g, " ").trim());
  }
  return out;
}

function unsupportedNumbers(draft, allowedText, extraKeys = []) {
  const allowed = numberTokens(allowedText);
  for (const key of extraKeys) allowed.set(key, key);
  const hits = [];
  for (const [token, snippet] of numberTokens(draft)) {
    if (!allowed.has(token)) hits.push({ token, snippet });
  }
  return hits;
}

function hits(patterns, text) {
  const source = asText(text);
  return patterns.filter((p) => p.re.test(source)).map((p) => p.label);
}

function countBoldBullets(text) {
  const re = /^\s*(?:[-*•]\s*)?\*\*(?:[^*\n]{2,160}:\*\*|[^*\n]{2,160}\*\*\s*:)/gm;
  return (asText(text).match(re) || []).length;
}

function proseBlocks(text, minWords = 15) {
  return asText(text)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && words(p) >= minWords);
}

function findSalutation(text) {
  const head = asText(text).split("\n").slice(0, 12).join("\n");
  const m = head.match(/^\s*(Dear[^\n,]{1,140},?|To Whom It May Concern[,:]?|Hi[^\n,]{1,80},?|Hello[^\n,]{1,80},?|Hey[^\n,]{1,80},?)/im);
  return m ? m[1].replace(/,$/, "").trim() : "";
}

const SIGNOFF_LINE = /^(?:sincerely|sincerely yours|kind regards|best regards|warm regards|regards|yours sincerely|yours faithfully|yours truly|best wishes|all the best|thanks|many thanks|cheers)[,]?$/i;

function hasSignoff(text) {
  return asText(text)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-6)
    .some((line) => SIGNOFF_LINE.test(line));
}

function signoffName(text) {
  const lines = asText(text).split("\n").map((l) => l.trim());
  const idx = lines.findIndex((l) => SIGNOFF_LINE.test(l));
  if (idx === -1) return "";
  for (let i = idx + 1; i < lines.length; i += 1) {
    if (lines[i]) return lines[i];
  }
  return "";
}

function digits(text) {
  return asText(text).replace(/\D+/g, "");
}

function quoted(value) {
  return oneLine(value, 300).replace(/"/g, "'");
}

// ------------------------------------------------------------------- contact

function safeProfileId(value) {
  if (/^[A-Za-z0-9._%\-]+$/.test(value)) return value;
  if (!/^[\p{L}\p{N}._\-]+$/u.test(value)) return "";
  return encodeURIComponent(value);
}

function normalizeUrl(raw, kind) {
  let value = oneLine(raw, 300);
  if (!value) return "";
  value = value
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/+$/, "");
  if (/\s/.test(value)) return "";
  if (kind === "linkedin") {
    // A bare handle is accepted, as the manifest promises.
    if (!value.includes(".") && /^[\p{L}\p{N}._%\-]+$/u.test(value)) {
      const id = safeProfileId(value);
      return id ? `linkedin.com/in/${id}` : "";
    }
    const m = value.match(/(?:[a-z]{2,3}\.)?linkedin\.com\/(?:in|pub)\/([^/?#]+)/i);
    if (!m) return "";
    const id = safeProfileId(m[1]);
    return id ? `linkedin.com/in/${id}` : "";
  }
  if (kind === "github") {
    if (!value.includes(".") && /^[\p{L}\p{N}._%\-]+$/u.test(value)) {
      const user = safeProfileId(value);
      return user ? `github.com/${user}` : "";
    }
    const m = value.match(/github\.com\/([^/?#]+)/i);
    if (!m) return "";
    const user = m[1].replace(/^orgs?$/i, "");
    const id = user ? safeProfileId(user) : "";
    return id ? `github.com/${id}` : "";
  }
  return "";
}

function contactFields(args, setup) {
  const src = args || {};
  const env = setup || {};
  const warnings = [];

  const name = oneLine(src.candidateName, 120) || oneLine(env.CANDIDATE_NAME, 120);

  let email = oneLine(src.candidateEmail, 160) || oneLine(env.CANDIDATE_EMAIL, 160);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    warnings.push(`The supplied email "${quoted(email)}" does not look valid and was omitted.`);
    email = "";
  }

  let phone = oneLine(src.candidatePhone, 60) || oneLine(env.CANDIDATE_PHONE, 60);
  if (phone && digits(phone).length < 7) {
    warnings.push(`The supplied phone "${quoted(phone)}" is too short and was omitted.`);
    phone = "";
  }

  let linkedin = "";
  const linkedinRaw = oneLine(src.linkedinUrl, 300) || oneLine(env.LINKEDIN_URL, 300);
  if (linkedinRaw) {
    linkedin = normalizeUrl(linkedinRaw, "linkedin");
    if (!linkedin) warnings.push(`The supplied LinkedIn URL "${quoted(linkedinRaw)}" could not be parsed and was omitted.`);
  }

  let github = "";
  const githubRaw = oneLine(src.githubUrl, 300) || oneLine(env.GITHUB_URL, 300);
  if (githubRaw) {
    github = normalizeUrl(githubRaw, "github");
    if (!github) warnings.push(`The supplied GitHub URL "${quoted(githubRaw)}" could not be parsed and was omitted.`);
  }

  const row1 = [email, phone].filter(Boolean).join(" | ");
  const row2 = [linkedin, github].filter(Boolean).join(" | ");
  const rows = [row1, row2].filter(Boolean);

  return { name, email, phone, linkedin, github, rows, warnings };
}

function contactBlockText(contact) {
  const lines = [];
  if (contact.name) lines.push(contact.name);
  for (const row of contact.rows) lines.push(row);
  return lines.join("\n");
}

function contactChecks(text, contact) {
  const source = asText(text);
  const missing = [];
  let total = 0;

  const check = (label, ok) => {
    total += 1;
    if (!ok) missing.push(label);
  };

  if (contact.name) check("name", source.toLowerCase().includes(contact.name.toLowerCase()));
  if (contact.email) check("email", source.toLowerCase().includes(contact.email.toLowerCase()));
  if (contact.phone) {
    const want = digits(contact.phone);
    const pools = source.match(/[+()\d][\d\s().-]{5,}\d/g) || [];
    check("phone", pools.some((p) => digits(p).includes(want) || want.includes(digits(p))));
  }
  if (contact.linkedin) check("LinkedIn", source.toLowerCase().includes(contact.linkedin.toLowerCase()));
  if (contact.github) check("GitHub", source.toLowerCase().includes(contact.github.toLowerCase()));

  return { total, found: total - missing.length, missing };
}

function headerBlock(text) {
  const lines = asText(text).split("\n");
  const block = [];
  for (const line of lines) {
    const t = line.trim();
    if (!t) {
      if (block.length) break;
      continue;
    }
    block.push(t);
  }
  return block;
}

function normalizeHeaderLine(value) {
  let text = asText(value).replace(/\s+/g, " ").replace(/\s*\|\s*/g, " | ").trim().toLowerCase();
  try {
    text = decodeURIComponent(text);
  } catch {
    // Keep the raw text when it contains a stray `%` sequence.
  }
  return text;
}

function contactBlockIssues(text, contact) {
  const expected = [];
  if (contact.name) expected.push(contact.name);
  expected.push(...contact.rows);
  if (expected.length === 0) return [];

  const block = headerBlock(text);
  const issues = [];
  if (block.length !== expected.length) {
    issues.push(`expected ${expected.length} header line(s), found ${block.length}`);
  }
  expected.forEach((line, i) => {
    const actual = block[i] || "";
    if (normalizeHeaderLine(actual) !== normalizeHeaderLine(line)) {
      issues.push(`line ${i + 1} should be "${line}"`);
    }
  });

  const allowed = [contact.email, contact.phone, contact.linkedin, contact.github]
    .filter(Boolean)
    .map((v) => v.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, ""));
  const tokens = block.join(" ").match(/(?:https?:\/\/|www\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s|,;]*)?/gi) || [];
  for (const token of tokens) {
    const t = token.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
    if (t.includes("@")) continue;
    if (allowed.some((a) => a.includes(t) || t.includes(a))) continue;
    issues.push(`unexpected contact detail "${token}"`);
  }
  return [...new Set(issues)];
}

function addressLines(text, contact) {
  const lines = asText(text).split("\n").map((line) => line.trim());
  const salutationIndex = lines.findIndex((line) => /^(?:Dear|Hi|Hello|Hey)\b[^\n]{0,140}$/i.test(line));
  if (salutationIndex === -1) return [];

  let end = salutationIndex - 1;
  while (end >= 0 && !lines[end]) end -= 1;
  let start = end;
  while (start >= 0 && lines[start]) start -= 1;
  const run = lines.slice(start + 1, end + 1);

  const expected = [];
  if (contact.name) expected.push(contact.name);
  expected.push(...contact.rows);
  const isContactBlock =
    expected.length > 0 &&
    run.length === expected.length &&
    run.every((line, i) => normalizeHeaderLine(line) === normalizeHeaderLine(expected[i]));

  return isContactBlock ? [] : run;
}

// -------------------------------------------------------------- docx format

function docxSpec() {
  return [
    "# DOCX Production Spec — create a real Word document, not a markdown block",
    "The deliverable is a `.docx` file. Do not return the cover letter as a markdown block, code fence, table or chat message, and do not paste the full letter into the chat.",
    "After drafting and self-checking the letter silently, call the AnythingLLM `create-docx-file` tool exactly once with:",
    "- `filename`: `Firstname-Lastname-Cover-Letter-<Company>.docx` — replace spaces with hyphens and strip punctuation from the company name. If the candidate name is missing, use `Cover-Letter-<Company>.docx`; if the company is missing, use `Firstname-Lastname-Cover-Letter.docx`.",
    "- `title`: `Cover Letter — <Role> at <Company>`. If the company is not stated, use `Cover Letter — <Role>`; if the role is not stated, use `Cover Letter`.",
    "- `author`: the candidate's full name from the contact block. Omit `author` if no name was supplied; never invent one.",
    "- `content`: the finished letter as plain text, with markdown bold only on the direct-match, partial-match and gap bullet lead-ins. Keep every line break. No `#` headings, code fences, tables or images.",
    "- `theme`: `neutral`.",
    "- `margins`: `narrow` — the built-in presets do not expose 0.7in sides; `narrow` (0.5in) is the closest preset and keeps a 500-word letter on one page.",
    "- `includeTitlePage`: `false` — a cover letter must not have a title page.",
    "If `create-docx-file` is not available, do not dump the letter as markdown. Tell the user to enable **Document Generation** in **Settings → Agent Skills**, then create the file. Return plain text only when the user explicitly asks for an email body or a plain-text letter.",
    "After the tool succeeds, reply with one short confirmation: the file name and that it is ready to download. Do not repeat the letter.",
    "",
    "## Manual Google Sans production (only when building the file yourself)",
    "Use this specification when you are creating the .docx manually in Google Docs or Word instead of using `create-docx-file`. The built-in tool uses its own font (Calibri), standard margin presets and a small running footer; use the manual path when exact Google Sans, 0.7in margins and zero footer matter.",
    "- Page size and margins: identical to the CV (A4 or US Letter; 0.6-0.7in top/bottom, 0.7in left/right).",
    "- Font: Google Sans everywhere. Body 11pt; contact block 9.5-10pt; name 16-18pt Google Sans Medium.",
    "- Contact block: up to three lines (name; email | mobile; LinkedIn | GitHub), matching the CV header. Never merge the lines.",
    "- Address block: two plain lines between the contact block and the salutation (recipient/company, then role/location). No `To:`, `Re:`, `Subject:` or `Attn:` labels and no merged line.",
    "- Body: single spacing (1.08-1.15), 6-8pt after each paragraph, no first-line indent, ragged right (never justified).",
    "- Bold: only the lead-in of the direct-match, partial-match and gap bullets (`Requirement:`), not whole sentences.",
    "- No section headings such as MATCHES, GAPS or PARTIAL. The sequence is carried by paragraphs and bullets, not a report layout.",
    "- Layout: no letterhead graphics, tables, text boxes, columns, images, headers or footers.",
    "- File name: `Firstname-Lastname-Cover-Letter-<Company>.docx`.",
    "- Google Sans is a Google Workspace font, not a free download. Build in Google Docs and use File > Download > Microsoft Word (.docx), or install Google Sans locally and enable File > Options > Save > Embed fonts in the file. If the font is missing, Word substitutes it and the layout shifts.",
    "- The letter must look like a sibling of the CV: same font, same margins, same contact block, same name treatment.",
  ].join("\n");
}

// -------------------------------------------------------------------- brief

function buildBrief(args, ctx) {
  const setup = (ctx && ctx.runtimeArgs) || {};
  const resume = asText(args.resume);
  const jd = asText(args.jobDescription);
  const assessment = asText(args.assessment);
  const hasAssessment = isMeaningful(assessment, 40);
  const contact = contactFields(args, setup);

  const block = contactBlockText(contact);
  const metricLines = [...numberTokens(resume)].slice(0, 10).map(([, snippet]) => `- ${snippet}`);
  const years = yearsExperience(resume);
  const longCareer = years >= 15;

  const lines = [
    "COVER LETTER BRIEF — follow this exactly. Do the analysis silently, then produce the finished letter as a Word document.",
    "",
    "# Output Contract",
    "The deliverable is a `.docx` file, not a markdown block, unless the user explicitly asks for a plain-text email body or a plain-text letter. Do not return the letter as a code fence, markdown table or chat message. After the silent self-check, call `create-docx-file` with the finished letter and reply only with the file name and download confirmation. The exact tool call is specified in the DOCX Production Spec at the end of this brief.",
    "",
    "# Objective",
    `Write a one-page cover letter of ${MIN_WORDS}-${MAX_WORDS} words. Target ${longCareer ? "480-540" : "430-490"} words. It must be a selective account of the experience that maps to this role, not a career summary.`,
    "The voice is peer-level, specific and confident: a senior professional speaking to a hiring team. It is honest about fit without apologizing for it.",
    "Five moves, in this order: (1) frame the long career and explain the selection; (2) show that you understand what the role is asking; (3) prove the direct matches; (4) explain the partial matches; (5) name the gaps and the plan to close them.",
    "",
    "# Contact Block (use verbatim at the top of the letter)",
    block || "(no contact details supplied — omit the contact block and do not invent one)",
    contact.warnings.length ? `\nNote: ${contact.warnings.join(" ")} Do not invent the missing detail.` : null,
    "Use exactly these lines, one value per line: name; email | mobile; LinkedIn | GitHub. Never merge the lines. Never add a blog, portfolio, address, photo, or any URL that is not in this block. If a value is missing, omit it; do not substitute another detail from the resume.",
    "",
    "# Address Block and Salutation",
    "After the contact block, leave one blank line, then write exactly two plain address lines:",
    "1. Recipient and company — for example `the CTO and hiring team, Clearer.io`. If the JD does not name the company, use `Hiring Team`.",
    "2. Role and location — the exact role title from the JD, then ` — <location>` only when the JD states it.",
    "Leave one blank line after the role line, then write the salutation. Name the role and company in the opening sentence as well.",
    "Never write `To:`, `Re:`, `Subject:`, `Attn:` or any other label. Never put the recipient and role on the same line; they are always two separate lines.",
    "Default salutation: `Dear Hiring Team,`. If the JD names a function, use `Dear CTO and hiring team,` or `Dear Head of Engineering and hiring team,`.",
    "If the JD names the hiring manager, you may address them by name; never invent one.",
    "Never use `To whom it may concern`, `Dear Sir/Madam`, `Dear Sir or Madam`, or a made-up name.",
    "",
    "# Silent Requirement Map (analysis only — never output this section)",
    "Before writing, map every must-have and every important nice-to-have from the JD (or the supplied fit assessment) into three groups:",
    "- MATCH — direct resume evidence. Use it in the direct-match section.",
    "- PARTIAL — no direct tool match, but a credible adjacent tool, discipline or scope exists. Name the difference and the shared principle in the partial-match section.",
    "- GAP — no evidence. Name it plainly in the gap section, then give a concrete plan to close it.",
    "When a fit assessment is supplied, its statuses are authoritative: MET → MATCH, PARTIAL → PARTIAL, GAP/UNVERIFIED → GAP unless the resume contains direct evidence the assessment missed.",
    "If a combined requirement contains one proven part and one missing tool (for example FinOps proven, Terraform missing), split it: use the proven part in the partial-match section and name the missing tool in the gap section.",
    "Do not hide a gap, do not invent one, and do not upgrade a partial match to a direct match. Never claim current capability in a gap area.",
    "",
    `# Structure (${MIN_WORDS}-${MAX_WORDS} total; the contact block, salutation and sign-off add about 15 words)`,
    "1. Opening / career frame (3-4 sentences, 80-95 words): name the role and company. Then state that the CV spans 20+ years (use the actual figure only when the resume states it) and that this letter is deliberately selective: it focuses on the experience that maps most directly to this role's scope. Make this a strength, not an apology. Never use `bloated`, `bloat`, `too long` or `overqualified`.",
    longCareer
      ? "   This framing is mandatory: the resume shows 15+ years."
      : "   The resume shows fewer than 15 years; use a normal opening without long-career framing.",
    "2. Role understanding (2-3 sentences, 60-80 words): say what the role is asking for in your own words — the mandate, scope and what success looks like. Do not copy JD sentences. Do not invent company problems, projects or strategy.",
    "3. Direct matches (3-4 bold bullets, 125-165 words): each `- **JD requirement:** direct resume proof` in 1-2 sentences of 35-50 words. Use only resume facts with a metric or named scope.",
    "4. Partial matches (1-3 bold bullets, 65-95 words): each `- **JD requirement:** the adjacent tool or experience, then the shared principle`. Name the tool difference honestly; do not imply the exact tool was used.",
    "5. Gaps and plan (1-2 bold bullets or a short paragraph, 65-85 words): name the requirement where direct evidence is thinnest (even if it is a nice-to-have), then give a concrete, current plan: a course, certification, project, pairing or study path. Use `I am currently…`, `I am working towards…` or `my next step is…`. Do not apologize, do not use `fast learner`, and do not claim the gap is already closed.",
    "6. Close (2 sentences, 25-35 words): direct interest in discussing the role. No begging, no repetition of the opening.",
    "No section headings such as `MATCHES`, `PARTIAL` or `GAPS`; the sequence is carried by paragraphs and bullets.",
    "",
    "# Hard Rules",
    "- Zero fabrication: only facts, employers, dates, tools and numbers present in the resume. If a metric is missing, describe scope without inventing one. Never invent a company, title, credential or relationship.",
    "- NO COMPANY-DIRECTED SPECULATION: do not write what the candidate `would bring`, `will do` or would do `in the first month`, `in 30-60-90 days` or `from day one`. Never claim or guess the company's internal problems, projects, structure or strategy; those may only appear if the JD states them. Never advise the hiring manager.",
    "- PERSONAL DEVELOPMENT PLANS ARE ALLOWED, ONLY IN THE GAP SECTION: a concrete current course, certification, project, pairing or study path is evidence of a plan, not a company promise. Do not turn it into a claim that the gap is already closed.",
    "- NO APOLOGETIC FRAMING: do not write `although I haven't…`, `I have no experience`, `fast learner`, `willing to learn`, `not a direct match`, `please give me a chance` or `I know I am not…`. Name a gap once, then move to the plan.",
    "- NEVER HIDE A GAP: the gap section is mandatory. A letter that says `no gaps`, `all requirements met` or `100% match` fails review. If the thinnest area is a nice-to-have, say so and give the plan.",
    "- Attribution test: every sentence must point at a resume fact, a JD requirement or the gap plan. If it cannot, delete it.",
    "- Banned phrases: `keen interest`, `passionate`, `self-starter`, `hit the ground running`, `great fit`, `perfect fit`, `proven track record`, `team player`, `results-driven`, `thought leader`, `go-getter`, `seasoned professional`, `excellent communication skills`, `wealth of experience`, `synergy`, `dynamic` (as a self-description), `to whom it may concern`.",
    "- Plain text only: no tables, graphics, emoji or hashtags. `**` is allowed only on the direct-match, partial-match and gap bullet lead-ins.",
    "- No sentence longer than 30 words. Vary sentence openings.",
    "- Sign off with `Sincerely,` and the candidate's full name on its own line.",
    "- Language: match the resume's English variety. If the resume is mixed or neutral, use US English. Do not convert to another variety unless the user explicitly asks for it.",
    "",
    "# Deterministic Hints (verify, never quote blindly)",
    "- Quantified outcomes in the resume (the only numbers permitted in the letter):",
    metricLines.length ? metricLines.join("\n") : "- none found — do not invent any",
    "",
    "# Inputs",
    "## Resume (primary and only source of facts)",
    "--- RESUME START ---",
    safeInput(resume),
    "--- RESUME END ---",
    "",
    "## Job Description",
    "--- JOB DESCRIPTION START ---",
    safeInput(jd),
    "--- JOB DESCRIPTION END ---",
    "",
    "## Fit Assessment (optional, authoritative when supplied)",
    "--- ASSESSMENT START ---",
    hasAssessment
      ? safeInput(assessment)
      : "(not supplied — build the requirement map yourself from the JD and resume)",
    "--- ASSESSMENT END ---",
    "",
    "# Final Self-Check Before Returning (silent)",
    ...[
      `Word count is inside ${MIN_WORDS}-${MAX_WORDS}.`,
      "The first paragraph contains the long-career curation frame when the resume shows 15+ years.",
      "The second paragraph paraphrases what the role is asking in your own words.",
      "The direct-match bullets are proven resume facts, not inferences.",
      "The partial-match bullets name the tool difference and the shared principle.",
      "The gap section names at least one gap and a concrete current plan.",
      "The contact block is verbatim, one value per line; no extra URL and no merged line.",
      "There are exactly two plain address lines (recipient/company, then role/location) between the contact block and the salutation, with no To:/Re:/Subject: labels and no merged line.",
      "Every number appears in the resume.",
      "No banned phrase, no company promise, no apology, no invented company fact and no no-gap claim.",
      "Sign-off and full name are present.",
      hasAssessment ? "Every material PARTIAL and GAP in the supplied assessment is reflected in the letter." : null,
      "After the tool call, the letter was delivered as a `.docx` via `create-docx-file`; if the tool was unavailable, the user was told to enable Document Generation.",
      "The full letter was not pasted into the chat as a markdown block unless the user explicitly asked for plain text.",
    ]
      .filter(Boolean)
      .map((item, index) => `${index + 1}. ${item}`),
    "",
    docxSpec(),
  ];

  return lines.filter((line) => line !== null && line !== undefined).join("\n");
}

// ------------------------------------------------------------------- review

function buildReview(args, ctx) {
  const setup = (ctx && ctx.runtimeArgs) || {};
  const draft = asText(args.draft);
  const resume = asText(args.resume);
  const assessment = asText(args.assessment);
  const contact = contactFields(args, setup);
  const years = yearsExperience(resume);
  const longCareer = years >= 15;

  const checks = [];
  const fixes = [];
  const add = (status, label, detail, fix) => {
    checks.push({ status, label, detail });
    if (fix) fixes.push(fix);
  };

  const count = words(draft);
  const wordsOk = count >= MIN_WORDS && count <= MAX_WORDS;
  add(
    wordsOk ? "PASS" : "FAIL",
    "Word count",
    `${count} words (must be ${MIN_WORDS}-${MAX_WORDS})`,
    wordsOk
      ? null
      : count < MIN_WORDS
        ? `Expand by about ${MIN_WORDS - count} words with one concrete requirement/proof pair from the resume. Do not pad with adjectives or career chronology.`
        : `Cut ${count - MAX_WORDS} words, starting with repeated framing, early-career detail and generic adjectives.`
  );

  const cliches = hits(CLICHES, draft);
  add(
    cliches.length === 0 ? "PASS" : "FAIL",
    "Clichés",
    cliches.length === 0 ? "none" : cliches.join("; "),
    cliches.length === 0 ? null : "Replace each cliché with a specific resume fact. Do not substitute another buzzword."
  );

  const opening = firstWords(draft, 140);
  if (longCareer) {
    const curation = CURATION.test(opening);
    add(
      curation ? "PASS" : "FAIL",
      "Career framing",
      curation
        ? `opening explains why a ${years}-year career is presented selectively`
        : `resume shows ${years} years, but the opening does not explain the selection`,
      curation
        ? null
        : `Open with one or two sentences saying the CV spans ${years} years and that this letter is deliberately selective, focusing on the experience that maps most directly to this role. Make it a strength, not an apology.`
    );
  } else {
    add("PASS", "Career framing", `resume shows ${years || "no stated"} year(s); long-career framing not required`);
  }

  const understanding = ROLE_UNDERSTANDING.test(firstWords(draft, 340));
  add(
    understanding ? "PASS" : "FAIL",
    "Role understanding",
    understanding
      ? "opening paragraphs paraphrase what the role is asking"
      : "no paraphrase of the role's mandate in the opening",
    understanding
      ? null
      : "Add a 2-3 sentence paragraph after the opening that says, in your own words, what the role is asking for: mandate, scope and what success looks like. Do not copy JD sentences or invent company problems."
  );

  const bullets = countBoldBullets(draft);
  const bulletsOk = bullets >= 4 && bullets <= 9;
  add(
    bulletsOk ? "PASS" : "FAIL",
    "Match bullets",
    `${bullets} bold bullet(s) (expect 4-9: 3-4 direct, 1-3 partial, 1-2 gap)`,
    bulletsOk
      ? null
      : "Use 4-9 bold bullets in three groups: direct matches with resume proof, partial matches with the tool difference and shared principle, and a gap or two with a concrete plan."
  );

  const bulletLines = asText(draft).split("\n").filter((line) => /^\s*[-*•]\s*\*\*/.test(line));
  const directBullets = bulletLines.filter((line) => !PARTIAL_SIGNAL.test(line) && !GAP_SIGNAL.test(line)).length;
  const directOk = directBullets >= 3;
  add(
    directOk ? "PASS" : "FAIL",
    "Direct matches",
    `${directBullets} bold direct-match bullet(s) outside the partial/gap sections (expect 3-4)`,
    directOk
      ? null
      : "Open the evidence section with 3-4 direct-match bullets, each `- **JD requirement:** proven resume fact with a metric or named scope`. Put partial matches and gaps after them."
  );

  const partial = PARTIAL_SIGNAL.test(draft);
  const noPartial = NO_PARTIAL.test(draft);
  add(
    partial || noPartial ? "PASS" : "FAIL",
    "Partial matches",
    partial
      ? "the letter explains at least one adjacent or transferable match"
      : noPartial
        ? "the letter states that there are no material partial matches"
        : "no partial-match section found",
    partial || noPartial
      ? null
      : "Add 1-3 partial-match bullets. For each, name the requirement, the adjacent tool or experience, and the shared principle. Do not imply the exact tool was used."
  );

  const gapMention = GAP_SIGNAL.test(draft);
  const noGap = NO_GAP.test(draft);
  const gapPlan = hasGapPlan(draft);
  if (noGap) {
    add(
      "FAIL",
      "Gaps and plan",
      "the letter claims no gaps or all requirements met",
      "Name the requirement where direct evidence is thinnest, even if it is a nice-to-have, then give a concrete current plan. Never write `no gaps` or `100% match`."
    );
  } else if (!gapMention) {
    add(
      "FAIL",
      "Gaps and plan",
      "no gap named",
      "Add a short gap section: name one or two requirements where direct evidence is thinnest, then give a concrete current plan (course, certification, project, pairing or study path)."
    );
  } else if (!gapPlan) {
    const gapSentence = firstSentenceMatching(draft, GAP_SIGNAL);
    add(
      "FAIL",
      "Gaps and plan",
      gapSentence ? `gap named without a concrete plan: "${gapSentence}"` : "gap named without a concrete plan",
      "Keep the gap, then add a concrete current plan within the next two sentences: a course, certification, project, pairing or study path. Do not call yourself a fast learner."
    );
  } else {
    add("PASS", "Gaps and plan", "a gap is named and paired with a concrete current plan");
  }

  const apologetic = hits(HARD_APOLOGY, draft);
  add(
    apologetic.length === 0 ? "PASS" : "FAIL",
    "Apologetic / self-deprecating language",
    apologetic.length === 0 ? "none" : apologetic.join("; "),
    apologetic.length === 0
      ? null
      : "Delete the apology. Name the gap once, then move to the concrete plan. Never write `although I haven't`, `I have no experience`, `fast learner`, `willing to learn` or `please give me a chance`."
  );

  const softGap = hits(SOFT_GAP, draft);
  add(
    softGap.length === 0 ? "PASS" : "WARN",
    "Gap phrasing",
    softGap.length === 0 ? "none" : softGap.join("; "),
    softGap.length === 0
      ? null
      : "Replace the weaker framing with the difference + shared principle: `my work has been X rather than Y; the same Z principle applies`. Then move to the gap plan."
  );

  const speculation = hits(SPECULATION, draft);
  add(
    speculation.length === 0 ? "PASS" : "FAIL",
    "Company-directed speculation",
    speculation.length === 0 ? "none" : speculation.join("; "),
    speculation.length === 0
      ? null
      : "Delete every company-directed promise, first-30/60/90-day plan, invented company problem and piece of advice. Personal development plans belong in the gap section only."
  );

  if (isMeaningful(assessment, 40)) {
    const cov = coverageOfAssessment(draft, assessment);
    if (cov.gaps + cov.partials === 0) {
      add("PASS", "Assessment alignment", "assessment has no GAP/PARTIAL requirements to carry over");
    } else {
      const parts = [];
      if (cov.gaps) parts.push(`${cov.gapsMentioned}/${cov.gaps} gap(s)`);
      if (cov.partials) parts.push(`${cov.partialsMentioned}/${cov.partials} partial match(es)`);
      const aligned = (cov.gaps === 0 || cov.gapsMentioned > 0) && (cov.partials === 0 || cov.partialsMentioned > 0);
      add(
        aligned ? "PASS" : "FAIL",
        "Assessment alignment",
        `${parts.join(", ")} reflected in the letter`,
        aligned
          ? null
          : "Use the assessment's requirement map. The letter should name the material PARTIAL and GAP requirements so the final letter and the fit assessment tell the same story."
      );
    }
  }

  const salutation = findSalutation(draft);
  if (!salutation) {
    add("FAIL", "Salutation", "not found", "Add a salutation such as `Dear Hiring Team,` directly after the contact block. Do not add a To:/Re: line.");
  } else if (BANNED_SALUTATION.test(salutation)) {
    add("FAIL", "Salutation", `"${salutation}" is dated/impersonal`, "Replace it with `Dear Hiring Team,` or `Dear <Function> and hiring team,`. Never use To whom it may concern or Dear Sir/Madam.");
  } else {
    add("PASS", "Salutation", `"${salutation}"`);
  }

  const signoff = signoffName(draft);
  if (!hasSignoff(draft)) {
    add("FAIL", "Sign-off", "no standard closing line", "Add a standard closing such as `Sincerely,` or `Kind regards,` followed by the full name on its own line.");
  } else if (!signoff) {
    add("FAIL", "Sign-off", "sign-off has no name below it", "Add the candidate's full name directly below the sign-off.");
  } else if (contact.name && signoff.toLowerCase() !== contact.name.toLowerCase()) {
    add("FAIL", "Sign-off", `signed "${signoff}" but the contact name is "${contact.name}"`, "Make the signature match the name in the contact block.");
  } else {
    add("PASS", "Sign-off", `"${signoff}"`);
  }

  const prose = proseBlocks(draft, 15);
  const structureOk = prose.length >= 3 && prose.length <= 8;
  add(
    structureOk ? "PASS" : "FAIL",
    "Structure",
    `${prose.length} prose paragraph(s) (expect 3-8 around the bullets)`,
    structureOk
      ? null
      : prose.length < 3
        ? "Restore the structure: career frame, role understanding, direct matches, partial matches, gaps and plan, close."
        : "Consolidate short lines into 3-8 paragraphs; the letter should not read as a list."
  );

  const memoHeader = asText(draft).match(/^\s*(?:To|Re|Subject|Attn)\s*:/im);
  add(
    memoHeader ? "FAIL" : "PASS",
    "No To/Re header",
    memoHeader ? `found "${memoHeader[0].trim()}"` : "none",
    memoHeader ? "Delete the To:/Re:/Subject:/Attn: label, but keep two plain address lines: recipient/company, then role/location." : null
  );

  const address = addressLines(draft, contact);
  const addressPlaceholder = address.some((line) => PLACEHOLDER_ADDRESS.test(line));
  const addressOk = address.length === 2 && !addressPlaceholder;
  add(
    addressOk ? "PASS" : "FAIL",
    "Address lines",
    addressPlaceholder
      ? `placeholder recipient line: "${address.find((line) => PLACEHOLDER_ADDRESS.test(line))}"`
      : addressOk
        ? `"${address[0]}" / "${address[1]}"`
        : address.length === 0
          ? "missing recipient/company and role/location lines"
          : `${address.length} line(s) before the salutation (expect exactly 2)`,
    addressOk
      ? null
      : "Add exactly two plain lines between the contact block and the salutation: recipient/company, then role/location. Use the real company and role from the JD; no placeholder or invented recipient."
  );

  const contactResult = contactChecks(draft, contact);
  if (contactResult.total === 0) {
    add("PASS", "Contact block", "no contact details supplied — check skipped");
  } else {
    const headerIssues = contactBlockIssues(draft, contact);
    const details = [];
    if (contactResult.missing.length) details.push(`missing: ${contactResult.missing.join(", ")}`);
    if (headerIssues.length) details.push(...headerIssues);
    const ok = details.length === 0;
    add(
      ok ? "PASS" : "FAIL",
      "Contact block",
      ok ? `${contactResult.found}/${contactResult.total} field(s) in the correct lines` : details.join("; "),
      ok
        ? null
        : "Use the supplied block verbatim at the top: name; email | mobile; LinkedIn | GitHub. Three lines only, no merged line, no extra URL and no substituted detail."
    );
  }

  const computedYears = yearsExperience(resume);
  const extraNumberKeys = computedYears > 0 ? [`|${computedYears}|`] : [];
  const contactText = contactBlockText(contact);
  const unsupported = unsupportedNumbers(draft, `${resume}\n${contactText}`, extraNumberKeys);
  if (!isMeaningful(resume, 40)) {
    add(
      "FAIL",
      "Zero-fabrication (numbers)",
      "resume not supplied — every number in the letter is unverified",
      "Supply the full resume text in `resume` so the zero-fabrication check can run. A letter cannot be approved on unverified numbers."
    );
  } else {
    add(
      unsupported.length === 0 ? "PASS" : "FAIL",
      "Zero-fabrication (numbers)",
      unsupported.length === 0
        ? "every number, unit and currency in the draft appears in the resume"
        : unsupported
            .slice(0, 5)
            .map((h) => h.snippet)
            .join(" | "),
      unsupported.length === 0
        ? null
        : "Replace each unsupported number with the exact figure from the resume, or remove it. Never round, rescale or change the unit."
    );
  }

  const proseWords = prose.reduce((n, p) => n + words(p), 0);
  const proseSentences = prose.reduce((n, p) => n + sentenceCount(p), 0);
  const avg = proseSentences > 0 ? Number((proseWords / proseSentences).toFixed(1)) : 0;
  const readable = avg === 0 || avg <= 26;
  add(
    readable ? "PASS" : "WARN",
    "Readability",
    `${avg} words/sentence across prose (aim <= 26)`,
    readable ? null : "Split the longest sentences. Dense, defensive prose reads as junior."
  );

  const failed = checks.filter((c) => c.status === "FAIL").length;
  const verdict = failed === 0 ? "APPROVED" : `CHANGES NEEDED (${failed})`;

  const lines = [
    `COVER LETTER REVIEW — ${verdict}`,
    "",
    `Stats: ${count} words | ${bullets} bold bullet(s) | ${prose.length} prose paragraph(s) | ${avg} words/sentence | ${years || "unknown"} years in resume`,
    "",
    "CHECKS",
    ...checks.map((c) => `[${c.status}] ${c.label}: ${c.detail}`),
  ];

  if (fixes.length > 0) {
    lines.push("", "FIX LIST (apply exactly; keep everything that passes)", ...fixes.map((f, i) => `${i + 1}. ${f}`));
  }

  lines.push(
    "",
    "DRAFT UNDER REVIEW",
    "--- DRAFT START ---",
    safeInput(draft),
    "--- DRAFT END ---"
  );
  return lines.join("\n");
}

// ------------------------------------------------------------------ handler

module.exports.runtime = {
  handler: async function (args = {}) {
    const ctx = this || {};
    const config = ctx.config || {};
    const caller = `Write Cover Letter${config.version ? ` v${config.version}` : ""}`;
    try {
      const a = args || {};
      const hasDraft = a.draft !== undefined && a.draft !== null;
      const draft = typeof a.draft === "string" ? asText(a.draft) : "";

      if (hasDraft) {
        if (!draft || !isMeaningful(draft, 80)) {
          return "COVER LETTER SKILL - INPUT NEEDED: the `draft` looks empty or is still a placeholder. Paste the full letter text.";
        }
        if (typeof ctx.introspect === "function") ctx.introspect(`${caller}: reviewing ${words(draft)}-word draft`);
        return buildReview(a, ctx);
      }

      const resume = asText(a.resume);
      const jd = asText(a.jobDescription);
      if (!isMeaningful(resume, 40)) {
        return "COVER LETTER SKILL - INPUT NEEDED: paste the full resume text in `resume`. A placeholder such as `<paste resume here>` is not accepted.";
      }
      if (!isMeaningful(jd, 40)) {
        return "COVER LETTER SKILL - INPUT NEEDED: paste the full job description text in `jobDescription`.";
      }

      if (typeof ctx.introspect === "function") ctx.introspect(`${caller}: drafting for a ${words(jd)}-word JD`);
      return buildBrief(a, ctx);
    } catch (e) {
      const message = e && e.message ? e.message : String(e);
      if (typeof ctx.logger === "function") ctx.logger(`${caller} failed: ${message}`);
      return `COVER LETTER SKILL - ERROR: ${message}. Nothing was generated.`;
    }
  },
};
