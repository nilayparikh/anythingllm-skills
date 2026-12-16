// write-cover-letter — AnythingLLM custom agent skill
// Asks the user targeted clarification questions wherever the resume, job
// description or fit assessment leave gaps (missing evidence, partial matches,
// gap plans, missing company/role/name) before any drafting starts. Once the
// answers are supplied, generates and reviews a 420-560 word cover letter that
// opens directly with "Dear Hiring Team," (no name, contact, address or
// headline header), curates a long CV, states what the role is asking,
// separates direct matches from partial matches, and names the gaps with only
// the plan the candidate confirmed.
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
const PLAN_SIGNAL = /\b(?:plan(?:ning)? to|working (?:towards|toward)|currently (?:completing|studying|building|enrolled|taking|doing|learning|pursuing|preparing for|registered|signed up)|my next step|(?:am|i'm) (?:currently )?(?:taking|completing|studying|building|enrolled in|registered (?:for|in)|signed up for|starting|beginning|pursuing|preparing for|learning)|(?:taking|completing|doing|starting) (?:a|an|the) [^.]{0,40}\b(?:course|certification|programme|program|degree|workshop|training)|hands-on project|side project|mentor(?:ship)?|learning path|shadowing|rotation|practical project)\b/i;
const NO_GAP = /\b(?:no|without) (?:material )?(?:gaps?|unmet requirements?|requirements? unmet)\b(?!\s+between)|\b(?:100%\s*(?:match|fit)|all (?:the )?(?:requirements?|must[- ]haves?) (?:are )?met)\b/i;
// The candidate explicitly told us there is no current plan. The letter may
// then name the gap without inventing one.
const DECLINED_PLAN = /\b(?:no\s+(?:current\s+|concrete\s+|definite\s+)?plan\b|nothing\s+(?:in\s+progress|in\s+place|planned|yet)\b|not\s+currently\s+(?:studying|taking|completing|working\s+towards?|building|enrolled|learning)\b|none\s+yet\b|have\s+no\s+plan\b|(?:do not|don't|does not|doesn't)\s+have\s+(?:a|any)\s+(?:current\s+|concrete\s+|definite\s+)?plan\b|not\s+planning\s+(?:any|a|to)\b)/i;

const BANNED_SALUTATION = /to whom it may concern|dear sir|dear madam|dear sir or madam/i;
const UNIVERSAL_SALUTATION = /^Dear Hiring Team,?$/i;

const MIN_WORDS = 420;
const MAX_WORDS = 560;

// ---------------------------------------------------------------- primitives

function asText(value) {
  return String(value == null ? "" : value).replace(/\r\n?/g, "\n").trim();
}

// Neutralise delimiter lines supplied by the user so pasted text cannot forge
// a second envelope around the prompt.
function safeInput(value) {
  return asText(value).replace(/^\s*---\s*(?:RESUME|JOB DESCRIPTION|ASSESSMENT|DRAFT|CLARIFICATIONS|PROMPT|CROSS-SECTION)\s+(?:START|END)\s*---\s*$/gim, "[delimiter removed]");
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

// ------------------------------------------------------------------- candidate

function candidateName(args, setup) {
  const src = args || {};
  const env = setup || {};
  return oneLine(src.candidateName, 120) || oneLine(env.CANDIDATE_NAME, 120);
}

// ------------------------------------------------------------ clarification

const HEADING_MUST = /^(?:must[- ]haves?|requirements?|required(?: qualifications?| skills?)?|qualifications?|what (?:you(?:'| wi)ll need|we(?:'re| are) looking for)|essential(?: requirements)?|minimum(?: requirements?| qualifications?)?|you have|who you are|about you|your profile|experience(?: required)?|skills?(?: and| &)? experience)\b/i;
const HEADING_NICE = /^(?:nice[- ]to[- ]haves?|preferred(?: qualifications)?|bonus(?: points)?|desirable|good to have|advantage(?:ous)?|plus(?:es)?)\b/i;
const HEADING_STOP = /^(?:role summary|key responsibilities|responsibilities|what you(?:'| wi)ll do|the role|in this role|day[- ]to[- ]day|benefits?|perks?|benefits and package|compensation|salary|pay|location|work mode|employment type|job type|contract type|seniority|posted|closes|closing date|deadline|department|reporting to|start date|about(?: (?:us|the (?:company|team|role)))?|why (?:join|work)|how to apply|hiring process|tools mentioned|skills and technologies|technical stack|tech stack|missing information|full job description|extraction notes|source|equal opportunity|our (?:mission|values))\b/i;
const REQUIREMENT_CUE = /\b(?:must|required|requirements?|experience|proficien\w*|knowledge|familiar\w*|ability|skills?|expertise|background|degree|years?|hands[- ]on|track record|understanding|working with|competenc\w*|certif\w*)\b/i;
const NON_REQUIREMENT = /\b(?:days? (?:holiday|annual leave|pto)|pension|private (?:health|medical)|health(?:care| insurance)|dental|vision|life insurance|bonus (?:scheme|pay|package|potential)|equity|stock options|cycle to work|season ticket|gym|wellness|to apply|apply (?:now|via|at|through)|email your|send your|contact us|equal opportunity|reasonable adjustments|visa sponsorship is not)\b/i;

// Compact term taxonomy (same labels and adjacency groups as assess-job-fit).
// It only feeds the clarification questions; it never adds facts to the letter.
const CLARIFY_SKILLS = [
  ["Kubernetes", /\b(?:kubernetes|k8s|eks|aks|gke|openshift)\b/i, "containers"],
  ["Docker", /\bdocker\b|\bcontainer(?:s|ized)?\b/i, "containers"],
  ["AWS", /\baws\b|\bamazon web services\b/i, "cloud"],
  ["Azure", /\bazure\b/i, "cloud"],
  ["GCP", /\bgcp\b|\bgoogle cloud\b/i, "cloud"],
  ["Terraform", /\bterraform\b/i, "iac"],
  ["OpenTofu", /\bopentofu\b/i, "iac"],
  ["Pulumi", /\bpulumi\b/i, "iac"],
  ["CloudFormation", /\bcloudformation\b/i, "iac"],
  ["Ansible", /\bansible\b/i, "iac"],
  ["CI/CD", /\bci\/cd\b|\bcontinuous (?:integration|delivery|deployment)\b/i, "cicd"],
  ["GitOps", /\bgitops\b/i, "cicd"],
  ["Jenkins", /\bjenkins\b/i, "cicd"],
  ["GitHub Actions", /\bgithub actions\b/i, "cicd"],
  ["GitLab CI", /\bgitlab ci\b/i, "cicd"],
  ["Argo CD", /\bargo ?cd\b/i, "cicd"],
  ["Observability", /\bobservability\b|\bmonitoring\b|\btelemetry\b/i, "observability"],
  ["Prometheus", /\bprometheus\b/i, "observability"],
  ["Grafana", /\bgrafana\b/i, "observability"],
  ["Datadog", /\bdatadog\b/i, "observability"],
  ["OpenTelemetry", /\bopentelemetry\b|\botel\b/i, "observability"],
  ["Kafka", /\bkafka\b/i, "data"],
  ["Spark", /\bspark\b/i, "data"],
  ["Airflow", /\bairflow\b/i, "data"],
  ["dbt", /\bdbt\b/i, "data"],
  ["Snowflake", /\bsnowflake\b/i, "data"],
  ["PostgreSQL", /\bpostgres(?:ql)?\b/i, "data"],
  ["SQL", /\bsql\b/i, "data"],
  ["MongoDB", /\bmongodb\b/i, "data"],
  ["Redis", /\bredis\b/i, "data"],
  ["Python", /\bpython\b/i, "language"],
  ["JavaScript", /\bjavascript\b/i, "language"],
  ["TypeScript", /\btypescript\b/i, "language"],
  ["Java", /\bjava\b/i, "language"],
  ["C#", /c#|\bcsharp\b/i, "language"],
  ["Rust", /\brust\b/i, "language"],
  ["Ruby", /\bruby\b/i, "language"],
  ["React", /\breact(?:\.js)?\b/i, "frontend"],
  ["Next.js", /\bnext\.?js\b/i, "frontend"],
  ["Vue", /\bvue(?:\.js)?\b/i, "frontend"],
  ["Angular", /\bangular\b/i, "frontend"],
  ["Node.js", /\bnode(?:\.js)?\b/i, "backend"],
  ["Django", /\bdjango\b/i, "backend"],
  ["Spring", /\bspring\b/i, "backend"],
  [".NET", /(?:\bASP\.NET\b|(?:^|[\s(])\.net\b)/i, "backend"],
  ["REST APIs", /\brest(?:ful)? apis?\b|\bapis?\b/i, "api"],
  ["GraphQL", /\bgraphql\b/i, "api"],
  ["gRPC", /\bgrpc\b/i, "api"],
  ["Microservices", /\bmicroservices?\b/i, "architecture"],
  ["Event-driven architecture", /\bevent[- ]driven\b/i, "architecture"],
  ["Multi-tenant", /\bmulti[- ]tenant\b/i, "architecture"],
  ["FinOps", /\bfinops\b/i, "cost"],
  ["Cost optimization", /\bcost opti[sz]ation\b|\bcloud (?:cost|spend)\b|\binfrastructure spend\b|\bbudget\b/i, "cost"],
  ["Security", /\bsecurity\b|\bsecure\b/i, "security"],
  ["IAM", /\biam\b|\bidentity and access\b/i, "security"],
  ["OAuth", /\boauth\b|\bsso\b|\bsaml\b/i, "security"],
  ["SOC 2", /\bsoc ?2\b/i, "security"],
  ["ISO 27001", /\biso ?27001\b/i, "security"],
  ["Penetration testing", /\bpen(?:etration)? test/i, "security"],
  ["Machine learning", /\bmachine learning\b|\bml\b/i, "ml"],
  ["LLM", /\bllms?\b|\blarge language models?\b|\bgenerative ai\b|\bgenai\b/i, "ml"],
  ["PyTorch", /\bpytorch\b/i, "ml"],
  ["TensorFlow", /\btensorflow\b/i, "ml"],
  ["Data engineering", /\bdata engineering\b|\bdata pipelines?\b|\betl\b|\belt\b/i, "data-eng"],
  ["Analytics", /\banalytics\b|\bbusiness intelligence\b/i, "analytics"],
  ["Product strategy", /\bproduct strategy\b|\bproduct roadmap\b/i, "product"],
  ["Roadmapping", /\broadmaps?\b/i, "product"],
  ["Stakeholder management", /\bstakeholders?\b/i, "leadership"],
  ["Mentoring", /\bmentor(?:ing|ed|s)?\b/i, "leadership"],
  ["Team management", /\b(?:manage|managing|managed|lead|leading|led) (?:a )?(?:team|engineers|architects|developers)\b|\bpeople management\b/i, "leadership"],
  ["Hiring", /\bhiring\b|\brecruit(?:ing|ment)?\b/i, "leadership"],
  ["Cross-functional", /\bcross[- ]functional\b/i, "leadership"],
  ["Communication", /\bcommunication\b|\bwritten and verbal\b/i, "soft"],
  ["Problem solving", /\bproblem[- ]solving\b|\banalytical\b/i, "soft"],
  ["Degree", /\b(?:bachelor|master|phd|doctorate|degree)\b/i, "education"],
  ["English", /\benglish\b/i, "language"],
];

const CLARIFY_GROUPS = new Map();
for (const [skillName, , group] of CLARIFY_SKILLS) {
  if (!CLARIFY_GROUPS.has(group)) CLARIFY_GROUPS.set(group, []);
  CLARIFY_GROUPS.get(group).push(skillName);
}

const ROLE_HINT =
  /\b(?:engineer|engineering|architect|developer|programmer|manager|director|lead|principal|staff|senior|junior|analyst|designer|scientist|researcher|consultant|specialist|officer|administrator|coordinator|executive|president|head|vp|chief|intern|associate|assistant|writer|editor|producer|marketer|recruiter|accountant|lawyer|nurse|teacher|technician|supervisor|owner|founder|operator|planner|strategist|auditor|controller)\b/i;

function clarificationsText(args) {
  const src = args || {};
  return asText(src.clarifications != null ? src.clarifications : src.answers != null ? src.answers : src.clarification);
}

function hasClarifications(args) {
  const text = clarificationsText(args);
  return text.length > 0 && isMeaningful(text, 1);
}

function cleanHeadingLine(line) {
  return oneLine(line, 400)
    .replace(/<[^>]{0,200}>/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s#>*•·▪◦●\-–—]+/, "")
    .trim();
}

function headingKind(line) {
  const text = oneLine(line, 120).replace(/^#+\s*/, "").replace(/\*+/g, "").replace(/:$/, "").trim();
  if (!text || text.split(/\s+/).length > 6) return "";
  if (/\d/.test(text) || /[.!?]$/.test(text)) return "";
  if (/\b(?:strong|proven|hands[- ]on|excellent|ability to|experience (?:with|in)|knowledge of|familiar(?:ity)? with|proficien\w*|years?)\b/i.test(text)) return "";
  if (HEADING_NICE.test(text)) return "nice";
  if (HEADING_MUST.test(text)) return "must";
  if (HEADING_STOP.test(text)) return "stop";
  return "";
}

function splitInlineList(text) {
  const out = [];
  for (const chunk of asText(text).split(/[;•]/)) {
    const parts = chunk.split(/,\s*(?:and\s+)?(?=[A-Z0-9])/);
    if (parts.length >= 3 || (parts.length === 2 && parts.every((p) => p.trim().length >= 8))) out.push(...parts);
    else out.push(chunk);
  }
  return out;
}

function extractJdRequirements(jd) {
  const seen = new Set();
  const out = [];
  let section = "";
  const add = (raw, kind, inline) => {
    if (out.length >= 40) return;
    const text = oneLine(raw, 300).replace(/^[-–—:;,\s]+/, "").replace(/[.;,\s]+$/, "").trim();
    if (text.length < 3) return;
    const pieces = inline ? splitInlineList(text) : [text];
    for (const piece of pieces) {
      const clean = piece.replace(/^[-–—:;,\s]+/, "").replace(/[.;,\s]+$/, "").trim();
      if (clean.length < 3 || clean.length > 240) continue;
      if (/^(?:and|or|the|with|plus|etc|other)$/i.test(clean)) continue;
      const key = clean.toLowerCase().replace(/\s+/g, " ");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ text: clean, kind });
    }
  };

  for (const raw of asText(jd).split("\n")) {
    const line = cleanHeadingLine(raw);
    if (!line) continue;
    const inline = line.match(/^([A-Za-z][A-Za-z /&'()-]{2,60}):\s*(.+)$/);
    if (inline) {
      const kind = headingKind(inline[1]);
      if (kind === "must" || kind === "nice") {
        section = kind;
        add(inline[2], kind, true);
        continue;
      }
      if (kind === "stop") {
        section = "stop";
        continue;
      }
    }
    const heading = headingKind(line);
    if (heading) {
      section = heading;
      continue;
    }
    if (/^(?:responsibilities|what you(?:'| wi)ll do|the role|in this role|day[- ]to[- ]day|we offer|we provide|benefits include|perks include|you(?:'| wi)ll get)\b/i.test(line) ||
        /^(?:you will|you'll|you would)\s+(?!need\b|require\b|have\b|bring\b)/i.test(line)) {
      section = "stop";
      continue;
    }
    if (section === "stop") continue;
    if (NON_REQUIREMENT.test(line)) {
      section = "stop";
      continue;
    }
    if (section === "must" || section === "nice") {
      add(line, section, true);
      continue;
    }
    if (REQUIREMENT_CUE.test(line) || /^(?:you (?:have|bring|need)|we (?:need|require)|the ideal candidate)\b/i.test(line)) {
      const kind = /\b(?:nice[- ]to[- ]have|preferred|bonus|desirable|ideally|a plus|advantage(?:ous)?|good to have)\b/i.test(line) ? "nice" : "must";
      add(line, kind, false);
    }
  }
  const must = out.filter((item) => item.kind === "must");
  const nice = out.filter((item) => item.kind === "nice");
  return [...must, ...nice].slice(0, 30);
}

function cleanRole(value) {
  return oneLine(value, 100)
    .replace(/^we(?:'re| are) (?:hiring|looking for|seeking) (?:a|an)?\s*/i, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/^[\s\-–—:]+/, "")
    .replace(/[\s\-–—|.,;:]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function cleanCompany(value) {
  return oneLine(value, 100)
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s*[.·]\s*(?:requirements?|responsibilities|about|the role|what you)\b.*$/i, " ")
    .replace(/\b(?:remote|hybrid|on[- ]?site|full[- ]time|part[- ]time|contract|permanent|temporary|internship)\b/gi, " ")
    .replace(/^[\s\-–—:]+/, "")
    .replace(/[\s\-–—|.,;:]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function roleCompanyFromJd(jd) {
  const lines = asText(jd).split("\n").map(cleanHeadingLine).filter(Boolean);
  let role = "";
  let company = "";

  for (const line of lines.slice(0, 12)) {
    let m = line.match(/^(?:job title|role|position|title)\s*[:\-–—]\s*(.{2,100})$/i);
    if (m && !role) role = cleanRole(m[1]);
    m = line.match(/^(?:company|employer|organisation|organization)\s*[:\-–—]\s*(.{2,100})$/i);
    if (m && !company) company = cleanCompany(m[1]);
    if (!role) {
      m = line.match(/^(.{2,90}?)\s+(?:at|@)\s+([A-Z][^,;|—–]{1,60})$/);
      if (m) {
        role = cleanRole(m[1]);
        company = cleanCompany(m[2]);
      }
    }
    if (!role) {
      let hiring = line.match(/^(?:we(?:'re| are)\s+)?(?:hiring|looking for|seeking)\s+(?:a|an)?\s*(.{2,80}?)(?:\s+to\s+|\s+who\s+|[,.;]|$)/i);
      if (hiring) {
        role = cleanRole(hiring[1]);
      } else {
        hiring = line.match(/^(.{2,60}?)\s+is hiring\s+(?:a|an)?\s*(.{2,80}?)(?:\s+(?:to|in|for|at)\s+|[,.;]|$)/i);
        if (hiring) {
          company = company || cleanCompany(hiring[1]);
          role = cleanRole(hiring[2]);
        }
      }
    }
    if (!role) {
      m = line.match(/^(.{2,90}?)\s+[—–|]\s+(.+)$/);
      if (m) {
        const left = cleanRole(m[1]);
        const right = cleanRole(m[2]);
        if (ROLE_HINT.test(right) && !ROLE_HINT.test(left)) {
          role = right;
          company = cleanCompany(m[1]);
        } else {
          role = left;
          company = cleanCompany(m[2]);
        }
      }
    }
    if (role && company) break;
  }

  if (!role) {
    const first = lines[0] || "";
    if (first.split(/\s+/).filter(Boolean).length <= 12 && !/[.!?]$/.test(first)) {
      role = cleanRole(first.split(/[—–|]/)[0]);
    }
  }
  return { role: role || "Not stated", company: company || "Not stated" };
}

function termRegex(term) {
  const found = CLARIFY_SKILLS.find(([label]) => label === term);
  return found ? found[1] : null;
}

function heuristicGaps(resume, jd) {
  const source = asText(resume);
  const reqs = extractJdRequirements(jd);
  const gaps = [];
  const partials = [];
  const seen = new Set();
  for (const req of reqs) {
    for (const [term, re, group] of CLARIFY_SKILLS) {
      if (!re.test(req.text)) continue;
      if (seen.has(term)) continue;
      seen.add(term);
      if (re.test(source)) continue;
      const sibling = (CLARIFY_GROUPS.get(group) || []).find((other) => {
        if (other === term) return false;
        const otherRe = termRegex(other);
        return otherRe ? otherRe.test(source) : false;
      });
      if (sibling) partials.push({ type: "partial", term, sibling, requirement: req.text, kind: req.kind });
      else gaps.push({ type: "gap", term, requirement: req.text, kind: req.kind });
    }
  }
  return { gaps, partials };
}

function clarificationRound(args, ctx) {
  const setup = (ctx && ctx.runtimeArgs) || {};
  const resume = asText(args.resume);
  const jd = asText(args.jobDescription);
  const assessment = asText(args.assessment);
  const questions = [];

  if (!candidateName(args, setup)) {
    questions.push("[Missing detail] What full name should appear in the sign-off and in the DOCX file name?");
  }

  const identity = roleCompanyFromJd(jd);
  if (identity.company === "Not stated") {
    questions.push("[Missing detail] What is the company name for this role? The job description does not state it.");
  }
  if (identity.role === "Not stated") {
    questions.push("[Missing detail] What is the exact role title? The job description does not state it clearly.");
  }

  const gaps = [];
  const partials = [];
  if (isMeaningful(assessment, 40)) {
    const reqs = assessmentRequirements(assessment);
    for (const term of reqs.gap) gaps.push({ type: "gap", term, requirement: term, kind: "assessment" });
    for (const term of reqs.partial) partials.push({ type: "partial", term, requirement: term, kind: "assessment" });
  } else {
    const scan = heuristicGaps(resume, jd);
    gaps.push(...scan.gaps);
    partials.push(...scan.partials);
  }

  const gapQuestion = (item) =>
    `[Gap] The role asks for "${item.term}"${item.kind === "nice" ? " (nice-to-have)" : ""}, and there is no evidence for it in the resume. Do you have direct experience with it that is not in the resume? What concrete current plan should the letter mention to close it — a course, certification, project, pairing or study path? Write "no plan" if you do not have one; the letter will not invent one.`;
  const partialQuestion = (item) =>
    `[Partial match] "${item.term}" is only partially evidenced${item.sibling ? ` (adjacent evidence: ${item.sibling})` : ""}. Have you used the missing part directly outside what the resume states? What concrete current plan, if any, should the letter mention to close it? Write "no plan" if you do not have one; the letter will not invent one.`;

  const mustGaps = gaps.filter((item) => item.kind !== "nice");
  const mustPartials = partials.filter((item) => item.kind !== "nice");
  const niceGaps = gaps.filter((item) => item.kind === "nice");
  const nicePartials = partials.filter((item) => item.kind === "nice");

  let asked = 0;
  for (const item of [...mustGaps, ...mustPartials, ...niceGaps, ...nicePartials]) {
    if (asked >= 5) break;
    questions.push(item.type === "gap" ? gapQuestion(item) : partialQuestion(item));
    asked += 1;
  }

  if (asked === 0) {
    questions.push(
      '[Thinnest area and plan] Which requirement is the thinnest part of your evidence for this role, and what concrete current plan should the letter mention — a course, certification, project, pairing or study path? Write "no plan" if you do not have one; the letter will not invent one.'
    );
  }

  return { questions, identity };
}

function buildClarificationRequest(round) {
  return [
    "COVER LETTER SKILL - CLARIFICATION NEEDED",
    "",
    "Do not write the letter yet and do not guess or invent any answer. Ask the user the questions below, wait for their answers, then call write-cover-letter again with the same resume, jobDescription and assessment plus `clarifications` containing their answers verbatim (numbered to match the questions).",
    "",
    "QUESTIONS FOR THE USER",
    ...round.questions.map((q, i) => `${i + 1}. ${q}`),
    "",
    "If the user declines to answer a gap question, pass that through verbatim (for example `clarifications: \"Terraform: no plan\"`). The letter will name the gap without inventing a plan.",
  ].join("\n");
}

// -------------------------------------------------------------- docx format

function docxSpec() {
  return [
    "# DOCX Production Spec — create a real Word document, not a markdown block",
    "The deliverable is a `.docx` file. Do not return the cover letter as a markdown block, code fence, table or chat message, and do not paste the full letter into the chat.",
    "After drafting and self-checking the letter silently, call the AnythingLLM `create-docx-file` tool exactly once with:",
    "- `filename`: `Firstname-Lastname-Cover-Letter-<Company>.docx` — replace spaces with hyphens and strip punctuation from the company name. If the candidate name is missing from `candidateName` and the clarifications, use `Cover-Letter-<Company>.docx`; if the company is missing, use `Firstname-Lastname-Cover-Letter.docx`.",
    "- `title`: `Cover Letter — <Role> at <Company>`. If the company is not stated, use `Cover Letter — <Role>`; if the role is not stated, use `Cover Letter`.",
    "- `author`: the candidate's full name from `candidateName` or the clarifications. Omit `author` if no name was supplied; never invent one.",
    "- `content`: the finished letter as plain text, with markdown bold only on the direct-match, partial-match and gap bullet lead-ins. Keep every line break. The first line must be `Dear Hiring Team,` — no name, contact block, address block, headline, date or section headings, and no `#` headings, code fences, tables or images.",
    "- `theme`: `neutral`.",
    "- `margins`: `narrow` — the built-in presets do not expose 0.7in sides; `narrow` (0.5in) is the closest preset and keeps a 500-word letter on one page.",
    "- `includeTitlePage`: `false` — a cover letter must not have a title page.",
    "If `create-docx-file` is not available, do not dump the letter as markdown. Tell the user to enable **Document Generation** in **Settings → Agent Skills**, then create the file. Return plain text only when the user explicitly asks for an email body or a plain-text letter.",
    "After the tool succeeds, reply with one short confirmation: the file name and that it is ready to download. Do not repeat the letter.",
    "",
    "## Manual Google Sans production (only when building the file yourself)",
    "Use this specification when you are creating the .docx manually in Google Docs or Word instead of using `create-docx-file`. The built-in tool uses its own font (Calibri), standard margin presets and a small running footer; use the manual path when exact Google Sans, 0.7in margins and zero footer matter.",
    "- Page size and margins: identical to the CV (A4 or US Letter; 0.6-0.7in top/bottom, 0.7in left/right).",
    "- Font: Google Sans everywhere. Body 11pt, including the salutation, sign-off and the candidate's name. There is no name heading or contact block.",
    "- Opening: the first line is `Dear Hiring Team,`. Do not add a name, contact block, address block, headline, date or `To:`/`Re:`/`Subject:`/`Attn:` line before it.",
    "- Body: single spacing (1.08-1.15), 6-8pt after each paragraph, no first-line indent, ragged right (never justified).",
    "- Bold: only the lead-in of the direct-match, partial-match and gap bullets (`Requirement:`), not whole sentences.",
    "- No section headings such as MATCHES, GAPS or PARTIAL. The sequence is carried by paragraphs and bullets, not a report layout.",
    "- Layout: no letterhead graphics, tables, text boxes, columns, images, headers or footers.",
    "- File name: `Firstname-Lastname-Cover-Letter-<Company>.docx`.",
    "- Google Sans is a Google Workspace font, not a free download. Build in Google Docs and use File > Download > Microsoft Word (.docx), or install Google Sans locally and enable File > Options > Save > Embed fonts in the file. If the font is missing, Word substitutes it and the layout shifts.",
    "- The letter must look like a sibling of the CV: same font, same margins, same English variety.",
  ].join("\n");
}

function promptDocxSpec() {
  return [
    "# DOCX Production Spec — create a real Word document, not a markdown block",
    "The default deliverable is a `.docx` file. If the client prompt explicitly asks for plain text, an email body, JSON or markdown instead, follow the client prompt and return that format. Otherwise do not return the letter as a markdown block, code fence, table or chat message, and do not paste the full letter into the chat.",
    "After drafting and self-checking the letter silently, call the AnythingLLM `create-docx-file` tool exactly once with:",
    "- `filename`: `Firstname-Lastname-Cover-Letter-<Company>.docx` — replace spaces with hyphens and strip punctuation from the company name. If the candidate name is missing, use `Cover-Letter-<Company>.docx`; if the company is missing, use `Firstname-Lastname-Cover-Letter.docx`.",
    "- `title`: `Cover Letter — <Role> at <Company>`. If the company is not stated, use `Cover Letter — <Role>`; if the role is not stated, use `Cover Letter`.",
    "- `author`: the candidate's full name from the client prompt, `candidateName` or the resume. Omit `author` if no name was supplied; never invent one.",
    "- `content`: the finished letter as plain text, following the client prompt's template exactly: resolved salutation, required headings, bullets, paragraphs, sign-off, candidate name and the resolved contact footer lines. Markdown bold may be used only where the client prompt's template shows bold headings or bullet lead-ins. Keep every line break. No `#` headings, code fences, tables or images unless the client prompt explicitly asks for them.",
    "- `theme`: `neutral`.",
    "- `margins`: `narrow`.",
    "- `includeTitlePage`: `false` — a cover letter must not have a title page.",
    "If `create-docx-file` is not available, do not dump the letter as markdown unless the client prompt asks for plain text. Tell the user to enable **Document Generation** in **Settings → Agent Skills**, then create the file.",
    "After the tool succeeds, reply with one short confirmation: the file name and that it is ready to download. Do not repeat the letter.",
    "",
    "## Manual production (only when building the file yourself)",
    "Follow the client prompt's formatting exactly: same headings, bold labels, bullets, paragraph order and contact footer. No extra letterhead, graphics, tables, text boxes, columns, images, headers or footers beyond what the client prompt specifies. Use the CV's font, margins and English variety unless the client prompt asks otherwise. File name: `Firstname-Lastname-Cover-Letter-<Company>.docx`.",
  ].join("\n");
}

// -------------------------------------------------------------------- brief

function buildBrief(args, ctx) {
  const setup = (ctx && ctx.runtimeArgs) || {};
  const resume = asText(args.resume);
  const jd = asText(args.jobDescription);
  const assessment = asText(args.assessment);
  const hasAssessment = isMeaningful(assessment, 40);
  const clarifications = clarificationsText(args);
  const name = candidateName(args, setup);
  const round = clarificationRound(args, ctx);

  const metricLines = [...numberTokens(resume)].slice(0, 10).map(([, snippet]) => `- ${snippet}`);
  const clarificationNumbers = [...numberTokens(clarifications)].slice(0, 10).map(([, snippet]) => `- ${snippet}`);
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
    "Five moves, in this order: (1) frame the long career and explain the selection; (2) show that you understand what the role is asking; (3) prove the direct matches; (4) explain the partial matches; (5) name the gaps and the plan to close them, using only the candidate's clarified answers.",
    "",
    "# Opening and Salutation (no letterhead)",
    "Start the letter directly with `Dear Hiring Team,` as the very first line. Do not add the candidate's name, a contact block, an address block, a headline, a date, a `To:`/`Re:`/`Subject:`/`Attn:` label or any other header before the salutation.",
    "Always use exactly `Dear Hiring Team,` — never a named person, a function or a made-up recipient.",
    "Do not put the candidate's name, email, phone, address, LinkedIn, GitHub, website or a headline anywhere in the letter except the full name in the sign-off.",
    "Name the role and company in the opening sentence, using the role title and company from the JD or the candidate's clarifications.",
    "",
    "# Sign-off",
    name
      ? `Sign off with \`Sincerely,\` on its own line, then the candidate's full name on its own line: ${name}.`
      : "Sign off with `Sincerely,` on its own line, then the candidate's full name on its own line, taken from the candidate's clarifications. Never invent a name.",
    "",
    "# Candidate Clarifications (authoritative; collected from the user before writing)",
    "Treat these answers as true candidate-supplied facts. Use them to resolve the gap and partial-match questions listed below. Numbers from the clarifications may be cited when the candidate supplied them. Never invent a plan, course, certification, project, tool, employer or experience beyond what is in the resume or these clarifications. If a question was left unanswered — or your own analysis finds a material gap or fact the questions did not cover — do not guess it: name the gap plainly where relevant, omit the plan and do not claim the missing experience.",
    "",
    "Questions asked:",
    ...round.questions.map((q, i) => `${i + 1}. ${q}`),
    "",
    "Candidate's answers:",
    "--- CLARIFICATIONS START ---",
    safeInput(clarifications) || "(no answers supplied)",
    "--- CLARIFICATIONS END ---",
    "",
    "# Silent Requirement Map (analysis only — never output this section)",
    "Before writing, map every must-have and every important nice-to-have from the JD (or the supplied fit assessment) into three groups:",
    "- MATCH — direct resume evidence, or direct experience the candidate confirmed in the clarifications. Use it in the direct-match section.",
    "- PARTIAL — no direct tool match, but a credible adjacent tool, discipline or scope exists. Name the difference and the shared principle in the partial-match section.",
    "- GAP — no evidence in the resume or clarifications. Name it plainly in the gap section, then give only the concrete plan the candidate supplied in the clarifications.",
    "When a fit assessment is supplied, its statuses are authoritative: MET → MATCH, PARTIAL → PARTIAL, GAP/UNVERIFIED → GAP unless the resume or the candidate's clarifications contain direct evidence the assessment missed.",
    "If a combined requirement contains one proven part and one missing tool (for example FinOps proven, Terraform missing), split it: use the proven part in the partial-match section and name the missing tool in the gap section.",
    "Do not hide a gap, do not invent one, and do not upgrade a partial match to a direct match unless the candidate's clarification explicitly confirms direct experience. Never claim current capability in a gap area.",
    "",
    `# Structure (${MIN_WORDS}-${MAX_WORDS} total; the salutation and sign-off add about 6 words)`,
    "1. Opening / career frame (3-4 sentences, 80-95 words): name the role and company. Then state that the CV spans 20+ years (use the actual figure only when the resume states it) and that this letter is deliberately selective: it focuses on the experience that maps most directly to this role's scope. Make this a strength, not an apology. Never use `bloated`, `bloat`, `too long` or `overqualified`.",
    longCareer
      ? "   This framing is mandatory: the resume shows 15+ years."
      : "   The resume shows fewer than 15 years; use a normal opening without long-career framing.",
    "2. Role understanding (2-3 sentences, 60-80 words): say what the role is asking for in your own words — the mandate, scope and what success looks like. Do not copy JD sentences. Do not invent company problems, projects or strategy.",
    "3. Direct matches (3-4 bold bullets, 125-165 words): each `- **JD requirement:** direct resume proof` in 1-2 sentences of 35-50 words. Use only resume facts with a metric or named scope, plus any direct experience the candidate confirmed in the clarifications.",
    "4. Partial matches (1-3 bold bullets, 65-95 words): each `- **JD requirement:** the adjacent tool or experience, then the shared principle`. Name the tool difference honestly; do not imply the exact tool was used unless the clarifications confirm direct experience.",
    "5. Gaps and plan (1-2 bold bullets or a short paragraph, 65-85 words): name the requirement where direct evidence is thinnest (even if it is a nice-to-have), then give ONLY the concrete plan supplied in the candidate's clarifications: a course, certification, project, pairing or study path. Use the candidate's own facts. Do not invent a plan. If the clarifications say there is no plan, name the gap plainly and stop. Do not apologize, do not use `fast learner`, and do not claim the gap is already closed.",
    "6. Close (2 sentences, 25-35 words): direct interest in discussing the role. No begging, no repetition of the opening.",
    "No section headings such as `MATCHES`, `PARTIAL` or `GAPS`; the sequence is carried by paragraphs and bullets.",
    "",
    "# Hard Rules",
    "- Zero fabrication: only facts, employers, dates, tools and numbers present in the resume or supplied in the candidate's clarifications. If a metric is missing, describe scope without inventing one. Never invent a company, title, credential, plan or relationship.",
    "- NO COMPANY-DIRECTED SPECULATION: do not write what the candidate `would bring`, `will do` or would do `in the first month`, `in 30-60-90 days` or `from day one`. Never claim or guess the company's internal problems, projects, structure or strategy; those may only appear if the JD states them. Never advise the hiring manager.",
    "- NEVER INVENT A GAP PLAN: the gap section uses only the course, certification, project, pairing or study path the candidate supplied in `clarifications`. A personal development plan is allowed only when the candidate confirmed it; never fabricate one from the gap itself or from generic examples.",
    "- NO APOLOGETIC FRAMING: do not write `although I haven't…`, `I have no experience`, `fast learner`, `willing to learn`, `not a direct match`, `please give me a chance` or `I know I am not…`. Name a gap once, then move to the plan (or stop if there is no plan).",
    "- NEVER HIDE A GAP: the gap section is mandatory. A letter that says `no gaps`, `all requirements met` or `100% match` fails review. If the thinnest area is a nice-to-have, say so and give the clarified plan, if any.",
    "- Attribution test: every sentence must point at a resume fact, a clarified fact, a JD requirement or the clarified gap plan. If it cannot, delete it.",
    "- Banned phrases: `keen interest`, `passionate`, `self-starter`, `hit the ground running`, `great fit`, `perfect fit`, `proven track record`, `team player`, `results-driven`, `thought leader`, `go-getter`, `seasoned professional`, `excellent communication skills`, `wealth of experience`, `synergy`, `dynamic` (as a self-description), `to whom it may concern`.",
    "- Plain text only: no tables, graphics, emoji or hashtags. `**` is allowed only on the direct-match, partial-match and gap bullet lead-ins.",
    "- No sentence longer than 30 words. Vary sentence openings.",
    "- Sign off with `Sincerely,` and the candidate's full name on its own line.",
    "- Language: match the resume's English variety. If the resume is mixed or neutral, use US English. Do not convert to another variety unless the user explicitly asks for it.",
    "",
    "# Deterministic Hints (verify, never quote blindly)",
    "- Quantified outcomes in the resume (the only resume numbers permitted in the letter):",
    metricLines.length ? metricLines.join("\n") : "- none found — do not invent any",
    "- Numbers supplied in the candidate's clarifications (permitted in addition to resume numbers):",
    clarificationNumbers.length ? clarificationNumbers.join("\n") : "- none supplied",
    "",
    "# Inputs",
    "## Resume (primary source of facts)",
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
      : "(not supplied — build the requirement map yourself from the JD, resume and candidate clarifications)",
    "--- ASSESSMENT END ---",
    "",
    "# Final Self-Check Before Returning (silent)",
    ...[
      `Word count is inside ${MIN_WORDS}-${MAX_WORDS}.`,
      "The letter starts directly with `Dear Hiring Team,` as its first line; no name, contact block, address block, headline, date or other header precedes it.",
      "The first paragraph contains the long-career curation frame when the resume shows 15+ years.",
      "The second paragraph paraphrases what the role is asking in your own words.",
      "The direct-match bullets are proven resume facts or clarified candidate facts, not inferences.",
      "The partial-match bullets name the tool difference and the shared principle.",
      "The gap section names at least one gap and uses only a plan the candidate supplied in the clarifications; no plan was invented.",
      "Sign-off `Sincerely,` and the candidate's full name are present.",
      "Every number appears in the resume or the candidate's clarifications.",
      "No banned phrase, no company promise, no apology, no invented company fact, no invented gap plan and no no-gap claim.",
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

function buildDefaultReview(args, ctx) {
  const setup = (ctx && ctx.runtimeArgs) || {};
  const draft = asText(args.draft);
  const resume = asText(args.resume);
  const assessment = asText(args.assessment);
  const clarifications = clarificationsText(args);
  const name = candidateName(args, setup);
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
  const declinedPlan = DECLINED_PLAN.test(clarifications);
  if (noGap) {
    add(
      "FAIL",
      "Gaps and plan",
      "the letter claims no gaps or all requirements met",
      "Name the requirement where direct evidence is thinnest, even if it is a nice-to-have, then give the concrete current plan the candidate confirmed. Never write `no gaps` or `100% match`."
    );
  } else if (!gapMention) {
    add(
      "FAIL",
      "Gaps and plan",
      "no gap named",
      "Add a short gap section: name one or two requirements where direct evidence is thinnest, then give the concrete plan the candidate supplied in the clarifications (course, certification, project, pairing or study path)."
    );
  } else if (!gapPlan && declinedPlan) {
    add("PASS", "Gaps and plan", "gap named; the clarifications say there is no current plan, so none was invented");
  } else if (!gapPlan) {
    const gapSentence = firstSentenceMatching(draft, GAP_SIGNAL);
    add(
      "FAIL",
      "Gaps and plan",
      gapSentence ? `gap named without a concrete plan: "${gapSentence}"` : "gap named without a concrete plan",
      "Keep the gap, then add a concrete current plan from the candidate's clarifications within the next two sentences: a course, certification, project, pairing or study path. If the candidate has no plan, ask them first; never invent one and do not call yourself a fast learner."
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

  const draftLines = asText(draft).split("\n").map((line) => line.trim());
  const salutationPattern = /^(?:Dear\b|To Whom It May Concern\b|Hi\b|Hello\b|Hey\b)/i;
  const salutationIdx = draftLines.findIndex((line) => salutationPattern.test(line));
  const firstNonEmptyIdx = draftLines.findIndex((line) => line.length > 0);
  const headerLines = salutationIdx > 0 ? draftLines.slice(0, salutationIdx).filter(Boolean) : [];
  const firstLine = firstNonEmptyIdx >= 0 ? draftLines[firstNonEmptyIdx] : "";
  const firstIsSalutation = salutationIdx >= 0 && firstNonEmptyIdx === salutationIdx;
  add(
    firstIsSalutation ? "PASS" : "FAIL",
    "Opening",
    firstIsSalutation
      ? "letter starts directly with the salutation; no name, contact, address, headline or date header"
      : headerLines.length
        ? `header text found before the salutation: "${oneLine(headerLines.slice(0, 3).join(" / "), 160)}"`
        : "no salutation line found",
    firstIsSalutation
      ? null
      : "Delete the name/contact/address/headline/date header and start the letter directly with `Dear Hiring Team,` as the first line."
  );

  const salutationLine = firstIsSalutation ? firstLine : "";
  if (!salutationLine) {
    const found = findSalutation(draft);
    add(
      "FAIL",
      "Salutation",
      found ? `"${found}" is not on the first line` : "not found",
      "Start the letter directly with `Dear Hiring Team,` on its own line, with nothing before it."
    );
  } else if (!UNIVERSAL_SALUTATION.test(salutationLine)) {
    add(
      "FAIL",
      "Salutation",
      BANNED_SALUTATION.test(salutationLine)
        ? `"${salutationLine.replace(/,$/, "")}" is dated/impersonal`
        : `"${salutationLine.replace(/,$/, "")}" is not the universal salutation`,
      "Use exactly `Dear Hiring Team,`. Do not address a named person or a function; never use To whom it may concern or Dear Sir/Madam."
    );
  } else {
    add("PASS", "Salutation", `"${salutationLine.replace(/,$/, "")}"`);
  }

  const signoff = signoffName(draft);
  if (!hasSignoff(draft)) {
    add("FAIL", "Sign-off", "no standard closing line", "Add a standard closing such as `Sincerely,` or `Kind regards,` followed by the full name on its own line.");
  } else if (!signoff) {
    add("FAIL", "Sign-off", "sign-off has no name below it", "Add the candidate's full name directly below the sign-off.");
  } else if (name && signoff.toLowerCase() !== name.toLowerCase()) {
    add("FAIL", "Sign-off", `signed "${signoff}" but the candidate name is "${name}"`, "Make the signature match the candidate's name.");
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

  const computedYears = yearsExperience(resume);
  const extraNumberKeys = computedYears > 0 ? [`|${computedYears}|`] : [];
  const unsupported = unsupportedNumbers(draft, `${resume}\n${clarifications}`, extraNumberKeys);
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
        ? "every number, unit and currency in the draft appears in the resume or clarifications"
        : unsupported
            .slice(0, 5)
            .map((h) => h.snippet)
            .join(" | "),
      unsupported.length === 0
        ? null
        : "Replace each unsupported number with the exact figure from the resume or the candidate's clarifications, or remove it. Never round, rescale or change the unit."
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

// ------------------------------------------------- client prompt + cross-section
// The client prompt is an input, never hardcoded. The prompt supplies the
// format, template, tone and word range; the resume and JD supply every fact.
// The cross-section below makes the evidence mapping explicit before drafting.

function uniq(values) {
  return [...new Set(values.filter((value) => value !== "" && value != null))];
}

function escapeRe(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function promptText(args) {
  const src = args || {};
  const candidates = [src.prompt, src.clientPrompt, src.userPrompt, src.customPrompt, src.instructions, src.template, src.letterPrompt];
  const value = candidates.find((item) => asText(item).length > 0);
  return asText(value).slice(0, 60000);
}

function isPromptMode(args) {
  return isMeaningful(promptText(args), 20);
}

const IRREGULAR_STEMS = { built: "build", led: "lead", ran: "run", made: "make", took: "take", grew: "grow", drove: "drive", shipped: "ship", cut: "cut" };

function stem(word) {
  let w = String(word || "").toLowerCase();
  if (IRREGULAR_STEMS[w]) return IRREGULAR_STEMS[w];
  if (w.length > 6 && w.endsWith("ship")) return w.slice(0, -4);
  if (w.length > 5 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith("es")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s")) return w.slice(0, -1);
  return w;
}

function quoteLine(line) {
  return oneLine(String(line).replace(/^[-*•]\s+/, "").replace(/"/g, "'"), 220);
}

function shortText(text, max = 120) {
  return oneLine(text, max).replace(/[.;,\s]+$/, "");
}

function stripInlineCode(text) {
  return asText(text).replace(/`[^`\n]{0,300}`/g, " ");
}

function parseWordRange(prompt) {
  const text = stripInlineCode(prompt);
  let m = text.match(/\b(?:target(?:ing)?|around|about|approx(?:imately)?|roughly|length(?:\s+of)?|of)?\s*~?\s*(\d{2,4})\s*(?:[-–—]|to)\s*(\d{2,4})\s*words?\b/i);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    if (min >= 80 && max <= 1200 && max > min) return { min, max, raw: m[0].trim() };
  }
  m = text.match(/\b(?:under|less than|max(?:imum)?(?:\s+of)?|no more than|at most)\s*~?\s*(\d{2,4})\s*words?\b/i);
  if (m) {
    const max = Number(m[1]);
    if (max >= 80 && max <= 1200) return { min: Math.max(60, Math.round(max * 0.7)), max, raw: m[0].trim() };
  }
  m = text.match(/\b(?:at least|minimum(?:\s+of)?|min(?:imum)?|over|more than)\s*~?\s*(\d{2,4})\s*words?\b/i);
  if (m) {
    const min = Number(m[1]);
    if (min >= 80 && min <= 1200) return { min, max: Math.min(1500, Math.round(min * 1.35)), raw: m[0].trim() };
  }
  m = text.match(/\b(?:target(?:ing)?|around|about|approx(?:imately)?|roughly|~)\s*(\d{2,4})\s*words?\b/i);
  if (m) {
    const n = Number(m[1]);
    if (n >= 80 && n <= 1200) {
      const margin = Math.max(20, Math.round(n * 0.1));
      return { min: n - margin, max: n + margin, raw: m[0].trim() };
    }
  }
  return null;
}

const PROMPT_SALUTATION_LINE = /^\s*(?:[-*>]\s*)?(Dear\b[^\n]{0,140}|To Whom It May Concern[,:]?|Hi\b[^\n,]{1,80},?|Hello\b[^\n,]{1,80},?)\s*$/i;

function parseSalutationRaw(prompt) {
  const lines = stripInlineCode(prompt).split("\n");
  for (const raw of lines) {
    const line = raw.trim().replace(/^>\s*/, "");
    const m = line.match(PROMPT_SALUTATION_LINE);
    if (m) return oneLine(m[1].replace(/[,:]$/, ""), 140);
  }
  const stripped = stripInlineCode(prompt);
  let m = stripped.match(/\b(Dear\s+(?:\[[^\]\n]{1,100}\]|[A-Z][A-Za-z .'’-]{1,60}))\s*[,:]/);
  if (m) return oneLine(m[1], 140);
  m = stripped.match(/\b(Dear\s+[^.\n]{1,100}?)[,]\s*(?:\n|$)/);
  return m ? oneLine(m[1], 140) : "";
}

function resolvePromptSalutation(raw, identity, resumeInfo, clarifications) {
  const text = oneLine(raw, 140);
  if (!text) return { raw: "", resolved: "", source: "not stated in prompt" };
  const bracket = text.match(/\[([^\]\n]{1,120})\]/);
  if (!bracket) {
    const fixed = text.replace(/^dear\s+/i, "").replace(/[,:]$/, "").trim() || "Hiring Team";
    return { raw: text, resolved: `Dear ${fixed},`, source: "prompt salutation" };
  }
  const alternatives = bracket[1].split(/\s*[\/|]\s*|\s+or\s+/i).map((s) => s.trim()).filter(Boolean);
  const source = `${resumeInfo.name} ${resumeInfo.location} ${identity.company} ${identity.role} ${identity.location} ${asText(clarifications)}`.toLowerCase();
  let best = "";
  let bestScore = -Infinity;
  for (const alt of alternatives) {
    let score = 0;
    if (/\b(?:name|full name|recruiter name|manager name)\b/i.test(alt)) score -= 3;
    if (/\b(?:team|leadership|manager|management|hiring|talent|recruit(?:er|ment))\b/i.test(alt)) score += 2;
    if (source.includes(alt.toLowerCase())) score += 3;
    if (alt.length > 40) score -= 1;
    if (score > bestScore) {
      bestScore = score;
      best = alt;
    }
  }
  if (!best || /\bname\b/i.test(best)) best = "Hiring Team";
  return { raw: text, resolved: `Dear ${best},`, source: `prompt alternatives (${alternatives.join(" / ")})` };
}

function parsePromptSignoff(prompt) {
  const lines = stripInlineCode(prompt).split("\n").map((line) => line.trim());
  for (const line of lines) {
    const clean = line.replace(/^\*\*|\*\*$/g, "").replace(/^>\s*/, "").trim();
    if (SIGNOFF_LINE.test(clean)) return clean.replace(/,$/, "") + ",";
  }
  const m = stripInlineCode(prompt).match(/\b(?:sign off|close|closing|end|finish)\s+(?:with|using|:)?\s*[`"']?((?:sincerely|kind regards|best regards|warm regards|regards|yours sincerely|yours faithfully|yours truly|best wishes|many thanks)[a-z ]{0,20}?)(?=[,.\n]|$)/i);
  return m ? m[1].trim().replace(/,$/, "") + "," : "";
}

function extractTemplateHeadings(prompt) {
  const out = [];
  let inFence = false;
  for (const raw of asText(prompt).split("\n")) {
    const line = raw.trim();
    if (/^```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    let m = line.match(/^(?:\*\*|__)([^*_\n]{2,80}?)(?:\*\*|__)\s*:?\s*$/);
    if (!m) m = line.match(/^#{1,4}\s+([^#\n]{2,80})\s*$/);
    if (!m) continue;
    const heading = oneLine(m[1].replace(/:$/, ""), 80);
    if (!heading || heading.split(/\s+/).length > 10) continue;
    if (!out.some((h) => h.toLowerCase() === heading.toLowerCase())) out.push(heading);
  }
  return out.slice(0, 12);
}

function extractPromptPlaceholders(prompt) {
  let text = asText(prompt).replace(/`[^`\n]{0,300}`/g, " ");
  text = text.replace(/\[([^\[\]\n]{1,160})\]\([^)\n]{1,300}\)/g, " ");
  const seen = new Set();
  const out = [];
  const re = /\[([^\[\]\n]{1,180})\]/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const raw = oneLine(m[1], 180);
    if (!raw || /^(?:\.\.\.|…|x|X|\s+)$/.test(raw)) continue;
    const key = raw.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(raw);
  }
  return out;
}

const PLACEHOLDER_INSTRUCTION = /\b(?:synthesi[sz]e|capture|map(?:ping)?|state|show(?:ing)?|write|explain|note|optional|concise|sentences?|bullet|lines?|tailor(?:ed)?|from the (?:jd|resume)|based on the (?:jd|resume)|e\.g\.|such as|if (?:the|a|you)|where (?:a|the)|open to|proof from|mapping .* (?:to|from)|priorities from|expectations from|aligned to)\b/i;

function promptPlaceholderKind(raw) {
  const p = raw.toLowerCase();
  if (PLACEHOLDER_INSTRUCTION.test(p) || raw.length > 90) return "instruction";
  if (/\b(?:exact\s+)?(?:role|job)\s*title\b|\bposition title\b|\brole from (?:the )?jd\b/i.test(raw)) return "role";
  if (/\bcompany\b|\bemployer\b|\borgani[sz]ation\b/i.test(raw)) return "company";
  if (/\bhiring manager\b|\bhiring team\b|\bleadership team\b/i.test(raw)) return "salutation";
  if (/\bcandidate(?:'s)? name\b|\bfull name\b|\byour name\b|\bapplicant name\b/i.test(raw)) return "candidate";
  if (/\bwork[- ]mode\b|\bhybrid\b|\bremote\b|\bon[- ]?site\b|\bworking pattern\b/i.test(raw)) return "workmode";
  if (/\bphone\b|\bmobile\b|\bemail\b|\be-mail\b|\bblog\b|\bportfolio\b|\bwebsite\b|\bgithub\b|\blinkedin\b|\burl\b/i.test(raw)) return "contact";
  if (/\blocation\b|\bcity\b|\btown\b|\bbased in\b|\bcommutable\b/i.test(raw)) return "location";
  if (/^[A-Z][A-Za-z.'’ -]{1,28}(?:\s*\/\s*[A-Z][A-Za-z.'’ -]{1,28})+$/.test(raw)) return "location";
  return "unknown";
}

function placeholderAlternatives(raw) {
  return raw.split(/\s*[\/|]\s*|\s+or\s+/i).map((s) => s.trim()).filter(Boolean);
}

function extractResumeName(resume) {
  const lines = asText(resume).split("\n").map((line) => cleanHeadingLine(line)).filter(Boolean).slice(0, 6);
  for (const line of lines) {
    if (/@|https?:\/\/|www\.|\+?\d[\d\s().-]{7,}/i.test(line)) continue;
    const first = line.split(/\s+[—–|]\s+|\s+-\s+|,\s+/)[0].trim();
    if (/^[A-Za-z][A-Za-z'’-]+(?:\s+[A-Za-z][A-Za-z'’-]+){1,3}$/.test(first) && first.split(/\s+/).length <= 4) return first;
  }
  return "";
}

function extractCandidateFromPrompt(prompt, signoff) {
  const stripped = stripInlineCode(prompt);
  if (signoff) {
    const lines = stripped.split("\n").map((l) => l.trim());
    const idx = lines.findIndex((l) => l.replace(/^\*\*|\*\*$/g, "").trim() === signoff);
    if (idx >= 0) {
      for (let i = idx + 1; i < Math.min(lines.length, idx + 6); i += 1) {
        const line = cleanHeadingLine(lines[i]);
        if (!line || /^\[[^\]]+\]$/.test(line) || /@|https?:\/\/|www\.|\+?\d[\d\s().-]{7,}/i.test(line)) continue;
        if (/^[A-Za-z][A-Za-z'’-]+(?:\s+[A-Za-z][A-Za-z'’-]+){1,3}$/.test(line)) return line;
      }
    }
  }
  const m = stripped.match(/\bfor\s+([A-Z][A-Za-z'’-]+(?:\s+[A-Z][A-Za-z'’-]+){1,3})\s+(?:applying|to join)\b/);
  if (m && !/^(?:The|This|A|An|Role|Job|Permanent|Senior|Junior|Staff|Lead|Principal)\b/.test(m[1])) return m[1];
  return "";
}

function extractClarifiedName(text) {
  const m = asText(text).match(/\b(?:my name is|full name\s*[:\-–—]|name\s*[:\-–—]|signed(?: as)?)\s+([A-Z][A-Za-z'’-]+(?:\s+[A-Z][A-Za-z'’-]+){1,3})\b/i);
  return m ? oneLine(m[1], 120) : "";
}

function extractContactDetails(text, firstLinesOnly = false) {
  const allLines = asText(text).split("\n").map((line) => line.trim()).filter(Boolean);
  const lines = firstLinesOnly ? allLines.slice(0, 12) : allLines;
  const emails = [];
  const phones = [];
  const urls = [];
  for (const line of lines) {
    const emailMatches = line.match(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi) || [];
    emails.push(...emailMatches);
    const noEmail = line.replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, " ");
    const phoneLine = /@|\+|\b(?:phone|mobile|tel|telephone|call|whatsapp)\b/i.test(line);
    if (phoneLine) {
      const candidates = noEmail.match(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/g) || [];
      for (const candidate of candidates) {
        const digits = candidate.replace(/\D/g, "");
        if (digits.length < 8 || digits.length > 15) continue;
        if (/^(?:19|20)\d{2}[\s.-]*(?:19|20)\d{2}$/.test(candidate.trim())) continue;
        phones.push(oneLine(candidate, 40));
      }
    }
    const urlMatches = noEmail.match(/(?:https?:\/\/|www\.)[^\s|,;)]+|(?<![@\w.-])(?:[a-z0-9][a-z0-9-]*\.)+(?:com|dev|io|net|org|ai|co(?:\.uk)?|uk|me|app|tech|blog|page|xyz)(?:\/[^\s|,;)]*)?/gi) || [];
    urls.push(...urlMatches.map((u) => oneLine(u.replace(/[.,;]+$/, ""), 160)));
  }
  const uniqEmails = uniq(emails);
  const uniqPhones = uniq(phones);
  const uniqUrls = uniq(urls);
  return {
    email: uniqEmails[0] || "",
    phone: uniqPhones[0] || "",
    linkedin: uniqUrls.find((u) => /linkedin\.com\//i.test(u)) || "",
    github: uniqUrls.find((u) => /github\.com\//i.test(u)) || "",
    portfolio: uniqUrls.find((u) => !/linkedin\.com\/|github\.com\//i.test(u)) || "",
    urls: uniqUrls,
    emails: uniqEmails,
    phones: uniqPhones,
  };
}

function extractResumeLocation(resume) {
  const lines = asText(resume).split("\n").map((line) => cleanHeadingLine(line)).filter(Boolean).slice(0, 12);
  for (const line of lines) {
    const labelled = line.match(/^(?:location|based in|address|city)\s*[:\-–—]\s*(.{2,80})$/i);
    if (labelled) return oneLine(labelled[1], 80);
  }
  const joined = lines.slice(0, 8).join(" | ");
  const based = joined.match(/\bbased in\s+([A-Z][A-Za-z .'-]{1,30}(?:,\s*[A-Z][A-Za-z .'-]{1,20})?)/);
  if (based) return oneLine(based[1].replace(/\s*[|.;].*$/, ""), 80);
  const cityRegion = joined.match(/\b([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+){0,2}),\s*((?:[A-Z]{2})|(?:U\.K\.|UK|United Kingdom|England|Scotland|Wales|Northern Ireland|USA|United States|India|Ireland|Germany|France|Canada|Australia|Netherlands|Spain|Singapore|UAE))\b/);
  if (cityRegion) return `${cityRegion[1]}, ${cityRegion[2]}`;
  const cityState = joined.match(/\b([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\s+([A-Z]{2})\b/);
  if (cityState && cityState[1] && cityState[2]) return `${cityState[1]}, ${cityState[2]}`;
  return "";
}

const PROMPT_EXPERIENCE_HEADING =
  /^(?:work\s+)?(?:experience|employment(?:\s+history)?|work history|professional experience|career history|professional background)\b/i;
const PROMPT_EDUCATION_HEADING =
  /^(?:education|academic|qualifications?|certifications?|licen[cs]es?|training|courses?|projects?|skills|awards?|publications?|volunteering|interests?|languages?)\b/i;

function promptExperienceText(resume) {
  const lines = asText(resume).split("\n");
  const start = lines.findIndex((line) => {
    const clean = cleanHeadingLine(line);
    return PROMPT_EXPERIENCE_HEADING.test(clean) && clean.split(/\s+/).length <= 5 && !/\bwith\b/i.test(clean);
  });
  if (start === -1) {
    return lines
      .filter((line) => !PROMPT_EDUCATION_HEADING.test(cleanHeadingLine(line)))
      .filter((line) => !/\b(?:bachelor|master|bsc|msc|mba|phd|doctorate|degree|certified|certification|university|college|school|graduated)\b/i.test(line))
      .join("\n");
  }
  const out = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = cleanHeadingLine(lines[i]);
    if (!line) continue;
    if (PROMPT_EDUCATION_HEADING.test(line) && line.split(/\s+/).length <= 5) break;
    out.push(line);
  }
  return out.join("\n");
}

function promptYearIntervals(text) {
  const currentYear = new Date().getFullYear();
  const intervals = [];
  const re = /\b((?:19|20)\d{2})\s*(?:-|–|—|to)\s*(present|current|now|today|(?:19|20)\d{2})\b/gi;
  let m;
  while ((m = re.exec(asText(text))) !== null) {
    const start = Number(m[1]);
    if (start < 1950 || start > currentYear) continue;
    const end = /^\d{4}$/.test(m[2]) ? Number(m[2]) : currentYear;
    if (end < start) continue;
    intervals.push([start, Math.min(end, currentYear)]);
  }
  if (intervals.length === 0) return 0;
  intervals.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const interval of intervals) {
    const last = merged[merged.length - 1];
    if (last && interval[0] <= last[1]) last[1] = Math.max(last[1], interval[1]);
    else merged.push([...interval]);
  }
  return Math.min(50, merged.reduce((sum, [start, end]) => sum + (end - start), 0));
}

function promptResumeYears(resume) {
  const text = asText(resume);
  const explicit = [...text.matchAll(/\b(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b/gi)]
    .map((m) => Number(m[1]))
    .filter((n) => n > 0 && n < 60);
  return Math.max(0, ...explicit, promptYearIntervals(promptExperienceText(text)));
}

const PROMPT_RESUME_HEADING = /^(?:experience|professional experience|work experience|employment(?: history)?|education|skills|technical skills|core skills|projects?|certifications?|summary|profile|about|contact|achievements|publications|awards|interests|languages|tools|technologies)\b/i;

function extractPromptResumeInfo(resume) {
  const rawLines = asText(resume).split("\n").map((line) => line.trim()).filter(Boolean);
  const contacts = extractContactDetails(resume, true);
  const name = extractResumeName(resume);
  const location = extractResumeLocation(resume);
  const years = promptResumeYears(resume);
  const evidenceLines = [];
  let firstContentSeen = false;
  for (const raw of rawLines) {
    const line = cleanHeadingLine(raw);
    if (!line || line.length < 3) continue;
    const isFirst = !firstContentSeen;
    firstContentSeen = true;
    if (isFirst && name && line.startsWith(name) && /\s[—–|]\s|,\s/.test(line)) continue;
    if (/^(?:[A-Z][A-Z /&+-]{2,40})$/.test(line) && !/[a-z]/.test(line)) continue;
    if (PROMPT_RESUME_HEADING.test(line) && line.split(/\s+/).length <= 3) continue;
    if (/@|https?:\/\/|www\.|\b(?:linkedin|github)\.com\//i.test(line)) continue;
    if (/^\+?\d[\d\s().-]{7,}$/.test(line)) continue;
    if (!/\p{L}/u.test(line)) continue;
    evidenceLines.push(oneLine(line, 320));
  }
  return { name, location, years, contacts, evidenceLines, rawLines };
}

function detectPromptWorkMode(text) {
  const source = asText(text);
  const negatedRemote = /\b(?:not|no|non)[- ]remote\b|\bremote (?:is )?not (?:available|offered|possible)\b/i.test(source);
  if (/\bhybrid\b/i.test(source)) return "Hybrid";
  if (/\bremote\b/i.test(source) && !negatedRemote) return "Remote";
  if (/\bon[- ]?site\b/i.test(source)) return "On-site";
  return "Not stated";
}

function detectPromptEmployment(text) {
  const source = asText(text);
  const permanent = /\bpermanent\b/i.test(source);
  const contract = /\b(?:contract|contractor|fixed[- ]term|interim|freelance)\b/i.test(source);
  const temp = /\b(?:temporary|temp)\b/i.test(source);
  const fullTime = /\bfull[- ]time\b/i.test(source);
  const partTime = /\bpart[- ]time\b/i.test(source);
  const parts = [];
  if (permanent) parts.push("Permanent");
  if (contract) parts.push("Contract");
  if (temp) parts.push("Temporary");
  if (fullTime) parts.push("Full-time");
  if (partTime) parts.push("Part-time");
  return {
    label: parts.join(" / ") || "Not stated",
    kind: permanent ? "permanent" : contract ? "contract" : temp ? "temporary" : "unknown",
  };
}

const PROMPT_DOMAINS = [
  ["AI/ML", /\b(?:machine learning|artificial intelligence|ai\/ml|llm|genai|generative ai|agentic|mlops|llmops)\b/i],
  ["data engineering", /\bdata (?:engineering|platform|pipelines?)\b/i],
  ["platform engineering", /\bplatform (?:engineering|architect|strategy|team)\b/i],
  ["cloud infrastructure", /\b(?:cloud|infrastructure|devops|sre|reliability engineering)\b/i],
  ["security", /\b(?:cybersecurity|infosec|security engineering)\b/i],
  ["fintech", /\b(?:fintech|financial services|banking|payments?|insurance)\b/i],
  ["healthcare", /\b(?:healthcare|health tech|clinical|medical|pharma)\b/i],
  ["ecommerce", /\b(?:e-?commerce|retail|marketplace)\b/i],
  ["SaaS", /\bsaas\b|\bb2b\b/i],
];

function extractPromptJdContext(jd) {
  const text = asText(jd);
  const labelled = {};
  for (const raw of text.split("\n")) {
    const line = cleanHeadingLine(raw);
    const m = line.match(/^(role|company|location|work mode|employment type|seniority)\s*:\s*(.+)$/i);
    if (m) labelled[m[1].toLowerCase()] = oneLine(m[2], 120);
  }
  const fallback = roleCompanyFromJd(text);
  const firstLines = text.split("\n").map((line) => cleanHeadingLine(line)).filter(Boolean).slice(0, 6).join(" | ");
  const role = labelled.role && labelled.role !== "Not stated" ? labelled.role : fallback.role;
  const company = labelled.company && labelled.company !== "Not stated" ? labelled.company : fallback.company;
  let location = labelled.location && labelled.location !== "Not stated" ? labelled.location : "";
  if (!location) {
    const first = text.split("\n").map((line) => cleanHeadingLine(line)).filter(Boolean)[0] || "";
    const paren = first.match(/\(([^)]{2,80})\)/);
    if (paren && /\b(?:remote|hybrid|on[- ]?site)\b|,/i.test(paren[1])) {
      location = oneLine(paren[1].replace(/\b(?:remote|hybrid|on[- ]?site|full[- ]time|part[- ]time|permanent|contract)\b/gi, " ").replace(/^[\s,|-]+|[\s,|-]+$/g, ""), 80);
    }
  }
  if (!location) {
    const labelledLoc = text.match(/^(?:based in|work location|office)\s*[:\-–—]\s*(.+)$/im);
    if (labelledLoc) location = oneLine(labelledLoc[1], 80);
  }
  const workMode = labelled["work mode"] && labelled["work mode"] !== "Not stated" ? labelled["work mode"] : detectPromptWorkMode(firstLines || text.slice(0, 500));
  const employment = detectPromptEmployment(labelled["employment type"] || `${firstLines}\n${text.slice(0, 600)}`);
  let seniority = labelled.seniority && labelled.seniority !== "Not stated" ? labelled.seniority : "";
  if (!seniority) {
    const m = `${role}\n${firstLines}`.match(/\b(Intern|Junior|Mid[- ]level|Senior|Staff|Lead|Principal|Manager|Head|Director|VP|Chief|CTO|CIO|COO)\b/i);
    seniority = m ? m[1] : "Not stated";
  }
  const domainDef = PROMPT_DOMAINS.find(([, re]) => re.test(text));
  return {
    role: role || "Not stated",
    company: company || "Not stated",
    location: location || "Not stated",
    workMode: workMode || "Not stated",
    employment: employment.label,
    employmentKind: employment.kind,
    seniority,
    domain: domainDef ? domainDef[0] : "Not stated",
  };
}

// Extended skill taxonomy: the base CLARIFY_SKILLS list plus AI/platform terms.
const CS_EXTRA_SKILLS = [
  ["Infrastructure as Code", /\b(?:infrastructure as code|iac)\b/i, "iac"],
  ["Reliability", /\b(?:reliability|reliable|site reliability|reliability engineering|sre|error budget|slo|sla)\b/i, "reliability"],
  ["Architecture", /\b(?:architecture|architectural|system design|systems design)\b/i, "architecture"],
  ["AI governance", /\b(?:ai governance|responsible ai|model governance|ai (?:risk|guardrails?|safety|assurance))\b/i, "governance"],
  ["Data governance", /\b(?:data governance|data quality|data lineage|data catalog(?:ue)?)\b/i, "governance"],
  ["MLOps / LLMOps", /\b(?:mlops|llmops|model ops|model lifecycle|model deployment|model serving)\b/i, "ml"],
  ["Agentic AI", /\b(?:agentic|ai agents?|agent workflows?|multi[- ]agent)\b/i, "ml"],
  ["RAG / retrieval", /\b(?:rag|retrieval(?:[- ]augmented)?|vector (?:db|database|store|search)|embeddings?|semantic search|hybrid search)\b/i, "ml"],
  ["Platform engineering", /\b(?:platform engineering|internal developer platform|developer platform|idp)\b/i, "platform"],
  ["Platform strategy", /\bplatform (?:strategy|roadmap|standards?|ownership)\b/i, "leadership"],
  ["Technical leadership", /\b(?:technical leadership|tech lead|architectural ownership|engineering standards?|platform standards?)\b/i, "leadership"],
  ["Cross-team enablement", /\bcross[- ]team\b|\benablement\b|\benabl(?:e|ing) (?:teams|delivery|engineers)\b/i, "leadership"],
  ["AI-SDLC", /\b(?:ai[- ]sdlc|secure sdlc|sdlc|software development lifecycle)\b/i, "engineering"],
  ["Testing / evaluation", /\b(?:evaluation|evals?|test strategy|automated testing|unit tests?|integration tests?)\b/i, "engineering"],
];

const CS_SKILLS = [...CLARIFY_SKILLS, ...CS_EXTRA_SKILLS];
const CS_GROUPS = new Map();
for (const [skillName, , group] of CS_SKILLS) {
  if (!CS_GROUPS.has(group)) CS_GROUPS.set(group, []);
  CS_GROUPS.get(group).push(skillName);
}

const CS_SOFT = new Set(["Communication", "Problem solving", "Stakeholder management", "Cross-functional"]);
const CS_RANK = { GAP: 0, UNVERIFIED: 1, ADJACENT: 2, DIRECT: 3 };
const CS_STOPWORDS = new Set(
  ("the and with for from that this your you our experience experienced skills skill years year plus ability knowledge strong excellent good working work using use used must have has are is of in on to a an or as at by be will can could should role job across multiple various several deep depth level environment environments production platform platforms team teams after before over under where how far own would into than then there their these those being been more most much many very just also only even still both each other same such make made take taken look looking long short full part new raw ever never overall while when what which who whom whose why because through within without around about against between during above below again further once here all any few some nor not so too until up out onto per via vs etc").split(/\s+/)
);

function csKeywords(text) {
  const out = [];
  for (const raw of asText(text).toLowerCase().match(/[a-z][a-z0-9+#./-]{2,}/g) || []) {
    const token = raw.replace(/[./-]+$/, "");
    if (token.length < 3 || CS_STOPWORDS.has(token)) continue;
    out.push(token);
  }
  return uniq(out);
}

function csSkillRegex(label) {
  const found = CS_SKILLS.find(([name]) => name === label);
  return found ? found[1] : null;
}

function csSkillsIn(text) {
  const source = asText(text);
  return CS_SKILLS.filter(([, re]) => re.test(source)).map(([label]) => label);
}

function csFindTermLine(lines, term) {
  const re = csSkillRegex(term);
  if (!re) return "";
  const matches = lines.filter((line) => re.test(line));
  if (!matches.length) return "";
  const scored = matches.map((line) => ({
    line,
    score: (/\d|%|\$|£|€|\b(?:led|built|owned|delivered|designed|shipped|ran|reduced|cut|migrated|scaled|mentored)\b/i.test(line) ? 2 : 0) +
      (/\b\d+(?:\.\d+)?\s*(?:%|x|\+|k|m|bn)\b/i.test(line) ? 2 : 0) +
      Math.min(2, (line.match(/\b(?:led|built|owned|delivered|designed|shipped|ran|reduced|cut|migrated|scaled|mentored)\b/gi) || []).length),
  }));
  scored.sort((a, b) => b.score - a.score || b.line.length - a.line.length);
  return scored[0].line;
}

function csFindSiblingLine(lines, term) {
  const def = CS_SKILLS.find(([name]) => name === term);
  if (!def) return null;
  const siblings = (CS_GROUPS.get(def[2]) || []).filter((name) => name !== term);
  for (const sibling of siblings) {
    const line = csFindTermLine(lines, sibling);
    if (line) return { name: sibling, line };
  }
  return null;
}

function csBestKeywordLine(lines, tokens) {
  let best = { line: "", score: 0, matched: [] };
  const stems = tokens.map((t) => stem(t));
  for (const line of lines) {
    const lineTokens = new Set(csKeywords(line).flatMap((t) => [t, stem(t)]));
    let score = 0;
    const matched = [];
    for (let i = 0; i < tokens.length; i += 1) {
      if (lineTokens.has(tokens[i]) || lineTokens.has(stems[i]) || line.toLowerCase().includes(tokens[i])) {
        score += 1;
        matched.push(tokens[i]);
      }
    }
    if (score > best.score) best = { line, score, matched };
  }
  return best;
}

function csBaseResults(text, lines) {
  const terms = csSkillsIn(text);
  const results = terms.map((term) => {
    const direct = csFindTermLine(lines, term);
    if (direct) return { term, status: "DIRECT", line: direct, sibling: "" };
    const adjacent = csFindSiblingLine(lines, term);
    if (adjacent) return { term, status: "ADJACENT", line: adjacent.line, sibling: adjacent.name };
    if (CS_SOFT.has(term)) return { term, status: "UNVERIFIED", line: "", sibling: "" };
    return { term, status: "GAP", line: "", sibling: "" };
  });
  return { terms, results };
}

function csStatusFromResults(results) {
  if (!results.length) return "GAP";
  const directCount = results.filter((r) => r.status === "DIRECT").length;
  const adjacentCount = results.filter((r) => r.status === "ADJACENT").length;
  const unverifiedCount = results.filter((r) => r.status === "UNVERIFIED").length;
  if (directCount === results.length) return "DIRECT";
  if (directCount + adjacentCount > 0) return "ADJACENT";
  if (unverifiedCount > 0) return "UNVERIFIED";
  return "GAP";
}

const CS_MUST_HEADING = /^(?:must[- ]haves?|requirements?|required(?: qualifications?| skills?)?|qualifications?|what (?:you(?:'| wi)ll need|we(?:'re| are) looking for)|essential(?: requirements)?|minimum(?: requirements?| qualifications?)?|you have|who you are|about you|your profile|experience(?: required)?|skills?(?: and| &)? experience)\b/i;
const CS_NICE_HEADING = /^(?:nice[- ]to[- ]haves?|preferred(?: qualifications)?|bonus(?: points)?|desirable|good to have|advantage(?:ous)?|plus(?:es)?)\b/i;
const CS_PRIORITY_HEADING = /^(?:key responsibilities|responsibilities|what you(?:'| wi)ll do|the role|in this role|day[- ]to[- ]day|role summary|about the role|about the team|your mission|the opportunity|how you(?:'| wi)ll make an impact|what success looks like)\b/i;
const CS_STOP_HEADING = /^(?:benefits?|perks?|benefits and package|compensation|salary|pay|location|work mode|employment type|job type|contract type|seniority|posted|closes|closing date|deadline|department|reporting to|start date|about(?: (?:us|the (?:company|team|role)))?|why (?:join|work)|how to apply|hiring process|tools mentioned|skills and technologies|technical stack|tech stack|missing information|full job description|extraction notes|source|equal opportunity|our (?:mission|values))\b/i;

function csHeadingKind(line) {
  const text = oneLine(line, 120).replace(/^#+\s*/, "").replace(/\*+/g, "").replace(/:$/, "").trim();
  if (!text || text.split(/\s+/).length > 7) return "";
  if (/\d/.test(text) || /[.!?]$/.test(text)) return "";
  if (/\b(?:strong|proven|hands[- ]on|excellent|ability to|experience (?:with|in)|knowledge of|familiar(?:ity)? with|proficien\w*|years?)\b/i.test(text)) return "";
  if (CS_NICE_HEADING.test(text)) return "nice";
  if (CS_MUST_HEADING.test(text)) return "must";
  if (CS_PRIORITY_HEADING.test(text)) return "priority";
  if (CS_STOP_HEADING.test(text)) return "stop";
  return "";
}

function csSplitInline(text) {
  const out = [];
  for (const chunk of asText(text).split(/[;•]/)) {
    const commaParts = chunk.split(/,\s*(?:and\s+)?(?=[A-Z0-9])/);
    const parts = [];
    for (const part of commaParts) {
      const andParts = part.split(/\s+and\s+(?=[A-Z0-9])/);
      if (andParts.length === 2 && andParts.every((p) => CS_SKILLS.some(([, re]) => re.test(p)))) parts.push(...andParts);
      else parts.push(part);
    }
    if (parts.length >= 3 || (parts.length === 2 && parts.every((p) => p.trim().length >= 8))) out.push(...parts);
    else out.push(chunk);
  }
  return out;
}

function extractPromptJdRequirements(jd) {
  const seen = new Set();
  const out = [];
  let section = "";
  const add = (raw, kind, inline) => {
    if (out.length >= 48) return;
    const text = oneLine(raw, 300).replace(/^[-–—:;,\s]+/, "").replace(/[.;,\s]+$/, "").trim();
    if (text.length < 3) return;
    const pieces = inline ? csSplitInline(text) : [text];
    for (const piece of pieces) {
      const clean = piece.replace(/^[-–—:;,\s]+/, "").replace(/[.;,\s]+$/, "").trim();
      if (clean.length < 3 || clean.length > 240) continue;
      if (/^(?:and|or|the|with|plus|etc|other)$/i.test(clean)) continue;
      const key = clean.toLowerCase().replace(/\s+/g, " ");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ text: clean, kind });
    }
  };
  for (const raw of asText(jd).split("\n")) {
    const line = cleanHeadingLine(raw);
    if (!line) continue;
    const inline = line.match(/^([A-Za-z][A-Za-z /&'()-]{2,60}):\s*(.+)$/);
    if (inline) {
      const kind = csHeadingKind(inline[1]);
      if (kind === "must" || kind === "nice") {
        section = kind;
        add(inline[2], kind, true);
        continue;
      }
      if (kind === "priority" || kind === "stop") {
        section = kind;
        continue;
      }
    }
    const heading = csHeadingKind(line);
    if (heading) {
      section = heading;
      continue;
    }
    if (/^(?:responsibilities|what you(?:'| wi)ll do|the role|in this role|day[- ]to[- ]day|we offer|we provide|benefits include|perks include|you(?:'| wi)ll get)\b/i.test(line) ||
        /^(?:you will|you'll|you would)\s+(?!need\b|require\b|have\b|bring\b)/i.test(line)) {
      section = "priority";
      continue;
    }
    if (section === "priority" || section === "stop") continue;
    if (NON_REQUIREMENT.test(line)) {
      section = "stop";
      continue;
    }
    if (section === "must" || section === "nice") {
      add(line, section, true);
      continue;
    }
    if (REQUIREMENT_CUE.test(line) || /^(?:you (?:have|bring|need)|we (?:need|require)|the ideal candidate)\b/i.test(line)) {
      const kind = /\b(?:nice[- ]to[- ]have|preferred|bonus|desirable|ideally|a plus|advantage(?:ous)?|good to have)\b/i.test(line) ? "nice" : "must";
      add(line, kind, false);
    }
  }
  return [...out.filter((item) => item.kind === "must"), ...out.filter((item) => item.kind === "nice")].slice(0, 24);
}

function extractPromptJdPriorities(jd) {
  const out = [];
  const seen = new Set();
  let section = "";
  let introAdded = false;
  let headingSeen = false;
  const add = (raw) => {
    if (out.length >= 8) return;
    const text = oneLine(raw, 280).replace(/^[-–—:;,\s]+/, "").replace(/[.;,\s]+$/, "").trim();
    if (text.length < 16 || text.length > 240) return;
    if (/^(?:you will|you'll|you would)\s+(?:need|require|have|bring)\b/i.test(text)) return;
    if (REQUIREMENT_CUE.test(text) && /\b(?:must|required|requirements?|proficien\w*|degree)\b/i.test(text)) return;
    if (NON_REQUIREMENT.test(text)) return;
    const key = text.toLowerCase().replace(/\s+/g, " ");
    if (seen.has(key)) return;
    seen.add(key);
    out.push(text);
  };
  for (const raw of asText(jd).split("\n")) {
    const line = cleanHeadingLine(raw);
    if (!line) continue;
    if (/^(?:role|company|location|work mode|employment type|seniority|salary|posted|closes|source)\s*:/i.test(line)) continue;
    const inline = line.match(/^([A-Za-z][A-Za-z /&'()-]{2,60}):\s*(.+)$/);
    if (inline) {
      const kind = csHeadingKind(inline[1]);
      if (kind) {
        section = kind === "priority" ? "priority" : "stop";
        headingSeen = true;
        if (kind === "priority") add(inline[2]);
        continue;
      }
    }
    const heading = csHeadingKind(line);
    if (heading) {
      section = heading === "priority" ? "priority" : "stop";
      headingSeen = true;
      continue;
    }
    if (/^(?:you will|you'll|you would)\s+(?!need\b|require\b|have\b|bring\b)/i.test(line)) {
      add(line);
      continue;
    }
    if (section === "priority") {
      add(line);
      continue;
    }
    if (section === "stop" || section === "must" || section === "nice") continue;
    if (!headingSeen && !introAdded) {
      if (/^(?:we are|we're|we build|we help|our team|the team|this role|join us|we are looking for)\b/i.test(line) && words(line) >= 8) {
        add(line);
        introAdded = true;
      }
    }
  }
  return out;
}

function analyzePromptRequirement(req, lines, resumeInfo) {
  const text = req.text;
  const minYears = (() => {
    const m = text.match(/\b(\d{1,2})\+?\s*(?:years?|yrs?)\b/i);
    if (!m) return 0;
    const n = Number(m[1]);
    return n >= 1 && n <= 40 ? n : 0;
  })();
  const terms = csSkillsIn(text);
  const base = csBaseResults(text, lines);
  const results = base.results;
  let status;
  let evidence = [];
  let matched = [];
  let missing = [];
  let adjacent = [];
  const notes = [];

  if (terms.length) {
    status = csStatusFromResults(results);
    evidence = results.map((r) => r.line);
    matched = results.filter((r) => r.status === "DIRECT").map((r) => r.term);
    missing = results.filter((r) => r.status === "GAP").map((r) => r.term);
    adjacent = results.filter((r) => r.status === "ADJACENT").map((r) => `${r.term} (adjacent: ${r.sibling})`);
    const soft = results.filter((r) => r.status === "UNVERIFIED").map((r) => r.term);
    if (missing.length) notes.push(`no evidence for ${missing.join(", ")}`);
    if (adjacent.length) notes.push(`adjacent evidence only for ${adjacent.join("; ")}`);
    if (soft.length) notes.push(`not provable from a resume line: ${soft.join(", ")}`);
  } else {
    const tokens = csKeywords(text).slice(0, 14);
    const best = csBestKeywordLine(lines, tokens);
    const ratio = tokens.length ? best.score / tokens.length : 0;
    const soft = /\b(?:communication|collaborat\w*|stakeholder|problem[- ]solving|attention to detail|self[- ]starter|ownership|interpersonal|influence|enablement)\b/i.test(text);
    if (ratio >= 0.6) status = "DIRECT";
    else if (ratio >= 0.3) status = "ADJACENT";
    else if (soft) status = "UNVERIFIED";
    else status = "GAP";
    if (best.line) evidence.push(best.line);
    matched = best.matched;
    missing = tokens.filter((t) => !best.matched.includes(t)).slice(0, 5);
  }

  if (minYears > 0) {
    if (resumeInfo.years === 0) {
      if (status === "DIRECT") status = "UNVERIFIED";
      notes.push("years of experience are not stated in the resume");
    } else if (resumeInfo.years + 2 < minYears) {
      status = "GAP";
      notes.push(`asks for ${minYears}+ years; resume shows about ${resumeInfo.years}`);
    } else if (resumeInfo.years < minYears) {
      if (status === "DIRECT") status = "ADJACENT";
      notes.push(`asks for ${minYears}+ years; resume shows about ${resumeInfo.years}`);
    } else {
      if (terms.length === 0 && (status === "GAP" || status === "UNVERIFIED")) status = "DIRECT";
      notes.push(`asks for ${minYears}+ years; resume shows about ${resumeInfo.years}`);
      const yearLine = lines.find((line) => /\b\d{1,2}\+?\s*(?:years?|yrs?)\b/i.test(line)) || lines.find((line) => /\b(?:19|20)\d{2}\s*(?:-|–|—|to)\s*(?:present|current|(?:19|20)\d{2})\b/i.test(line));
      if (yearLine) evidence.unshift(yearLine);
    }
  }

  evidence = uniq(evidence).slice(0, 2);
  let bridge;
  if (status === "DIRECT") {
    bridge = matched.length ? `Direct proof for ${matched.join(", ")}. Use the exact scope or metric.` : "Direct evidence found. Use the exact scope or metric.";
  } else if (status === "ADJACENT") {
    const parts = [];
    if (matched.length) parts.push(`Direct parts: ${matched.join(", ")}`);
    if (adjacent.length) {
      const adjacentTerms = adjacent.map((item) => item.replace(/\s+\(adjacent:.*$/, ""));
      parts.push(`Adjacent: ${adjacent.join("; ")} — name the difference; do not imply direct use of ${adjacentTerms.join(", ")}`);
    }
    if (missing.length) parts.push(`Do not claim ${missing.join(", ")}`);
    bridge = `${parts.join(". ")}.`;
  } else if (status === "UNVERIFIED") {
    bridge = "Not provable from the resume; confirm before claiming.";
  } else {
    bridge = `Do not claim ${missing.join(", ") || shortText(text, 60)}; omit it or use only a clarified plan.`;
  }

  return {
    text: shortText(text, 150),
    kind: req.kind,
    status,
    evidence,
    matched: uniq(matched).slice(0, 6),
    missing: uniq(missing).slice(0, 6),
    adjacent: uniq(adjacent).slice(0, 4),
    notes: uniq(notes).slice(0, 3),
    bridge,
  };
}

function analyzePromptPriority(priority, lines) {
  const base = csBaseResults(priority, lines);
  let status;
  let evidence = [];
  let matched = [];
  let missing = [];
  let adjacent = [];
  if (base.terms.length) {
    status = csStatusFromResults(base.results);
    evidence = base.results.map((r) => r.line);
    matched = base.results.filter((r) => r.status === "DIRECT").map((r) => r.term);
    missing = base.results.filter((r) => r.status === "GAP").map((r) => r.term);
    adjacent = base.results.filter((r) => r.status === "ADJACENT").map((r) => `${r.term} (adjacent: ${r.sibling})`);
  } else {
    const tokens = csKeywords(priority).slice(0, 12);
    const best = csBestKeywordLine(lines, tokens);
    const ratio = tokens.length ? best.score / tokens.length : 0;
    const soft = /\b(?:communication|collaborat\w*|stakeholder|problem[- ]solving|mentor\w*|enablement|influence)\b/i.test(priority);
    if (ratio >= 0.5) status = "DIRECT";
    else if (ratio >= 0.22) status = "ADJACENT";
    else if (soft) status = "UNVERIFIED";
    else status = "GAP";
    if (best.line) evidence.push(best.line);
    matched = best.matched;
    missing = tokens.filter((t) => !best.matched.includes(t)).slice(0, 4);
    if (status === "GAP") {
      evidence = [];
      matched = [];
    }
  }
  return {
    text: shortText(priority, 160),
    status,
    evidence: uniq(evidence).slice(0, 2),
    matched: uniq(matched).slice(0, 5),
    missing: uniq(missing).slice(0, 5),
    adjacent,
  };
}

const PROMPT_CLAIM_STOPWORDS = new Set(
  ("after before over under where how far own can could would should will into than then there their these those being been more most much many very just also only even still both each other same such make made take taken look looking long short deep full part new raw ever never overall while when what which who whom whose why because through across within without around about against between during above below again further once here all any few some nor not so that the a an and or but if as at by for from in of on onto out per plus via vs etc i i'm i've i’d i'd my me mine myself am is are be have has had having do does did doing you your yours we our ours us they them he she it its his her").split(/\s+/)
);

function claimTokens(text) {
  const out = [];
  for (const raw of asText(text).toLowerCase().match(/[a-z][a-z0-9+#]{1,}/g) || []) {
    if (raw.length < 3 || PROMPT_CLAIM_STOPWORDS.has(raw) || /^\d+$/.test(raw)) continue;
    out.push(raw);
  }
  return uniq(out);
}

function promptClaimsAudit(prompt, resumeInfo, resume, clarifications) {
  const sourceTokens = new Set(claimTokens(`${resume}\n${clarifications}\n${resumeInfo.years ? `${resumeInfo.years} years` : ""}`).flatMap((t) => [t, stem(t)]));
  const rawLines = stripInlineCode(prompt).split("\n").map((line) => line.trim()).filter(Boolean);
  const claims = [];
  const skipPrefix = /^(?:you are|ground every|keep the|fill out|role\s*&\s*system|dear\b|sincerely|kind regards|best regards|regards|yours\b|hi\b|hello\b|#|\*\*|we are|this role|about the role)/i;
  const instructionStart = /^(?:synthesi[sz]e|capture|map|show|write|explain|note|optional|state|focus|tailor|use|include|mention|avoid|do not|don't|based on|fill)\b/i;
  const concreteSignal = /(?:\b\d{1,3}\+?\s*(?:years?|yrs?|%|percent|clients?|customers?|engineers?|users?|requests?|months?)\b|\b(?:contract|contractor|advisory|consulting|permanent employee|employer|company|client|certified|certification|degree|university|built|delivered|led|owned|shipped|scaled|mentored|saved|cut|reduced|increased|engineer(?:ing)?|architect(?:ure)?|platform|security|governance|finops|kubernetes|terraform|python|ai|ml|llm|data|cloud)\b)/i;
  for (const line of rawLines) {
    if (skipPrefix.test(line)) continue;
    if (SIGNOFF_LINE.test(line)) continue;
    if (/\[[^\]\n]{1,200}\]/.test(line)) continue;
    const sentences = line.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
    for (const sentence of sentences) {
      if (sentence.length < 40) continue;
      if (!/\b(?:I|I'm|I've|I’d|I'd|my|me)\b/i.test(sentence)) continue;
      if (instructionStart.test(sentence)) continue;
      if (/^I (?:am writing to (?:apply|express)|would welcome|look forward|would be glad)\b/i.test(sentence)) continue;
      if (/\b(?:fill out|ground every|target\s*~?\d|word count|do not invent|never hype|optional\s+\d)\b/i.test(sentence)) continue;
      if (!concreteSignal.test(sentence)) continue;
      const tokens = claimTokens(sentence);
      if (tokens.length < 3) continue;
      const supported = tokens.filter((t) => sourceTokens.has(t) || sourceTokens.has(stem(t)));
      const missing = tokens.filter((t) => !supported.includes(t));
      const coverage = supported.length / tokens.length;
      const status = coverage >= 0.26 ? "SUPPORTED" : "NOT EVIDENCED";
      claims.push({ sentence: oneLine(sentence, 320), status, coverage: Math.round(coverage * 100), supported: uniq(supported).slice(0, 8), missing: uniq(missing).slice(0, 8) });
      if (claims.length >= 8) return claims;
    }
  }
  return claims;
}

function buildPromptContract(prompt, identity, resumeInfo, clarifications) {
  const salutation = resolvePromptSalutation(parseSalutationRaw(prompt), identity, resumeInfo, clarifications);
  const signoff = parsePromptSignoff(prompt);
  const headings = extractTemplateHeadings(prompt);
  const candidateName = extractCandidateFromPrompt(prompt, signoff) || extractClarifiedName(clarifications) || resumeInfo.name;
  const resumeLocationLower = resumeInfo.location.toLowerCase();
  const clarLower = asText(clarifications).toLowerCase();
  const clarContacts = extractContactDetails(clarifications, false);
  const contactMap = {
    phone: resumeInfo.contacts.phone || clarContacts.phone,
    mobile: resumeInfo.contacts.phone || clarContacts.phone,
    email: resumeInfo.contacts.email || clarContacts.email,
    blog: resumeInfo.contacts.portfolio || clarContacts.portfolio,
    portfolio: resumeInfo.contacts.portfolio || clarContacts.portfolio,
    website: resumeInfo.contacts.portfolio || clarContacts.portfolio,
    github: resumeInfo.contacts.github || clarContacts.github,
    linkedin: resumeInfo.contacts.linkedin || clarContacts.linkedin,
  };
  const placeholders = extractPromptPlaceholders(prompt).map((raw) => {
    const kind = promptPlaceholderKind(raw);
    const p = raw.toLowerCase();
    const base = { raw, kind, status: "INSTRUCTION", value: "", source: "prompt template — writer composes from the cross-section" };
    if (kind === "role") {
      return identity.role !== "Not stated" ? { ...base, status: "RESOLVED", value: identity.role, source: "JD role title" } : { ...base, status: "NEEDS CLARIFICATION", source: "JD does not state the role title" };
    }
    if (kind === "company") {
      return identity.company !== "Not stated" ? { ...base, status: "RESOLVED", value: identity.company, source: "JD company" } : { ...base, status: "NEEDS CLARIFICATION", source: "JD does not state the company name" };
    }
    if (kind === "salutation") {
      return { ...base, status: "RESOLVED", value: salutation.resolved, source: salutation.source };
    }
    if (kind === "candidate") {
      return candidateName ? { ...base, status: "RESOLVED", value: candidateName, source: "client prompt or resume" } : { ...base, status: "NEEDS CLARIFICATION", source: "no candidate name found" };
    }
    if (kind === "location") {
      if (/^location$|^city$|^town$/.test(p) && resumeInfo.location) {
        return { ...base, status: "RESOLVED", value: resumeInfo.location, source: "resume location" };
      }
      const alternatives = placeholderAlternatives(raw);
      const fromResume = alternatives.find((alt) => resumeLocationLower.includes(alt.toLowerCase()));
      if (fromResume) return { ...base, status: "RESOLVED", value: fromResume, source: "resume location" };
      const fromClar = alternatives.find((alt) => clarLower.includes(alt.toLowerCase()));
      if (fromClar) return { ...base, status: "RESOLVED", value: fromClar, source: "clarifications" };
      if (resumeInfo.location && !alternatives.some((alt) => /^[A-Z][a-z]+$/.test(alt) && alt.length < 20)) {
        return { ...base, status: "RESOLVED", value: resumeInfo.location, source: "resume location" };
      }
      return { ...base, status: "NEEDS CLARIFICATION", source: resumeLocationLower ? `resume location is "${resumeInfo.location}"; none of the prompt alternatives match` : "no location in resume or clarifications" };
    }
    if (kind === "workmode") {
      if (identity.workMode !== "Not stated") {
        const mode = identity.workMode.toLowerCase();
        const place = identity.location !== "Not stated" ? ` in ${identity.location}` : "";
        const phrase = mode === "remote" ? `open to remote working${place}` : mode === "hybrid" ? `open to hybrid working${place}` : `open to on-site working${place}`;
        return { ...base, status: "RESOLVED", value: phrase, source: `JD work mode (${identity.workMode})${identity.location !== "Not stated" ? ` and location (${identity.location})` : ""}; candidate willingness comes from the prompt template` };
      }
      return { ...base, status: "NEEDS CLARIFICATION", source: "JD does not state a work mode" };
    }
    if (kind === "contact") {
      let key = "";
      if (/phone|mobile/.test(p)) key = "phone";
      else if (/e-?mail/.test(p)) key = "email";
      else if (/github/.test(p)) key = "github";
      else if (/linkedin/.test(p)) key = "linkedin";
      else if (/blog/.test(p)) key = "blog";
      else if (/portfolio|website/.test(p)) key = "portfolio";
      const value = key ? contactMap[key] : "";
      if (value) return { ...base, status: "RESOLVED", value, source: "resume contact details" };
      return { ...base, status: "OPTIONAL MISSING", source: "not found in resume — omit this optional contact field, never leave a placeholder" };
    }
    if (kind === "unknown") {
      return { ...base, status: "NEEDS CLARIFICATION", source: "unrecognised prompt placeholder — resolve from the prompt or clarifications, never output brackets" };
    }
    return base;
  });

  const contactLines = [];
  const phone = placeholders.find((p) => p.kind === "contact" && /phone|mobile/i.test(p.raw) && p.status === "RESOLVED");
  const email = placeholders.find((p) => p.kind === "contact" && /e-?mail/i.test(p.raw) && p.status === "RESOLVED");
  const blog = placeholders.find((p) => p.kind === "contact" && /blog|portfolio|website/i.test(p.raw) && p.status === "RESOLVED");
  const github = placeholders.find((p) => p.kind === "contact" && /github/i.test(p.raw) && p.status === "RESOLVED");
  const lineOne = [phone && phone.value, email && email.value].filter(Boolean).join(" | ");
  const lineTwo = [blog && blog.value, github && github.value].filter(Boolean).join(" | ");
  if (lineOne) contactLines.push(lineOne);
  if (lineTwo) contactLines.push(lineTwo);
  if (!contactLines.length) {
    const tail = signoff ? asText(prompt).split(signoff)[1] || "" : "";
    const literal = extractContactDetails(tail, false);
    if (literal.email || literal.phone || literal.linkedin || literal.github || literal.portfolio) {
      const a = [literal.phone, literal.email].filter(Boolean).join(" | ");
      const b = [literal.portfolio, literal.github, literal.linkedin].filter(Boolean).join(" | ");
      if (a) contactLines.push(a);
      if (b) contactLines.push(b);
    }
  }

  return {
    supplied: true,
    wordRange: parseWordRange(prompt),
    salutation,
    signoff,
    headings,
    placeholders,
    unresolved: placeholders.filter((p) => p.status === "NEEDS CLARIFICATION"),
    optionalMissing: placeholders.filter((p) => p.status === "OPTIONAL MISSING"),
    contactLines,
    candidateName,
    claims: promptClaimsAudit(prompt, resumeInfo, resumeInfo.rawLines.join("\n"), clarifications),
    asksPermanent: /\bpermanent\b/i.test(stripInlineCode(prompt)),
  };
}

function buildPromptCrossSection(resume, jd, prompt, clarifications) {
  const resumeInfo = extractPromptResumeInfo(resume);
  const identity = extractPromptJdContext(jd);
  const contract = buildPromptContract(prompt, identity, resumeInfo, clarifications);
  contract.claims = promptClaimsAudit(prompt, resumeInfo, resume, clarifications);
  const requirements = extractPromptJdRequirements(jd).map((req) => analyzePromptRequirement(req, resumeInfo.evidenceLines, resumeInfo));
  const priorities = extractPromptJdPriorities(jd).map((priority) => analyzePromptPriority(priority, resumeInfo.evidenceLines));
  const doNotClaim = [];
  for (const row of requirements) {
    if (row.status === "GAP") doNotClaim.push(`${row.missing.length ? row.missing.join(", ") : row.text} — no resume evidence for "${row.text}"`);
    for (const gap of row.missing) {
      const label = `${gap} — missing from "${row.text}"${row.matched.length ? ` (direct parts: ${row.matched.join(", ")})` : ""}`;
      if (!doNotClaim.some((item) => item.startsWith(`${gap} —`))) doNotClaim.push(label);
    }
    for (const adj of row.adjacent) {
      const m = adj.match(/^(.+?) \(adjacent: (.+)\)$/);
      if (!m) continue;
      const label = `${m[1]} — only adjacent evidence (${m[2]}); do not imply direct use`;
      if (!doNotClaim.some((item) => item.startsWith(`${m[1]} —`))) doNotClaim.push(label);
    }
  }
  for (const row of priorities) {
    if (row.status === "GAP" && row.missing.length) {
      const label = `${row.missing.slice(0, 2).join(", ")} — no resume evidence for priority "${row.text}"`;
      if (!doNotClaim.some((item) => item.startsWith(`${row.missing[0]} —`))) doNotClaim.push(label);
    }
  }
  const strongest = requirements
    .filter((row) => row.evidence.length && (row.status === "DIRECT" || row.status === "ADJACENT"))
    .map((row) => ({ ...row, score: (row.status === "DIRECT" ? 10 : 4) + row.evidence.filter((q) => /\d/.test(q)).length * 2 + row.matched.length }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
  const counts = {
    direct: requirements.filter((r) => r.status === "DIRECT").length,
    adjacent: requirements.filter((r) => r.status === "ADJACENT").length,
    gap: requirements.filter((r) => r.status === "GAP").length,
    unverified: requirements.filter((r) => r.status === "UNVERIFIED").length,
  };
  return { resumeInfo, identity, contract, requirements, priorities, doNotClaim, strongest, counts };
}

function csTableCell(text) {
  return oneLine(String(text || "—"), 260).replace(/\|/g, "/");
}

function renderPromptCrossSection(analysis) {
  const { resumeInfo, identity, contract, requirements, priorities, doNotClaim, strongest, counts } = analysis;
  const lines = [
    `RESUME × JD CROSS-SECTION — ${identity.role} at ${identity.company}`,
    `Coverage: ${counts.direct} direct | ${counts.adjacent} adjacent | ${counts.gap} gap | ${counts.unverified} unverified`,
    "",
    "# Context Snapshot",
    `- Candidate: ${resumeInfo.name || "Not stated"}${resumeInfo.location ? ` — ${resumeInfo.location}` : ""}${resumeInfo.years ? ` — about ${resumeInfo.years} years of experience` : ""}`,
    `- Role: ${identity.role} at ${identity.company}`,
    `- Role context: ${[identity.employment, identity.workMode, identity.location, identity.seniority].filter((v) => v && v !== "Not stated").join(" | ") || "Not stated"}`,
    `- Domain: ${identity.domain}`,
    `- Prompt: ${contract.supplied ? "client prompt supplied" : "not supplied"}`,
  ];
  if (contract.supplied) {
    lines.push(
      "",
      "# Client Prompt Contract",
      `- Requested length: ${contract.wordRange ? `${contract.wordRange.min}-${contract.wordRange.max} words` : "Not stated in prompt"}`,
      `- Salutation: ${contract.salutation.resolved ? `"${contract.salutation.resolved}" (${contract.salutation.source})` : "Not stated in prompt"}`,
      `- Sign-off: ${contract.signoff ? `"${contract.signoff}"` : "Not stated in prompt"}`,
      `- Required headings (in order): ${contract.headings.length ? contract.headings.map((h, i) => `${i + 1}. ${h}`).join("; ") : "none parsed — follow the prompt's own template"}`,
      `- Candidate name: ${contract.candidateName || "Not stated"}`,
      `- Resolved contact footer: ${contract.contactLines.length ? contract.contactLines.map((l) => `"${l}"`).join(" then ") : "none available — omit optional contact placeholders"}`,
      `- Prompt asks for a permanent role: ${contract.asksPermanent ? "yes" : "no"} (JD says ${identity.employment})`,
      ...(contract.asksPermanent && identity.employmentKind !== "permanent"
        ? [`- Employment alignment: ${identity.employmentKind === "contract" ? "CONFLICT — the prompt asks for a permanent role but the JD states a contract role; do not describe the role as permanent without clarification" : "UNVERIFIED — the prompt asks for a permanent role but the JD does not state the employment type"}`]
        : []),
      `- Placeholders: ${contract.placeholders.length} found, ${contract.placeholders.filter((p) => p.status === "RESOLVED").length} resolved, ${contract.placeholders.filter((p) => p.status === "INSTRUCTION").length} writer instructions, ${contract.unresolved.length} need clarification, ${contract.optionalMissing.length} optional and missing`
    );
  }
  lines.push("", "# Requirement Cross-Section (JD requirement × resume evidence)", "| # | JD requirement (role context) | Resume evidence (candidate context) | Status | How to use in the letter |", "|---|---|---|---|---|");
  if (!requirements.length) {
    lines.push("| 1 | No explicit requirements extracted from the JD | — | GAP | Use the JD priorities below; do not invent requirements. |");
  } else {
    requirements.forEach((row, index) => {
      const quote = row.evidence.length ? row.evidence.map((line) => `"${quoteLine(line)}"`).join(" / ") : "— no resume evidence";
      lines.push(`| ${index + 1} | ${csTableCell(`${row.kind === "nice" ? "Nice-to-have: " : ""}${row.text}`)} | ${csTableCell(quote)} | ${row.status} | ${csTableCell(row.bridge)} |`);
    });
  }
  lines.push("", "# JD Priorities × Resume Evidence");
  if (!priorities.length) {
    lines.push("- No separate responsibilities or mission statements extracted from the JD.");
  } else {
    priorities.forEach((row) => {
      const quote = row.evidence.length ? `"${quoteLine(row.evidence[0])}"` : "no resume evidence";
      const matched = row.matched.length ? ` (matched: ${row.matched.join(", ")})` : row.missing.length ? ` (missing: ${row.missing.join(", ")})` : "";
      const adjacent = row.adjacent.length ? ` [${row.adjacent.join("; ")}]` : "";
      lines.push(`- [${row.status}] ${row.text} → ${quote}${matched}${adjacent}`);
    });
  }
  if (contract.supplied) {
    lines.push("", "# Prompt Placeholder Resolution");
    if (!contract.placeholders.length) {
      lines.push("- No `[...]` placeholders found in the prompt.");
    } else {
      contract.placeholders.forEach((p) => {
        const raw = oneLine(p.raw, 100);
        if (p.status === "INSTRUCTION") {
          let hint = "writer instruction — compose from the cross-section; never copy the brackets";
          if (/work[- ]mode|hybrid|remote|on[- ]?site/i.test(p.raw)) {
            const mode = identity.workMode.toLowerCase();
            const place = identity.location !== "Not stated" ? ` in ${identity.location}` : "";
            hint = identity.workMode !== "Not stated"
              ? `writer instruction — suggested wording: "open to ${mode === "on-site" ? "on-site" : mode} working${place}"; candidate willingness comes from the prompt template`
              : "writer instruction — JD does not state a work mode; write a neutral fit sentence based only on resume location and JD location";
          } else if (/synthesi[sz]e|core problem|scope/i.test(p.raw)) {
            hint = "writer instruction — synthesise from JD priorities and the cross-section; do not invent company problems";
          }
          lines.push(`- [${raw}] → INSTRUCTION: ${hint}`);
        } else {
          const value = p.value ? `"${p.value}"` : "—";
          lines.push(`- [${raw}] → ${p.status}: ${value} (source: ${p.source})`);
        }
      });
    }
    lines.push("", "# Prompt Claims Audit");
    if (!contract.claims.length) {
      lines.push("- No first-person candidate claims found in the prompt template.");
    } else {
      contract.claims.forEach((claim) => {
        lines.push(`- [${claim.status}] "${oneLine(claim.sentence, 260)}" — keyword support ${claim.coverage}%${claim.missing.length ? `; missing: ${claim.missing.join(", ")}` : ""}`);
        lines.push(claim.status === "NOT EVIDENCED"
          ? "  - Do not repeat this sentence as fact. Rewrite it using resume evidence or omit it, unless the user adds it in clarifications."
          : "  - Supported by resume/clarifications keywords; usable as client-supplied framing, but keep every concrete claim grounded in the cross-section.");
      });
    }
  }
  lines.push("", "# Do-Not-Claim List");
  if (!doNotClaim.length) {
    lines.push("- None — every extracted requirement has direct or adjacent evidence. Still do not imply adjacent tools are identical.");
  } else {
    doNotClaim.slice(0, 14).forEach((item) => lines.push(`- ${oneLine(item, 240)}`));
  }
  lines.push("", "# Strongest Evidence to Lead With");
  if (!strongest.length) {
    lines.push("- No direct or adjacent evidence found. Do not write a claim-first letter; ask for clarification or target a closer role.");
  } else {
    strongest.forEach((row, index) => {
      lines.push(`${index + 1}. [${row.status}] ${row.matched.join(", ") || row.text} — "${quoteLine(row.evidence[0])}" (maps to: ${row.text})`);
    });
  }
  return lines.join("\n");
}

function promptRequestsPlainText(prompt) {
  return /\b(?:plain[- ]text|email body|as markdown|markdown block|json|no docx|without docx|return (?:the )?(?:letter|text) in (?:the )?chat)\b/i.test(prompt) &&
    !/\b(?:docx|word document)\b/i.test(prompt);
}

function buildPromptBrief(args, ctx) {
  const setup = (ctx && ctx.runtimeArgs) || {};
  const resume = asText(args.resume);
  const jd = asText(args.jobDescription);
  const prompt = promptText(args);
  const clarifications = clarificationsText(args);
  const assessment = asText(args.assessment);
  const hasAssessment = isMeaningful(assessment, 40);
  const analysis = buildPromptCrossSection(resume, jd, prompt, clarifications);
  const contract = analysis.contract;
  const explicitName = oneLine(args.candidateName, 120);
  const setupName = oneLine(setup.CANDIDATE_NAME, 120);
  const name = explicitName || contract.candidateName || analysis.resumeInfo.name || setupName;
  const crossSupplied = isMeaningful(asText(args.crossSection), 80);
  const crossText = crossSupplied ? safeInput(asText(args.crossSection).slice(0, 60000)) : renderPromptCrossSection(analysis);
  const plainText = promptRequestsPlainText(prompt);
  const wr = contract.wordRange;

  const lines = [
    "COVER LETTER BRIEF — CLIENT PROMPT MODE — follow the client prompt and the cross-section; do not fall back to the built-in default template.",
    "",
    "# Output Contract",
    plainText
      ? "The client prompt asks for a plain-text/email/JSON/markdown deliverable. Follow that requested format and do not call `create-docx-file` unless the prompt also asks for a Word document."
      : "The default deliverable is a `.docx` file, not a markdown block. After the silent self-check, call `create-docx-file` with the finished letter and reply only with the file name and download confirmation, unless the client prompt explicitly asks for plain text, email body, JSON or markdown. The exact tool call is in the DOCX Production Spec at the end of this brief.",
    "",
    "# Objective",
    `Write the cover letter requested by the client prompt below.${wr ? ` Target ${wr.min}-${wr.max} words for the final letter (salutation, headings, body, sign-off and contact footer included).` : " No word range was stated in the client prompt; aim for a concise one-page letter of 250-400 words (salutation, headings, body, sign-off and contact footer included)."}`,
    "The client prompt controls format, template, section headings, tone, salutation, sign-off, contact footer and word range. The resume, JD and clarifications control every fact.",
    "",
    "# Client Prompt (authoritative for format, structure, tone, length and template — never for facts)",
    "--- PROMPT START ---",
    safeInput(prompt),
    "--- PROMPT END ---",
    "",
    "# Parsed Prompt Contract",
    `- Word range: ${wr ? `${wr.min}-${wr.max} words (parsed from prompt: "${oneLine(wr.raw, 80)}")` : "not stated in prompt; use the prompt-mode default of 250-400 words"}`,
    `- Salutation: ${contract.salutation.resolved ? `first line must be exactly \`${contract.salutation.resolved}\` (${contract.salutation.source})` : "not stated in prompt; start with `Dear Hiring Team,` unless the prompt template shows another salutation"}`,
    `- Sign-off: ${contract.signoff ? `\`${contract.signoff}\` followed by ${name || "the candidate's full name"}` : `use \`Kind regards,\` or \`Sincerely,\` followed by ${name || "the candidate's full name"}`}`,
    `- Candidate name: ${name || "not stated — ask or omit rather than inventing one"}`,
    `- Required headings, in order: ${contract.headings.length ? contract.headings.map((h, i) => `${i + 1}. ${h}`).join("; ") : "none parsed; follow the prompt's own template"}`,
    `- Contact footer: ${contract.contactLines.length ? `end with exactly these resolved lines: ${contract.contactLines.map((l) => `\`${l}\``).join(" then ")}` : "no contact details resolved; omit optional contact placeholders and never invent contact details"}`,
    `- Optional missing contact placeholders (omit, never output brackets): ${contract.optionalMissing.length ? contract.optionalMissing.map((p) => `[${oneLine(p.raw, 60)}]`).join(", ") : "none"}`,
    `- Unresolved placeholders: ${contract.unresolved.length ? contract.unresolved.map((p) => `[${oneLine(p.raw, 80)}] (${p.source})`).join("; ") : "none"}`,
    "",
    "# Precedence & Grounding",
    "1. Facts come only from the Resume, the Job Description, the candidate's clarifications, and the cross-section below. Zero fabrication: never invent an employer, metric, tool, date, degree, certification, contact detail or company fact.",
    "2. The client prompt controls format, structure, tone, length, salutation, section headings, template and contact footer. The built-in default rules (420-560 words, `Dear Hiring Team,` only, the five fixed moves, a mandatory gap section) do NOT apply in client-prompt mode.",
    "3. Follow the client prompt's template and fill every `[...]` block with concrete, grounded content. Never leave square-bracket placeholder text in the final letter and never copy a writer-instruction block literally.",
    "4. The cross-section below is the authoritative resume × JD map. Use DIRECT rows as direct proof, explain ADJACENT rows through the adjacent capability while naming the tool/scope difference, and never claim a GAP item.",
    "5. If prompt static copy makes a factual claim marked NOT EVIDENCED in the claims audit, do not repeat it as fact. Rewrite the point using supported resume evidence or omit it; if it is essential, ask for clarification.",
    "6. Do not repeat CV bullet points verbatim. Paraphrase the evidence into a relevance statement that connects a specific JD priority to a specific resume proof.",
    "7. Keep the tone the prompt asks for. No hype, sycophancy, clichés, apologetic gap language, invented company problems or company-directed promises.",
    "8. Language variety: use the client prompt's requested variety; otherwise match the resume's English variety (US English if mixed or neutral).",
    "",
    "# Resume × JD Cross-Section (authoritative evidence map — use this, do not invent beyond it)",
    crossSupplied ? "(supplied via `crossSection`; use it as the evidence map and re-check every claim against the resume)" : "(computed deterministically from the resume, JD and client prompt)",
    "--- CROSS-SECTION START ---",
    crossText,
    "--- CROSS-SECTION END ---",
    "",
    "# Writing Moves (follow the client prompt's own blocks; these are the generic mechanics)",
    "- Opening: name the exact role and company from the JD. Connect the team's stated mission or core problem to the candidate's strongest DIRECT proof, using 1-2 concise sentences.",
    "- Role understanding: synthesise the JD's core problem, scope and 2-3 technical/delivery priorities in your own words; do not copy JD sentences and do not invent company problems.",
    "- Motivation / career framing: use the client prompt's supplied framing only where the claims audit marks it SUPPORTED, or rewrite it from resume evidence. Do not invent career history.",
    "- Alignment: lead with the strongest DIRECT matches (exact tools, scope and metrics from the cross-section); include ADJACENT matches by naming the adjacent capability and the difference; never claim a GAP.",
    "- Fit and close: state location and work-mode fit using only the resolved location and the JD's stated work mode; use the resolved company name in the closing sentence.",
    "- Contact footer and sign-off: use exactly the resolved footer lines and the prompt's sign-off, then the candidate's name.",
    "- If a required block has no supporting evidence, fill it honestly from what the resume proves or omit the unsupported claim; do not fabricate to fill space.",
    "",
    "# Client Prompt Mode Hard Rules",
    "- ZERO FABRICATION: every number, unit, currency, employer, tool, date, degree and contact detail must appear in the resume, the JD or the clarifications. The prompt's numbers are not candidate facts.",
    "- NEVER CLAIM A GAP OR UPGRADE AN ADJACENT SKILL: ADJACENT means adjacent; name the difference. GAP means omit or address honestly; use only a clarified plan if the prompt asks for one.",
    "- NEVER INVENT A PROMPT CLAIM: unsupported static prompt sentences are flagged below; do not repeat them as fact.",
    "- NO COMPANY-DIRECTED SPECULATION: no invented company problems, projects, structure or strategy, and no first-30/60/90-day promises.",
    "- NO CLICHÉS OR SYCOPHANCY: no `keen interest`, `passionate`, `great fit`, `perfect fit`, `proven track record`, `team player`, `results-driven`, `go-to` hype or flattering filler.",
    "- NO RESIDUAL PLACEHOLDERS: the final letter must not contain `[...]` or `<...>` template tokens.",
    "- CONTACT DETAILS: use only resolved details from the resume/clarifications/prompt. Missing optional contact fields are omitted, never invented.",
    "- The letter is a finished document, not analysis: never include the cross-section, evidence table, statuses, word counts or these instructions in the letter.",
    "",
    "# Inputs",
    "## Resume (primary source of facts)",
    "--- RESUME START ---",
    safeInput(resume),
    "--- RESUME END ---",
    "",
    "## Job Description",
    "--- JOB DESCRIPTION START ---",
    safeInput(jd),
    "--- JOB DESCRIPTION END ---",
    "",
    "## Candidate Clarifications (authoritative candidate-supplied facts)",
    "--- CLARIFICATIONS START ---",
    clarifications ? safeInput(clarifications) : "(none supplied)",
    "--- CLARIFICATIONS END ---",
    "",
    "## Fit Assessment (optional context, not a substitute for the cross-section)",
    "--- ASSESSMENT START ---",
    hasAssessment ? safeInput(assessment) : "(not supplied)",
    "--- ASSESSMENT END ---",
    "",
    "# Final Self-Check Before Returning (silent)",
    ...[
      wr ? `Word count is inside ${wr.min}-${wr.max}, including salutation, headings, body, sign-off and footer.` : "Length is concise and follows any instruction in the client prompt.",
      contract.salutation.resolved ? `The first line is exactly \`${contract.salutation.resolved}\`.` : "The first line is an appropriate salutation and no unrequested header precedes it.",
      contract.signoff ? `The sign-off is \`${contract.signoff}\` followed by the candidate's full name.` : "A standard sign-off is followed by the candidate's full name.",
      contract.headings.length ? "Every required client-prompt heading appears verbatim, in order." : "The client prompt's template structure is followed.",
      "No square-bracket placeholders remain; every prompt block is filled with grounded content.",
      "Every factual claim traces to the resume, JD, clarifications or a SUPPORTED prompt framing sentence; no NOT EVIDENCED prompt claim is repeated as fact.",
      "DIRECT evidence is used for alignment; ADJACENT differences are named; GAP items are not claimed.",
      "Every number, unit, currency and contact detail is grounded; the resolved contact footer is used exactly or omitted when unavailable.",
      "No cliché, hype, sycophancy, apology, invented company fact or company-directed promise.",
      plainText ? "The client prompt's requested plain-text/email/JSON/markdown format is returned." : "The letter was delivered as a `.docx` via `create-docx-file`; if unavailable, the user was told to enable Document Generation.",
      "The full letter was not pasted into the chat as a markdown block unless the client prompt explicitly asked for plain text.",
    ].map((item, index) => `${index + 1}. ${item}`),
    "",
    plainText ? "" : promptDocxSpec(),
  ];
  return lines.join("\n");
}

// ------------------------------------------------------ client prompt review

function normSalutation(text) {
  return oneLine(text, 140).replace(/[*_`#]/g, "").replace(/[,.:;]+$/g, "").replace(/\s+/g, " ").toLowerCase();
}

function normHeading(text) {
  return asText(text).replace(/[*_`#]/g, "").replace(/[^a-z0-9]+/gi, " ").trim().toLowerCase();
}

function promptQuoteShingles(text, size = 5) {
  const tokens = asText(text).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i + size <= tokens.length; i += 1) out.push(tokens.slice(i, i + size).join(" "));
  return out;
}

function promptClosingLine(draft) {
  const lines = asText(draft).split("\n").map((line) => line.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= Math.max(0, lines.length - 8); i -= 1) {
    const clean = lines[i].replace(/^\*\*|\*\*$/g, "").trim();
    if (SIGNOFF_LINE.test(clean)) return clean.replace(/,$/, "");
  }
  return "";
}

function unsupportedContactTokens(draft, allowedText, extraLines = []) {
  const allowed = extractContactDetails(`${allowedText}\n${extraLines.join("\n")}`, false);
  const used = extractContactDetails(draft, false);
  const out = [];
  const allowedEmails = new Set(allowed.emails.map((e) => e.toLowerCase()));
  for (const email of used.emails) if (!allowedEmails.has(email.toLowerCase())) out.push(email);
  const allowedPhones = new Set(allowed.phones.map((p) => p.replace(/\D/g, "")));
  for (const phone of used.phones) if (!allowedPhones.has(phone.replace(/\D/g, ""))) out.push(phone);
  const allowedUrls = new Set(allowed.urls.map((u) => u.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "")));
  for (const url of used.urls) {
    const key = url.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");
    if (!allowedUrls.has(key)) out.push(url);
  }
  return uniq(out);
}

const CONCRETE_TOOL_LABELS = new Set([
  "Kubernetes", "Docker", "AWS", "Azure", "GCP", "Terraform", "OpenTofu", "Pulumi", "CloudFormation", "Ansible",
  "Infrastructure as Code", "CI/CD", "GitOps", "Jenkins", "GitHub Actions", "GitLab CI", "Argo CD", "Observability",
  "Prometheus", "Grafana", "Datadog", "OpenTelemetry", "Kafka", "Spark", "Airflow", "dbt", "Snowflake", "PostgreSQL",
  "SQL", "MongoDB", "Redis", "Python", "JavaScript", "TypeScript", "Java", "C#", "Rust", "Ruby", "React", "Next.js",
  "Vue", "Angular", "Node.js", "Django", "Spring", ".NET", "REST APIs", "GraphQL", "gRPC", "FinOps", "IAM", "OAuth",
  "SOC 2", "ISO 27001", "PyTorch", "TensorFlow", "MLOps / LLMOps", "LLM", "RAG / retrieval", "Agentic AI", "AI-SDLC",
  "Platform engineering", "Microservices", "Multi-tenant", "Event-driven architecture", "Data engineering", "Security",
]);

const COMMON_ACRONYMS = new Set([
  "AI", "ML", "LLM", "LLMS", "LLMOPS", "MLOPS", "RAG", "SDLC", "IAC", "API", "APIS", "SDK", "SDKS", "CV", "JD", "UK",
  "US", "USA", "EU", "IC", "SME", "CTO", "CIO", "COO", "CEO", "VP", "HR", "QA", "UI", "UX", "SQL", "AWS", "GCP", "B2B",
  "SAAS", "ETL", "ELT", "SLO", "SLA", "SRE", "K8S", "REST", "JSON", "YAML", "CI", "CD", "ROI", "GDPR", "HIPAA", "SOC",
  "ISO", "UK", "EMEA", "APAC",
]);

function unsupportedTools(draft, sourceText) {
  const source = asText(sourceText);
  const out = [];
  for (const [label, re] of CS_SKILLS) {
    if (!CONCRETE_TOOL_LABELS.has(label)) continue;
    if (re.test(draft) && !re.test(source)) out.push(label);
  }
  const acronyms = asText(draft).match(/\b[A-Z][A-Z0-9]{2,7}\b/g) || [];
  for (const acronym of uniq(acronyms)) {
    if (COMMON_ACRONYMS.has(acronym)) continue;
    if (new RegExp(`\\b${escapeRe(acronym)}\\b`, "i").test(source)) continue;
    out.push(acronym);
  }
  return uniq(out);
}

function claimsTermDirectly(sentence, term) {
  const word = escapeRe(term);
  const patterns = [
    new RegExp(`\\bI (?:have |'ve )?(?:used|built|led|owned|run|shipped|worked with|deployed|managed|designed|delivered)\\b[^.]{0,60}\\b${word}\\b`, "i"),
    new RegExp(`\\bI (?:have |'ve |had )?[^.]{0,30}\\b(?:experience|expertise|background|skills?)\\b[^.]{0,40}\\b${word}\\b`, "i"),
    new RegExp(`\\bI (?:have |'ve |had )?[^.]{0,40}\\b${word}\\b[^.]{0,30}\\b(?:experience|expertise|background|skills?)\\b`, "i"),
    new RegExp(`\\b(?:my|our)\\b[^.]{0,30}\\b(?:experience|work|background|expertise|skills?)\\b[^.]{0,40}\\b${word}\\b`, "i"),
    new RegExp(`\\b(?:experienced|proficient|skilled|expert)\\b[^.]{0,20}\\b(?:with|in|using)\\b[^.]{0,20}\\b${word}\\b`, "i"),
    new RegExp(`\\b(?:hands-on|production|direct|extensive|deep)\\s+(?:experience\\s+)?(?:with|in|using)\\b[^.]{0,20}\\b${word}\\b`, "i"),
    new RegExp(`\\b(?:direct|proven|production|hands-on|extensive|deep)\\s+(?:experience|expertise|skills?|background)\\s+(?:with|in|using)?[^.]{0,20}\\b${word}\\b`, "i"),
    new RegExp(`\\b${word}\\b[^.]{0,30}\\b(?:is|are|was|were)\\s+(?:a\\s+|an\\s+)?(?:direct|core|strong|proven|primary|exact|key)\\b`, "i"),
  ];
  return patterns.some((re) => re.test(sentence));
}

function buildPromptReview(args, ctx) {
  const setup = (ctx && ctx.runtimeArgs) || {};
  const resume = asText(args.resume);
  const jd = asText(args.jobDescription);
  const prompt = promptText(args);
  const clarifications = clarificationsText(args);
  const draft = asText(args.draft);
  const analysis = buildPromptCrossSection(resume, jd, prompt, clarifications);
  const contract = analysis.contract;
  const explicitName = oneLine(args.candidateName, 120);
  const setupName = oneLine(setup.CANDIDATE_NAME, 120);
  const name = explicitName || contract.candidateName || analysis.resumeInfo.name || setupName;
  const checks = [];
  const fixes = [];
  const add = (status, label, detail, fix) => {
    checks.push({ status, label, detail });
    if (fix) fixes.push(fix);
  };

  const count = words(draft);
  const range = contract.wordRange || { min: 250, max: 400 };
  const rangeLabel = contract.wordRange ? `${range.min}-${range.max} (from client prompt)` : `${range.min}-${range.max} (prompt-mode default)`;
  const wordsOk = count >= range.min && count <= range.max;
  add(
    wordsOk ? "PASS" : "FAIL",
    "Word count",
    `${count} words (must be ${rangeLabel})`,
    wordsOk
      ? null
      : count < range.min
        ? `Expand by about ${range.min - count} words with grounded JD-to-resume proof from the cross-section; do not pad with adjectives.`
        : `Cut ${count - range.max} words, starting with repeated framing and least-relevant detail; keep every required block and heading.`
  );

  const lines = asText(draft).split("\n").map((line) => line.trim());
  const firstIdx = lines.findIndex((l) => l.length > 0);
  const firstLine = firstIdx >= 0 ? lines[firstIdx] : "";
  const expectedSal = contract.salutation.resolved || "";
  const salOk = expectedSal
    ? firstIdx >= 0 && normSalutation(firstLine) === normSalutation(expectedSal)
    : firstIdx >= 0 && /^(?:Dear\b|Hi\b|Hello\b)/i.test(firstLine) && !BANNED_SALUTATION.test(firstLine);
  add(
    salOk ? "PASS" : "FAIL",
    "Opening & salutation",
    salOk
      ? `first line is "${oneLine(firstLine, 100)}"`
      : expectedSal
        ? `expected first line "${expectedSal}" but found "${oneLine(firstLine, 100)}"${firstIdx > 0 ? "" : " (no salutation on the first non-empty line)"}`
        : `first line "${oneLine(firstLine, 100)}" is not an acceptable salutation`,
    salOk ? null : `Make the first non-empty line exactly \`${expectedSal || "Dear Hiring Team,"}\`; do not put a name, contact, headline or date above it.`
  );

  const closing = promptClosingLine(draft);
  const signoff = signoffName(draft);
  const expectedClosing = contract.signoff ? contract.signoff.replace(/,$/, "") : "";
  const closingOk = Boolean(closing) && (!expectedClosing || closing.toLowerCase() === expectedClosing.toLowerCase());
  add(
    closingOk ? "PASS" : "FAIL",
    "Sign-off",
    closingOk
      ? `"${closing}"${signoff ? ` — ${signoff}` : " — no name below it"}`
      : expectedClosing
        ? `expected sign-off "${expectedClosing}" but found "${closing || "none"}"`
        : "no standard closing line found near the end",
    closingOk ? null : `Use \`${expectedClosing || "Kind regards,"}\` followed by ${name || "the candidate's full name"} on its own line.`
  );
  const nameOk = Boolean(signoff) && (!name || signoff.toLowerCase() === name.toLowerCase());
  add(
    nameOk ? "PASS" : "FAIL",
    "Signature",
    nameOk
      ? `"${signoff}" matches the candidate name`
      : signoff
        ? `signed "${signoff}" but the candidate name is "${name || "unknown"}"`
        : "no name found below the sign-off",
    nameOk ? null : `Sign with the candidate's full name${name ? `: ${name}` : ""}. Never invent a name.`
  );

  const draftNorm = normHeading(draft);
  const missingHeadings = contract.headings.filter((h) => !draftNorm.includes(normHeading(h)));
  let orderOk = true;
  let lastPos = -1;
  for (const h of contract.headings) {
    const pos = draftNorm.indexOf(normHeading(h));
    if (pos === -1) continue;
    if (pos < lastPos) orderOk = false;
    lastPos = pos;
  }
  add(
    missingHeadings.length === 0 && orderOk ? "PASS" : "FAIL",
    "Prompt headings",
    contract.headings.length === 0
      ? "no headings parsed from prompt; template structure not enforced"
      : missingHeadings.length
        ? `missing: ${missingHeadings.join("; ")}`
        : orderOk
          ? `all ${contract.headings.length} prompt heading(s) present in order`
          : "all prompt headings present but out of order",
    missingHeadings.length === 0 && orderOk
      ? null
      : `Use the client prompt's headings verbatim and in order: ${contract.headings.join(" → ")}.`
  );

  const leaked = (asText(draft).replace(/\[([^\[\]\n]{1,160})\]\([^)\n]{1,300}\)/g, " ").match(/\[[^\[\]\n]{1,120}\]/g) || []).slice(0, 6);
  add(
    leaked.length === 0 ? "PASS" : "FAIL",
    "No placeholder brackets",
    leaked.length === 0 ? "no square-bracket placeholders remain" : `unresolved: ${leaked.map((x) => oneLine(x, 60)).join(", ")}`,
    leaked.length === 0 ? null : "Replace every `[...]` block with grounded content; for unresolved optional contact fields, omit the field."
  );

  const expectedContacts = uniq(contract.contactLines.flatMap((line) => line.split("|").map((s) => s.trim())).filter(Boolean));
  const draftLower = asText(draft).toLowerCase();
  const missingContacts = expectedContacts.filter((value) => !draftLower.includes(value.toLowerCase()));
  const badContacts = unsupportedContactTokens(draft, `${resume}\n${clarifications}`, contract.contactLines);
  const contactOk = missingContacts.length === 0 && badContacts.length === 0;
  add(
    contactOk ? "PASS" : "FAIL",
    "Contact footer",
    contactOk
      ? expectedContacts.length
        ? `all ${expectedContacts.length} resolved contact detail(s) present; no invented contacts`
        : "no resolved contact details required; no invented contacts"
      : [missingContacts.length ? `missing: ${missingContacts.join(", ")}` : "", badContacts.length ? `not in resume/clarifications: ${badContacts.join(", ")}` : ""].filter(Boolean).join("; "),
    contactOk ? null : "Use exactly the resolved contact footer lines from the prompt contract, or omit optional fields that are not in the resume; never invent phone, email or URLs."
  );

  const unsupportedClaims = contract.claims.filter((c) => c.status === "NOT EVIDENCED");
  const copiedClaims = [];
  for (const claim of unsupportedClaims) {
    const shingles = promptQuoteShingles(claim.sentence, 5);
    const hit = shingles.find((s) => asText(draft).toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").includes(s));
    if (hit) copiedClaims.push(oneLine(claim.sentence, 100));
  }
  add(
    copiedClaims.length === 0 ? "PASS" : "FAIL",
    "Prompt claims",
    copiedClaims.length === 0
      ? unsupportedClaims.length
        ? `${unsupportedClaims.length} unsupported prompt claim(s) not repeated as fact`
        : "no unsupported prompt claims to repeat"
      : `unsupported prompt claim repeated: ${copiedClaims.join(" | ")}`,
    copiedClaims.length === 0 ? null : "Delete or rewrite the unsupported prompt claim using evidence from the cross-section; never present it as fact."
  );

  const directTerms = uniq(analysis.requirements.filter((r) => r.status === "DIRECT" || r.status === "ADJACENT").flatMap((r) => r.matched));
  const usedTerms = directTerms.filter((term) => draftLower.includes(term.toLowerCase()) || (term === "RAG / retrieval" && /\b(?:rag|retrieval)\b/i.test(draft)) || (term === "MLOps / LLMOps" && /\b(?:mlops|llmops)\b/i.test(draft)));
  const alignmentOk = directTerms.length === 0 || usedTerms.length > 0;
  add(
    alignmentOk ? "PASS" : "FAIL",
    "Cross-section alignment",
    directTerms.length === 0
      ? "no direct terms available in the cross-section"
      : alignmentOk
        ? `${usedTerms.length}/${directTerms.length} direct evidence term(s) reflected (${usedTerms.slice(0, 6).join(", ")})`
        : `none of the direct evidence terms appear in the letter (${directTerms.slice(0, 6).join(", ")})`,
    alignmentOk ? null : "Build the alignment block from the cross-section's DIRECT and ADJACENT rows: name the matching capability and support it with the quoted resume evidence."
  );

  const adjacentOnlyTerms = analysis.requirements.flatMap((r) => r.adjacent.map((item) => item.replace(/\s+\(adjacent:.*$/, "")));
  const gapTerms = uniq([...analysis.requirements.flatMap((r) => r.missing), ...adjacentOnlyTerms]);
  const gapClaims = [];
  if (gapTerms.length) {
    const sentences = asText(draft).split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
    for (const sentence of sentences) {
      for (const term of gapTerms) {
        if (!new RegExp(`\\b${escapeRe(term)}\\b`, "i").test(sentence)) continue;
        if (/\b(?:not|no|without|rather than|adjacent|different|gap|familiar|transfer|instead|yet|missing|omit|no direct)\b/i.test(sentence)) continue;
        if (claimsTermDirectly(sentence, term)) {
          gapClaims.push(`${term}: "${oneLine(sentence, 100)}"`);
        }
      }
    }
  }
  const gapHonest = gapClaims.length === 0;
  add(
    gapHonest ? "PASS" : "FAIL",
    "Gap honesty",
    gapHonest ? (gapTerms.length ? `no direct claim for gap term(s): ${gapTerms.slice(0, 6).join(", ")}` : "no gap terms to guard") : gapClaims.slice(0, 2).join(" | "),
    gapHonest ? null : "Remove the direct claim for the gap term. Use only the adjacent evidence or omit the gap; never imply exact tool experience."
  );

  const inventedTools = unsupportedTools(draft, `${resume}\n${jd}\n${clarifications}`);
  add(
    inventedTools.length === 0 ? "PASS" : "FAIL",
    "Tool grounding",
    inventedTools.length === 0 ? "every named tool/technology appears in the resume, JD or clarifications" : `not in resume, JD or clarifications: ${inventedTools.join(", ")}`,
    inventedTools.length === 0 ? null : "Remove each tool or technology that does not appear in the resume, JD or clarifications; never invent tool experience to fill a block."
  );

  const cliches = hits(CLICHES, draft);
  add(
    cliches.length === 0 ? "PASS" : "FAIL",
    "Clichés / hype",
    cliches.length === 0 ? "none" : cliches.join("; "),
    cliches.length === 0 ? null : "Replace each cliché with a concrete resume fact; keep the prompt's requested tone."
  );

  const speculation = hits(SPECULATION, draft);
  add(
    speculation.length === 0 ? "PASS" : "FAIL",
    "Company-directed speculation",
    speculation.length === 0 ? "none" : speculation.join("; "),
    speculation.length === 0 ? null : "Delete every invented company problem, internal plan, first-30/60/90-day promise and piece of advice."
  );

  const apologetic = hits(HARD_APOLOGY, draft);
  add(
    apologetic.length === 0 ? "PASS" : "FAIL",
    "Apologetic / self-deprecating language",
    apologetic.length === 0 ? "none" : apologetic.join("; "),
    apologetic.length === 0 ? null : "Name a gap once, without apology; do not use `fast learner`, `willing to learn` or `although I haven't`."
  );

  const allowedExtra = contract.contactLines.join("\n");
  const computedYears = analysis.resumeInfo.years;
  const extraKeys = computedYears > 0 ? [`|${computedYears}|`] : [];
  const unsupported = unsupportedNumbers(draft, `${resume}\n${clarifications}\n${allowedExtra}`, extraKeys);
  if (!isMeaningful(resume, 40)) {
    add("FAIL", "Zero-fabrication (numbers)", "resume not supplied — every number in the letter is unverified", "Supply the full resume text in `resume` so the zero-fabrication check can run.");
  } else {
    add(
      unsupported.length === 0 ? "PASS" : "FAIL",
      "Zero-fabrication (numbers)",
      unsupported.length === 0 ? "every number, unit and currency in the draft traces to the resume, clarifications or resolved contact details" : unsupported.slice(0, 5).map((h) => h.snippet).join(" | "),
      unsupported.length === 0 ? null : "Replace each unsupported number with the exact figure from the resume or clarifications, or remove it. Never round, rescale or change the unit."
    );
  }

  const blocks = asText(draft).split(/\n\s*\n/).map((b) => b.trim()).filter((b) => b.length > 25);
  const structureOk = blocks.length >= 2 || contract.headings.length >= 2;
  add(
    structureOk ? "PASS" : "FAIL",
    "Structure",
    structureOk ? `${blocks.length} body block(s) around the salutation and sign-off` : "letter is too thin to form a complete letter",
    structureOk ? null : "Complete the client prompt's template blocks; keep the salutation and sign-off as separate lines."
  );

  const prose = proseBlocks(draft, 10);
  const proseWords = prose.reduce((n, p) => n + words(p), 0);
  const proseSentences = prose.reduce((n, p) => n + sentenceCount(p), 0);
  const avg = proseSentences > 0 ? Number((proseWords / proseSentences).toFixed(1)) : 0;
  const readable = avg === 0 || avg <= 28;
  add(
    readable ? "PASS" : "WARN",
    "Readability",
    `${avg} words/sentence across prose (aim <= 28)`,
    readable ? null : "Split the longest sentences; keep the tone direct and engineering-led."
  );

  const failed = checks.filter((c) => c.status === "FAIL").length;
  const verdict = failed === 0 ? "APPROVED" : `CHANGES NEEDED (${failed})`;
  const out = [
    `COVER LETTER REVIEW — ${verdict}`,
    "",
    `Mode: client prompt | Stats: ${count} words (target ${range.min}-${range.max}${contract.wordRange ? "" : ", prompt-mode default"}) | ${contract.headings.length} required heading(s) | ${contract.placeholders.length} prompt placeholder(s) | ${analysis.requirements.length} JD requirement(s) | ${usedTerms.length}/${directTerms.length} direct term(s) used`,
    "",
    "CHECKS",
    ...checks.map((c) => `[${c.status}] ${c.label}: ${c.detail}`),
  ];
  if (fixes.length) out.push("", "FIX LIST (apply exactly; keep everything that passes)", ...fixes.map((f, i) => `${i + 1}. ${f}`));
  out.push("", "DRAFT UNDER REVIEW", "--- DRAFT START ---", safeInput(draft), "--- DRAFT END ---");
  return out.join("\n");
}

function buildReview(args, ctx) {
  if (isPromptMode(args)) return buildPromptReview(args, ctx);
  return buildDefaultReview(args, ctx);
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

      // Client-prompt mode: the prompt is supplied at call time and controls
      // format, structure, tone and length. It bypasses the default
      // clarification gate and returns a prompt-specific brief + cross-section.
      if (isPromptMode(a)) {
        if (typeof ctx.introspect === "function") ctx.introspect(`${caller}: client-prompt mode — building cross-section and prompt brief`);
        return buildPromptBrief(a, ctx);
      }
      const rawPrompt = promptText(a);
      if (rawPrompt && /^<[^>]+>$|^\[(?:paste|insert)\b/i.test(rawPrompt)) {
        return "COVER LETTER SKILL - INPUT NEEDED: the `prompt` looks like a placeholder. Paste the full client prompt/template.";
      }

      if (!hasClarifications(a)) {
        const round = clarificationRound(a, ctx);
        if (typeof ctx.introspect === "function") ctx.introspect(`${caller}: asking ${round.questions.length} clarification question(s) before drafting`);
        return buildClarificationRequest(round);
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
