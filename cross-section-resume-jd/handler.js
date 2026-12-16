// cross-section-resume-jd — AnythingLLM custom agent skill
// Cross-sections a resume (candidate context) with a job description (role
// context) and an optional client-supplied prompt. It returns an evidence
// matrix with exact resume quotes, direct / adjacent / gap statuses, prompt
// contract parsing, placeholder resolution and a claims audit. The output is
// designed to be passed to write-cover-letter as `crossSection`.
// Self-contained: no shared files, no packages.
"use strict";

const MAX_REQUIREMENTS = 24;
const MAX_PRIORITIES = 8;
const MAX_QUOTE = 220;
const MAX_RESUME_CHARS = 80000;
const MAX_JD_CHARS = 80000;
const MAX_PROMPT_CHARS = 40000;
const MAX_CLARIFICATIONS_CHARS = 20000;

// [label, matcher, adjacency group]. A group gives adjacent evidence only;
// it never turns an unproven tool into a direct match.
const SKILL_DEFS = [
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
  ["Infrastructure as Code", /\b(?:infrastructure as code|iac)\b/i, "iac"],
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
  ["Reliability", /\b(?:reliability|reliable|site reliability|reliability engineering|sre|error budget|slo|sla)\b/i, "reliability"],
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
  ["Architecture", /\b(?:architecture|architectural|system design|systems design)\b/i, "architecture"],
  ["FinOps", /\bfinops\b/i, "cost"],
  ["Cost optimization", /\bcost opti[sz]ation\b|\bcloud (?:cost|spend)\b|\binfrastructure spend\b|\bbudget\b/i, "cost"],
  ["Security", /\bsecurity\b|\bsecure\b/i, "security"],
  ["IAM", /\biam\b|\bidentity and access\b/i, "security"],
  ["OAuth", /\boauth\b|\bsso\b|\bsaml\b/i, "security"],
  ["SOC 2", /\bsoc ?2\b/i, "security"],
  ["ISO 27001", /\biso ?27001\b/i, "security"],
  ["Penetration testing", /\bpen(?:etration)? test/i, "security"],
  ["AI governance", /\b(?:ai governance|responsible ai|model governance|ai (?:risk|guardrails?|safety|assurance))\b/i, "governance"],
  ["Data governance", /\b(?:data governance|data quality|data lineage|data catalog(?:ue)?)\b/i, "governance"],
  ["Machine learning", /\bmachine learning\b|\bml\b/i, "ml"],
  ["LLM", /\bllms?\b|\blarge language models?\b|\bgenerative ai\b|\bgenai\b/i, "ml"],
  ["MLOps / LLMOps", /\b(?:mlops|llmops|model ops|model lifecycle|model deployment|model serving)\b/i, "ml"],
  ["Agentic AI", /\b(?:agentic|ai agents?|agent workflows?|multi[- ]agent)\b/i, "ml"],
  ["RAG / retrieval", /\b(?:rag|retrieval(?:[- ]augmented)?|vector (?:db|database|store|search)|embeddings?|semantic search|hybrid search)\b/i, "ml"],
  ["PyTorch", /\bpytorch\b/i, "ml"],
  ["TensorFlow", /\btensorflow\b/i, "ml"],
  ["Data engineering", /\bdata engineering\b|\bdata pipelines?\b|\betl\b|\belt\b/i, "data-eng"],
  ["Analytics", /\banalytics\b|\bbusiness intelligence\b/i, "analytics"],
  ["Platform engineering", /\b(?:platform engineering|internal developer platform|developer platform|idp)\b/i, "platform"],
  ["Platform strategy", /\bplatform (?:strategy|roadmap|standards?|ownership)\b/i, "leadership"],
  ["Product strategy", /\bproduct strategy\b|\bproduct roadmap\b/i, "product"],
  ["Roadmapping", /\broadmaps?\b/i, "product"],
  ["Stakeholder management", /\bstakeholders?\b/i, "leadership"],
  ["Mentoring", /\bmentor(?:ing|ed|s)?\b/i, "leadership"],
  ["Team management", /\b(?:manage|managing|managed|lead|leading|led) (?:a )?(?:team|engineers|architects|developers)\b|\bpeople management\b/i, "leadership"],
  ["Technical leadership", /\b(?:technical leadership|tech lead|architectural ownership|engineering standards?|platform standards?)\b/i, "leadership"],
  ["Hiring", /\bhiring\b|\brecruit(?:ing|ment)?\b/i, "leadership"],
  ["Cross-functional", /\bcross[- ]functional\b/i, "leadership"],
  ["Cross-team enablement", /\bcross[- ]team\b|\benablement\b|\benabl(?:e|ing) (?:teams|delivery|engineers)\b/i, "leadership"],
  ["AI-SDLC", /\b(?:ai[- ]sdlc|secure sdlc|sdlc|software development lifecycle)\b/i, "engineering"],
  ["Testing / evaluation", /\b(?:evaluation|evals?|test strategy|automated testing|unit tests?|integration tests?)\b/i, "engineering"],
  ["Communication", /\bcommunication\b|\bwritten and verbal\b/i, "soft"],
  ["Problem solving", /\bproblem[- ]solving\b|\banalytical\b/i, "soft"],
  ["Degree", /\b(?:bachelor|master|phd|doctorate|degree)\b/i, "education"],
  ["English", /\benglish\b/i, "language"],
];

const SKILL_GROUPS = new Map();
for (const [name, , group] of SKILL_DEFS) {
  if (!SKILL_GROUPS.has(group)) SKILL_GROUPS.set(group, []);
  SKILL_GROUPS.get(group).push(name);
}

const SOFT_TERMS = new Set(["Communication", "Problem solving", "Stakeholder management", "Cross-functional"]);
const STATUS_RANK = { GAP: 0, UNVERIFIED: 1, ADJACENT: 2, DIRECT: 3 };

const STOPWORDS = new Set(
  ("a an and are as at be been being but by can could do does for from had has have if in into is it its may might more most must needed of on or our over per please plus required requirements role should so some such than that the their them then there these they this those through to under up us use used using via was we were what when where which while who will with within without work working years year you your candidate ideal successful strong ability experience skills skill knowledge excellent good great familiarity understanding background proven demonstrated hands-on etc").split(/\s+/)
);

const HEADING_MUST = /^(?:must[- ]haves?|requirements?|required(?: qualifications?| skills?)?|qualifications?|what (?:you(?:'| wi)ll need|we(?:'re| are) looking for)|essential(?: requirements)?|minimum(?: requirements?| qualifications?)?|you have|who you are|about you|your profile|experience(?: required)?|skills?(?: and| &)? experience)\b/i;
const HEADING_NICE = /^(?:nice[- ]to[- ]haves?|preferred(?: qualifications)?|bonus(?: points)?|desirable|good to have|advantage(?:ous)?|plus(?:es)?)\b/i;
const HEADING_STOP = /^(?:role summary|key responsibilities|responsibilities|what you(?:'| wi)ll do|the role|in this role|day[- ]to[- ]day|benefits?|perks?|benefits and package|compensation|salary|pay|location|work mode|employment type|job type|contract type|seniority|posted|closes|closing date|deadline|department|reporting to|start date|about(?: (?:us|the (?:company|team|role|role)))?|why (?:join|work)|how to apply|hiring process|tools mentioned|skills and technologies|technical stack|tech stack|missing information|full job description|extraction notes|source|equal opportunity|our (?:mission|values))\b/i;
const HEADING_PRIORITY = /^(?:key responsibilities|responsibilities|what you(?:'| wi)ll do|the role|in this role|day[- ]to[- ]day|role summary|about the role|about the team|your mission|the opportunity|how you(?:'| wi)ll make an impact|what success looks like)\b/i;
const REQUIREMENT_CUE = /\b(?:must|required|requirements?|experience|proficien\w*|knowledge|familiar\w*|ability|skills?|expertise|background|degree|years?|hands[- ]on|track record|understanding|working with|competenc\w*|certif\w*)\b/i;
const NON_REQUIREMENT = /\b(?:days? (?:holiday|annual leave|pto)|pension|private (?:health|medical)|health(?:care| insurance)|dental|vision|life insurance|bonus (?:scheme|pay|package|potential)|equity|stock options|cycle to work|season ticket|gym|wellness|to apply|apply (?:now|via|at|through)|email your|send your|contact us|equal opportunity|reasonable adjustments|visa sponsorship is not)\b/i;

const SIGNOFF_LINE = /^(?:sincerely|sincerely yours|kind regards|best regards|warm regards|regards|yours sincerely|yours faithfully|yours truly|best wishes|all the best|thanks|many thanks|cheers)[,]?$/i;
const SALUTATION_LINE = /^\s*(?:[-*>]\s*)?(Dear\b[^\n]{0,140}|To Whom It May Concern[,:]?|Hi\b[^\n,]{1,80},?|Hello\b[^\n,]{1,80},?)\s*$/i;
const INSTRUCTION_PLACEHOLDER = /\b(?:synthesi[sz]e|capture|map(?:ping)?|state|show(?:ing)?|write|explain|note|optional|concise|sentences?|bullet|lines?|tailor(?:ed)?|from the (?:jd|resume)|based on the (?:jd|resume)|e\.g\.|such as|if (?:the|a|you)|where (?:a|the)|open to|proof from|mapping .* (?:to|from)|priorities from|expectations from|aligned to)\b/i;

const DOMAINS = [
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

// ---------------------------------------------------------------- primitives

function asText(value) {
  return String(value == null ? "" : value).replace(/\r\n?/g, "\n").trim();
}

function capText(value, max) {
  const text = asText(value);
  return text.length > max ? text.slice(0, max) : text;
}

// Neutralise delimiter lines supplied by the user so pasted text cannot forge
// a second envelope around the prompt.
function safeInput(value) {
  return asText(value).replace(/^\s*---\s*(?:RESUME|JOB DESCRIPTION|ASSESSMENT|DRAFT|CLARIFICATIONS|PROMPT|CROSS-SECTION)\s+(?:START|END)\s*---\s*$/gim, "[delimiter removed]");
}

function oneLine(value, max = 300) {
  return asText(value).replace(/\s+/g, " ").trim().slice(0, max);
}

function uniq(values) {
  return [...new Set(values.filter((value) => value !== "" && value != null))];
}

function words(text) {
  return asText(text).replace(/\*\*/g, "").split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

function isMeaningful(value, min = 40) {
  const text = asText(value);
  if (text.length < min) return false;
  if (looksLikePlaceholderTag(text)) return false;
  if (/\[(?:paste|insert|your|add)\b[^\]]*\](?!\s*\()/i.test(text)) return false;
  if (/lorem ipsum/i.test(text)) return false;
  return true;
}

function looksLikePlaceholderTag(text) {
  if (text.length > 400) return false;
  const tags = text.match(/<[^>\n]{0,200}>/g) || [];
  if (!tags.length) return false;
  const fake = tags.some((tag) => /^<\s*(?:paste|insert|add|resume|cv|job|description|page|url|text|prompt)\b[^>]*>$/i.test(tag));
  if (!fake) return false;
  return text.replace(/<[^>\n]{0,200}>/g, "").trim().length < 80;
}

function cleanLine(line) {
  return oneLine(line, 400)
    .replace(/<[^>]{0,200}>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\*\*/g, "")
    .replace(/^[\s#>*•·▪◦●\-–—]+/, "")
    .trim();
}

function quoteLine(line) {
  return oneLine(String(line).replace(/^[-*•]\s+/, "").replace(/"/g, "'"), MAX_QUOTE);
}

function shortText(text, max = 120) {
  return oneLine(text, max).replace(/[.;,\s]+$/, "");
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

function keywords(text) {
  const out = [];
  for (const raw of asText(text).toLowerCase().match(/[a-z][a-z0-9+#./-]{2,}/g) || []) {
    const token = raw.replace(/[./-]+$/, "");
    if (token.length < 3 || STOPWORDS.has(token)) continue;
    out.push(token);
  }
  return uniq(out);
}

function requiredYears(text) {
  const m = asText(text).match(/\b(\d{1,2})\+?\s*(?:years?|yrs?)\b/i);
  if (!m) return 0;
  const n = Number(m[1]);
  return n >= 1 && n <= 40 ? n : 0;
}

// ------------------------------------------------------------------ prompt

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

function parseSalutationRaw(prompt) {
  const lines = stripInlineCode(prompt).split("\n");
  for (const raw of lines) {
    const line = raw.trim().replace(/^>\s*/, "");
    const m = line.match(SALUTATION_LINE);
    if (m) return oneLine(m[1].replace(/[,:]$/, ""), 140);
  }
  const stripped = stripInlineCode(prompt);
  let m = stripped.match(/\b(Dear\s+(?:\[[^\]\n]{1,100}\]|[A-Z][A-Za-z .'’-]{1,60}))\s*[,:]/);
  if (m) return oneLine(m[1], 140);
  m = stripped.match(/\b(Dear\s+[^.\n]{1,100}?)[,]\s*(?:\n|$)/);
  return m ? oneLine(m[1], 140) : "";
}

function resolveSalutation(raw, ctx) {
  const text = oneLine(raw, 140);
  if (!text) return { raw: "", resolved: "", source: "not stated in prompt" };
  const bracket = text.match(/\[([^\]\n]{1,120})\]/);
  if (!bracket) {
    const fixed = text.replace(/^dear\s+/i, "").replace(/[,:]$/, "").trim() || "Hiring Team";
    return { raw: text, resolved: `Dear ${fixed},`, source: "prompt salutation" };
  }
  const alternatives = bracket[1].split(/\s*[\/|]\s*|\s+or\s+/i).map((s) => s.trim()).filter(Boolean);
  const source = `${ctx && ctx.resume ? ctx.resume : ""}\n${ctx && ctx.jd ? ctx.jd : ""}\n${ctx && ctx.clarifications ? ctx.clarifications : ""}`.toLowerCase();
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
  return {
    raw: text,
    resolved: `Dear ${best},`,
    source: `prompt alternatives (${alternatives.join(" / ")})`,
  };
}

function parseSignoff(prompt) {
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

function extractPlaceholders(prompt) {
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

function placeholderKind(raw) {
  const p = raw.toLowerCase();
  if (INSTRUCTION_PLACEHOLDER.test(p) || raw.length > 90) return "instruction";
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
  const lines = asText(resume).split("\n").map((line) => cleanLine(line)).filter(Boolean).slice(0, 6);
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
        const line = cleanLine(lines[i]);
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

function extractContacts(text, firstLinesOnly = false) {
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
  };
}

function extractLocation(text) {
  const lines = asText(text).split("\n").map((line) => cleanLine(line)).filter(Boolean).slice(0, 12);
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
  if (cityState_official(cityState)) return `${cityState[1]}, ${cityState[2]}`;
  return "";
}

function cityState_official(m) {
  return Boolean(m && m[1] && m[2]);
}

const EXPERIENCE_HEADING =
  /^(?:work\s+)?(?:experience|employment(?:\s+history)?|work history|professional experience|career history|professional background)\b/i;
const EDUCATION_HEADING =
  /^(?:education|academic|qualifications?|certifications?|licen[cs]es?|training|courses?|projects?|skills|awards?|publications?|volunteering|interests?|languages?)\b/i;

function experienceText(resume) {
  const lines = asText(resume).split("\n");
  const start = lines.findIndex((line) => {
    const clean = cleanLine(line);
    return EXPERIENCE_HEADING.test(clean) && clean.split(/\s+/).length <= 5 && !/\bwith\b/i.test(clean);
  });
  if (start === -1) {
    return lines
      .filter((line) => !EDUCATION_HEADING.test(cleanLine(line)))
      .filter((line) => !/\b(?:bachelor|master|bsc|msc|mba|phd|doctorate|degree|certified|certification|university|college|school|graduated)\b/i.test(line))
      .join("\n");
  }
  const out = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = cleanLine(lines[i]);
    if (!line) continue;
    if (EDUCATION_HEADING.test(line) && line.split(/\s+/).length <= 5) break;
    out.push(line);
  }
  return out.join("\n");
}

function yearIntervals(text) {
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

function yearsExperience(resume) {
  const text = asText(resume);
  const explicit = [...text.matchAll(/\b(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b/gi)]
    .map((m) => Number(m[1]))
    .filter((n) => n > 0 && n < 60);
  return Math.max(0, ...explicit, yearIntervals(experienceText(text)));
}

const RESUME_HEADING = /^(?:experience|professional experience|work experience|employment(?: history)?|education|skills|technical skills|core skills|projects?|certifications?|summary|profile|about|contact|achievements|publications|awards|interests|languages|tools|technologies)\b/i;

function extractResumeInfo(resume) {
  const rawLines = asText(resume).split("\n").map((line) => line.trim()).filter(Boolean);
  const contacts = extractContacts(resume, true);
  const name = extractResumeName(resume);
  const location = extractLocation(resume);
  const years = yearsExperience(resume);
  const evidenceLines = [];
  let firstContentSeen = false;
  for (const raw of rawLines) {
    const line = cleanLine(raw);
    if (!line || line.length < 3) continue;
    const isFirst = !firstContentSeen;
    firstContentSeen = true;
    if (isFirst && name && line.startsWith(name) && /\s[—–|]\s|,\s/.test(line)) continue;
    if (/^(?:[A-Z][A-Z /&+-]{2,40})$/.test(line) && !/[a-z]/.test(line)) continue;
    if (RESUME_HEADING.test(line) && line.split(/\s+/).length <= 3) continue;
    if (/@|https?:\/\/|www\.|\b(?:linkedin|github)\.com\//i.test(line)) continue;
    if (/^\+?\d[\d\s().-]{7,}$/.test(line)) continue;
    if (!/\p{L}/u.test(line)) continue;
    evidenceLines.push(oneLine(line, 320));
  }
  return { name, location, years, contacts, evidenceLines, rawLines };
}

// ------------------------------------------------------------------ context

function roleCompanyFromJd(jd) {
  const lines = asText(jd).split("\n").map((line) => cleanLine(line)).filter(Boolean);
  let role = "";
  let company = "";
  const roleWords = /\b(?:engineer|engineering|architect|developer|programmer|manager|director|lead|principal|staff|senior|junior|analyst|designer|scientist|researcher|consultant|specialist|officer|administrator|coordinator|executive|president|head|vp|chief|intern|associate|assistant|writer|editor|producer|marketer|recruiter|accountant|lawyer|nurse|teacher|technician|supervisor|owner|founder|operator|planner|strategist|auditor|controller)\b/i;
  const cleanRole = (value) => oneLine(value, 100)
    .replace(/^we(?:'re| are) (?:hiring|looking for|seeking) (?:a|an)?\s*/i, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/^[\s\-–—:]+/, "")
    .replace(/[\s\-–—|.,;:]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  const cleanCompany = (value) => oneLine(value, 100)
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s*[.·]\s*(?:requirements?|responsibilities|about|the role|what you)\b.*$/i, " ")
    .replace(/\b(?:remote|hybrid|on[- ]?site|full[- ]time|part[- ]time|contract|permanent|temporary|internship)\b/gi, " ")
    .replace(/^[\s\-–—:]+/, "")
    .replace(/[\s\-–—|.,;:]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  for (const line of lines.slice(0, 30)) {
    let m = line.match(/^(?:job title|role|position|title)\s*[:\-–—]\s*(.{2,110})$/i);
    if (m && !role) role = cleanRole(m[1]);
    m = line.match(/^(?:company|employer|organi[sz]ation)\s*[:\-–—]\s*(.{2,110})$/i);
    if (m && !company) company = cleanCompany(m[1]);
    if (role && company) break;
  }
  if (role && company) return { role, company };

  for (const line of lines.slice(0, 12)) {
    let m = line.match(/^(.{2,90}?)\s+(?:at|@)\s+([A-Z][^,;|—–]{1,60})$/);
    if (m) {
      if (!role) role = cleanRole(m[1]);
      if (!company) company = cleanCompany(m[2]);
    }
    if (!role) {
      m = line.match(/^(?:we(?:'re| are)\s+)?(?:hiring|looking for|seeking)\s+(?:a|an)?\s*(.{2,80}?)(?:\s+to\s+|\s+who\s+|[,.;]|$)/i);
      if (m) role = cleanRole(m[1]);
    }
    if (!role) {
      m = line.match(/^(.{2,60}?)\s+is hiring\s+(?:a|an)?\s*(.{2,80}?)(?:\s+(?:to|in|for|at)\s+|[,.;]|$)/i);
      if (m) {
        if (!company) company = cleanCompany(m[1]);
        role = cleanRole(m[2]);
      }
    }
    if (!role) {
      m = line.match(/^(.{2,90}?)\s+[—–|]\s+(.+)$/);
      if (m) {
        const left = cleanRole(m[1]);
        const right = cleanRole(m[2]);
        if (roleWords.test(right) && !roleWords.test(left)) {
          role = right;
          if (!company) company = cleanCompany(m[1]);
        } else {
          role = left;
          if (!company) company = cleanCompany(m[2]);
        }
      }
    }
    if (role && company) break;
  }
  if (!role) {
    const first = lines[0] || "";
    if (first.split(/\s+/).filter(Boolean).length <= 14 && !/[.!?]$/.test(first)) {
      const rawRole = first.split(/[—–|]/)[0].trim();
      const paren = rawRole.match(/^(.+?)\s*\(([^)]{2,80})\)\s*$/);
      role = cleanRole(paren ? paren[1] : rawRole);
    }
  }
  return { role: role || "Not stated", company: company || "Not stated" };
}

function detectWorkMode(text) {
  const source = asText(text);
  const negatedRemote = /\b(?:not|no|non)[- ]remote\b|\bremote (?:is )?not (?:available|offered|possible)\b/i.test(source);
  if (/\bhybrid\b/i.test(source)) return "Hybrid";
  if (/\bremote\b/i.test(source) && !negatedRemote) return "Remote";
  if (/\bon[- ]?site\b/i.test(source)) return "On-site";
  return "Not stated";
}

function detectEmployment(text) {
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

function extractJdContext(jd) {
  const text = asText(jd);
  const labelled = {};
  for (const raw of text.split("\n")) {
    const line = cleanLine(raw);
    const m = line.match(/^(role|company|location|work mode|employment type|seniority)\s*:\s*(.+)$/i);
    if (m) labelled[m[1].toLowerCase()] = oneLine(m[2], 120);
  }
  const fallback = roleCompanyFromJd(text);
  const firstLines = text.split("\n").map((line) => cleanLine(line)).filter(Boolean).slice(0, 6).join(" | ");
  const role = labelled.role && labelled.role !== "Not stated" ? labelled.role : fallback.role;
  const company = labelled.company && labelled.company !== "Not stated" ? labelled.company : fallback.company;
  let location = labelled.location && labelled.location !== "Not stated" ? labelled.location : "";
  if (!location) {
    const first = text.split("\n").map((line) => cleanLine(line)).filter(Boolean)[0] || "";
    const paren = first.match(/\(([^)]{2,80})\)/);
    if (paren && /\b(?:remote|hybrid|on[- ]?site)\b|,/i.test(paren[1])) {
      location = oneLine(paren[1].replace(/\b(?:remote|hybrid|on[- ]?site|full[- ]time|part[- ]time|permanent|contract)\b/gi, " ").replace(/^[\s,|-]+|[\s,|-]+$/g, ""), 80);
    }
  }
  if (!location) {
    const labelledLoc = text.match(/^(?:based in|work location|office)\s*[:\-–—]\s*(.+)$/im);
    if (labelledLoc) location = oneLine(labelledLoc[1], 80);
  }
  const workMode = labelled["work mode"] && labelled["work mode"] !== "Not stated" ? labelled["work mode"] : detectWorkMode(firstLines || text.slice(0, 500));
  const employment = detectEmployment(labelled["employment type"] || `${firstLines}\n${text.slice(0, 600)}`);
  let seniority = labelled.seniority && labelled.seniority !== "Not stated" ? labelled.seniority : "";
  if (!seniority) {
    const m = `${role}\n${firstLines}`.match(/\b(Intern|Junior|Mid[- ]level|Senior|Staff|Lead|Principal|Manager|Head|Director|VP|Chief|CTO|CIO|COO)\b/i);
    seniority = m ? m[1] : "Not stated";
  }
  const domainDef = DOMAINS.find(([, re]) => re.test(text));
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

// -------------------------------------------------------------- requirement

function cleanHeading(line) {
  return oneLine(line, 400)
    .replace(/<[^>]{0,200}>/g, " ")
    .replace(/\*\*/g, "")
    .replace(/^[\s#>*•·▪◦●\-–—]+/, "")
    .trim();
}

function headingKind(line) {
  const text = oneLine(line, 120).replace(/^#+\s*/, "").replace(/\*+/g, "").replace(/:$/, "").trim();
  if (!text || text.split(/\s+/).length > 7) return "";
  if (/\d/.test(text) || /[.!?]$/.test(text)) return "";
  if (/\b(?:strong|proven|hands[- ]on|excellent|ability to|experience (?:with|in)|knowledge of|familiar(?:ity)? with|proficien\w*|years?)\b/i.test(text)) return "";
  if (HEADING_NICE.test(text)) return "nice";
  if (HEADING_MUST.test(text)) return "must";
  if (HEADING_PRIORITY.test(text)) return "priority";
  if (HEADING_STOP.test(text)) return "stop";
  return "";
}

function splitInline(text) {
  const out = [];
  for (const chunk of asText(text).split(/[;•]/)) {
    const commaParts = chunk.split(/,\s*(?:and\s+)?(?=[A-Z0-9])/);
    const parts = [];
    for (const part of commaParts) {
      const andParts = part.split(/\s+and\s+(?=[A-Z0-9])/);
      if (andParts.length === 2 && andParts.every((p) => SKILL_DEFS.some(([, re]) => re.test(p)))) parts.push(...andParts);
      else parts.push(part);
    }
    if (parts.length >= 3 || (parts.length === 2 && parts.every((p) => p.trim().length >= 8))) out.push(...parts);
    else out.push(chunk);
  }
  return out;
}

function extractRequirements(jd) {
  const seen = new Set();
  const out = [];
  let section = "";
  const add = (raw, kind, inline) => {
    if (out.length >= MAX_REQUIREMENTS * 2) return;
    const text = oneLine(raw, 300).replace(/^[-–—:;,\s]+/, "").replace(/[.;,\s]+$/, "").trim();
    if (text.length < 3) return;
    const pieces = inline ? splitInline(text) : [text];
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
    const line = cleanHeading(raw);
    if (!line) continue;
    const inline = line.match(/^([A-Za-z][A-Za-z /&'()-]{2,60}):\s*(.+)$/);
    if (inline) {
      const kind = headingKind(inline[1]);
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
    const heading = headingKind(line);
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
  const must = out.filter((item) => item.kind === "must");
  const nice = out.filter((item) => item.kind === "nice");
  return [...must, ...nice].slice(0, MAX_REQUIREMENTS);
}

function extractPriorities(jd) {
  const out = [];
  const seen = new Set();
  let section = "";
  let introAdded = false;
  let headingSeen = false;
  const add = (raw) => {
    if (out.length >= MAX_PRIORITIES) return;
    let text = oneLine(raw, 280).replace(/^[-–—:;,\s]+/, "").replace(/[.;,\s]+$/, "").trim();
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
    const line = cleanHeading(raw);
    if (!line) continue;
    if (/^(?:role|company|location|work mode|employment type|seniority|salary|posted|closes|source)\s*:/i.test(line)) continue;

    const inline = line.match(/^([A-Za-z][A-Za-z /&'()-]{2,60}):\s*(.+)$/);
    if (inline) {
      const kind = headingKind(inline[1]);
      if (kind) {
        section = kind === "priority" ? "priority" : "stop";
        headingSeen = true;
        if (kind === "priority") add(inline[2]);
        continue;
      }
    }
    const heading = headingKind(line);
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

// ---------------------------------------------------------------- matching

function skillRegex(label) {
  const found = SKILL_DEFS.find(([name]) => name === label);
  return found ? found[1] : null;
}

function skillsIn(text) {
  const source = asText(text);
  return SKILL_DEFS.filter(([, re]) => re.test(source)).map(([label]) => label);
}

function findTermLine(lines, term) {
  const re = skillRegex(term);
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

function findSiblingLine(lines, term) {
  const def = SKILL_DEFS.find(([name]) => name === term);
  if (!def) return null;
  const siblings = (SKILL_GROUPS.get(def[2]) || []).filter((name) => name !== term);
  for (const sibling of siblings) {
    const line = findTermLine(lines, sibling);
    if (line) return { name: sibling, line };
  }
  return null;
}

function bestKeywordLine(lines, tokens) {
  let best = { line: "", score: 0, matched: [] };
  const stems = tokens.map((t) => stem(t));
  for (const line of lines) {
    const lineTokens = new Set(keywords(line).flatMap((t) => [t, stem(t)]));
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

function baseTermResults(text, lines) {
  const terms = skillsIn(text);
  const results = terms.map((term) => {
    const direct = findTermLine(lines, term);
    if (direct) return { term, status: "DIRECT", line: direct, sibling: "" };
    const adjacent = findSiblingLine(lines, term);
    if (adjacent) return { term, status: "ADJACENT", line: adjacent.line, sibling: adjacent.name };
    if (SOFT_TERMS.has(term)) return { term, status: "UNVERIFIED", line: "", sibling: "" };
    return { term, status: "GAP", line: "", sibling: "" };
  });
  return { terms, results };
}

function statusFromResults(results) {
  if (!results.length) return "GAP";
  const directCount = results.filter((r) => r.status === "DIRECT").length;
  const adjacentCount = results.filter((r) => r.status === "ADJACENT").length;
  const unverifiedCount = results.filter((r) => r.status === "UNVERIFIED").length;
  if (directCount === results.length) return "DIRECT";
  if (directCount + adjacentCount > 0) return "ADJACENT";
  if (unverifiedCount > 0) return "UNVERIFIED";
  return "GAP";
}

function analyzePriority(priority, lines) {
  const base = baseTermResults(priority, lines);
  let status;
  let evidence = [];
  let matched = [];
  let missing = [];
  let adjacent = [];
  if (base.terms.length) {
    status = statusFromResults(base.results);
    evidence = base.results.map((r) => r.line);
    matched = base.results.filter((r) => r.status === "DIRECT").map((r) => r.term);
    missing = base.results.filter((r) => r.status === "GAP").map((r) => r.term);
    adjacent = base.results.filter((r) => r.status === "ADJACENT").map((r) => `${r.term} (adjacent: ${r.sibling})`);
  } else {
    const tokens = keywords(priority).slice(0, 12);
    const best = bestKeywordLine(lines, tokens);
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

function analyzeRequirement(req, lines, resumeInfo) {
  const text = req.text;
  const terms = skillsIn(text);
  const minYears = requiredYears(text);
  const base = baseTermResults(text, lines);
  let results = base.results;
  let status;
  let evidence = [];
  let matched = [];
  let missing = [];
  let adjacent = [];
  let notes = [];

  if (terms.length) {
    status = statusFromResults(results);
    evidence = results.map((r) => r.line);
    matched = results.filter((r) => r.status === "DIRECT").map((r) => r.term);
    missing = results.filter((r) => r.status === "GAP").map((r) => r.term);
    adjacent = results.filter((r) => r.status === "ADJACENT").map((r) => `${r.term} (adjacent: ${r.sibling})`);
    const soft = results.filter((r) => r.status === "UNVERIFIED").map((r) => r.term);
    if (missing.length) notes.push(`no evidence for ${missing.join(", ")}`);
    if (adjacent.length) notes.push(`adjacent evidence only for ${adjacent.join("; ")}`);
    if (soft.length) notes.push(`not provable from a resume line: ${soft.join(", ")}`);
  } else {
    const tokens = keywords(text).slice(0, 14);
    const best = bestKeywordLine(lines, tokens);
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
    bridge = matched.length
      ? `Direct proof for ${matched.join(", ")}. Use the exact scope or metric.`
      : "Direct evidence found. Use the exact scope or metric.";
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

// ------------------------------------------------------------ prompt contract

const CLAIM_STOPWORDS = new Set(
  ("after before over under where how far own can could would should will into than then there their these those being been more most much many very just also only even still both each other same such make made take taken look looking long short deep full part new raw ever never overall while when what which who whom whose why because through across within without around about against between during above below again further once here all any few some nor not so that the a an and or but if as at by for from in of on onto out per plus via vs etc i i'm i've i’d i'd my me mine myself am is are be have has had having do does did doing you your yours we our ours us they them he she it its his her").split(/\s+/)
);

function claimTokens(text) {
  const out = [];
  for (const raw of asText(text).toLowerCase().match(/[a-z][a-z0-9+#]{1,}/g) || []) {
    if (raw.length < 3 || CLAIM_STOPWORDS.has(raw) || /^\d+$/.test(raw)) continue;
    out.push(raw);
  }
  return uniq(out);
}

function promptClaimsAudit(prompt, resumeInfo, resume, clarifications) {
  const sourceTokens = new Set(claimTokens(`${resume}\n${clarifications}`).flatMap((t) => [t, stem(t)]));
  const rawLines = stripInlineCode(prompt).split("\n").map((line) => line.trim()).filter(Boolean);
  const claims = [];
  const skipPrefix = /^(?:you are|ground every|keep the|fill out|role\s*&\s*system|dear\b|sincerely|kind regards|best regards|regards|yours\b|hi\b|hello\b|#|\*\*|we are|this role|about the role)/i;
  const instructionStart = /^(?:synthesi[sz]e|capture|map|show|write|explain|note|optional|state|focus|tailor|use|include|mention|avoid|do not|don't|based on|fill)\b/i;
  // Sentences without a verifiable claim (years, work type, tools, delivery
  // verbs, numbers) are motivational framing, not auditable resume facts.
  const concreteSignal = /(?:\b\d{1,3}\+?\s*(?:years?|yrs?|%|percent|clients?|customers?|engineers?|users?|requests?|months?)\b|\b(?:contract|contractor|advisory|consulting|permanent employee|employer|company|client|certified|certification|degree|university|built|delivered|led|owned|shipped|scaled|mentored|saved|cut|reduced|increased|engineer(?:ing)?|architect(?:ure)?|platform|security|governance|finops|kubernetes|terraform|python|ai|ml|llm|data|cloud)\b)/i;
  for (const line of rawLines) {
    if (skipPrefix.test(line)) continue;
    if (SIGNOFF_LINE.test(line)) continue;
    // Lines with template placeholders are instructions/templates, not static
    // candidate claims. Only bracket-free prose is audited.
    if (/\[[^\]\n]{1,200}\]/.test(line)) continue;
    if (/^\[[^\]]+\]$/.test(line)) continue;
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
      claims.push({
        sentence: oneLine(sentence, 320),
        status,
        coverage: Math.round(coverage * 100),
        supported: uniq(supported).slice(0, 8),
        missing: uniq(missing).slice(0, 8),
      });
      if (claims.length >= 8) return claims;
    }
  }
  return claims;
}

function buildPromptContract(prompt, identity, resumeInfo, clarifications) {
  const supplied = isMeaningful(prompt, 20);
  const empty = {
    supplied: false,
    wordRange: null,
    salutation: { raw: "", resolved: "", source: "" },
    signoff: "",
    headings: [],
    placeholders: [],
    unresolved: [],
    optionalMissing: [],
    contactLines: [],
    candidateName: "",
    claims: [],
    asksPermanent: false,
  };
  if (!supplied) return empty;

  const salutationRaw = parseSalutationRaw(prompt);
  const salutation = resolveSalutation(salutationRaw, { resume: "", jd: "", clarifications: "" });
  const signoff = parseSignoff(prompt);
  const headings = extractTemplateHeadings(prompt);
  const candidateName = extractCandidateFromPrompt(prompt, signoff) || extractClarifiedName(clarifications) || resumeInfo.name;
  const resumeLocationLower = resumeInfo.location.toLowerCase();
  const clarLower = asText(clarifications).toLowerCase();
  const clarContacts = extractContacts(clarifications, false);
  const contactMap = {
    phone: resumeInfo.contacts.phone || clarContacts.phone,
    mobile: resumeInfo.contacts.phone || clarContacts.phone,
    email: resumeInfo.contacts.email || clarContacts.email,
    "e-mail": resumeInfo.contacts.email || clarContacts.email,
    blog: resumeInfo.contacts.portfolio || clarContacts.portfolio,
    portfolio: resumeInfo.contacts.portfolio || clarContacts.portfolio,
    website: resumeInfo.contacts.portfolio || clarContacts.portfolio,
    github: resumeInfo.contacts.github || clarContacts.github,
    linkedin: resumeInfo.contacts.linkedin || clarContacts.linkedin,
  };
  const contactRaw = extractPlaceholders(prompt);
  const placeholders = contactRaw.map((raw) => {
    const kind = placeholderKind(raw);
    const p = raw.toLowerCase();
    const base = { raw, kind, status: "INSTRUCTION", value: "", source: "prompt template — writer composes from the cross-section" };
    if (kind === "role") {
      return identity.role !== "Not stated"
        ? { ...base, status: "RESOLVED", value: identity.role, source: "JD role title" }
        : { ...base, status: "NEEDS CLARIFICATION", source: "JD does not state the role title" };
    }
    if (kind === "company") {
      return identity.company !== "Not stated"
        ? { ...base, status: "RESOLVED", value: identity.company, source: "JD company" }
        : { ...base, status: "NEEDS CLARIFICATION", source: "JD does not state the company name" };
    }
    if (kind === "salutation") {
      return { ...base, status: "RESOLVED", value: salutation.resolved, source: salutation.source };
    }
    if (kind === "candidate") {
      return candidateName
        ? { ...base, status: "RESOLVED", value: candidateName, source: "client prompt or resume" }
        : { ...base, status: "NEEDS CLARIFICATION", source: "no candidate name found" };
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
        const phrase = mode === "remote"
          ? `open to remote working${place}`
          : mode === "hybrid"
            ? `open to hybrid working${place}`
            : `open to on-site working${place}`;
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

  // Literal contact details in the prompt footer are also allowed.
  if (!contactLines.length) {
    const tail = signoff ? asText(prompt).split(signoff)[1] || "" : "";
    const literal = extractContacts(tail, false);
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
    claims: promptClaimsAudit(prompt, resumeInfo, "", clarifications),
    asksPermanent: /\bpermanent\b/i.test(stripInlineCode(prompt)),
  };
}

// ----------------------------------------------------------------- analysis

function buildAnalysis(resume, jd, prompt, clarifications) {
  const resumeInfo = extractResumeInfo(resume);
  const identity = extractJdContext(jd);
  const contract = buildPromptContract(prompt, identity, resumeInfo, clarifications);
  contract.claims = contract.supplied ? promptClaimsAudit(prompt, resumeInfo, resume, clarifications) : [];
  const requirements = extractRequirements(jd).map((req) => analyzeRequirement(req, resumeInfo.evidenceLines, resumeInfo));
  const priorities = extractPriorities(jd).map((priority) => analyzePriority(priority, resumeInfo.evidenceLines));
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

// ------------------------------------------------------------------ render

function tableCell(text) {
  return oneLine(String(text || "—"), 260).replace(/\|/g, "/");
}

function renderCrossSection(analysis) {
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
    `- Prompt: ${contract.supplied ? "client prompt supplied" : "not supplied — JD × resume only"}`,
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
      lines.push(`| ${index + 1} | ${tableCell(`${row.kind === "nice" ? "Nice-to-have: " : ""}${row.text}`)} | ${tableCell(quote)} | ${row.status} | ${tableCell(row.bridge)} |`);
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
        if (claim.status === "NOT EVIDENCED") {
          lines.push(`  - Do not repeat this sentence as fact. Rewrite it using resume evidence or omit it, unless the user adds it in clarifications.`);
        } else {
          lines.push(`  - Supported by resume/clarifications keywords; usable as client-supplied framing, but keep every concrete claim grounded in the cross-section.`);
        }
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

  lines.push(
    "",
    "# Handoff",
    "Pass this whole block to `write-cover-letter` as `crossSection`, the client prompt as `prompt`, and the same `resume` and `jobDescription`. Never claim a GAP item; treat ADJACENT as adjacent and name the difference."
  );
  return lines.join("\n");
}

// ------------------------------------------------------------------- review

function escapeRe(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeEvidence(text) {
  return oneLine(String(text || "").replace(/^[-*•]\s+/, ""), 400)
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/"/g, "'")
    .toLowerCase();
}

function evidenceInResume(quote, resume) {
  const raw = oneLine(quote, 300).replace(/…$|\.\.\.$/, "").trim();
  if (!raw) return true;
  const q = normalizeEvidence(raw);
  const target = normalizeEvidence(resume.replace(/^[-*•]\s+/gm, ""));
  if (target.includes(q)) return true;
  // Also allow matching against bullet-stripped line by line.
  return asText(resume).split("\n").some((line) => normalizeEvidence(line).includes(q));
}

function parseDraftRows(draft) {
  const rows = [];
  for (const raw of asText(draft).split("\n")) {
    if (!/^\|\s*\d+\s*\|/.test(raw.trim())) continue;
    const cells = raw.trim().split("|").slice(1, -1).map((c) => c.trim());
    if (cells.length < 5) continue;
    const status = cells[3].toUpperCase().match(/\b(DIRECT|ADJACENT|GAP|UNVERIFIED)\b/);
    if (!status) continue;
    rows.push({ index: cells[0], requirement: cells[1], evidence: cells[2], status: status[1], bridge: cells[4] });
  }
  return rows;
}

function requirementMatches(computed, draftReq) {
  const a = keywords(computed);
  const b = new Set(keywords(draftReq).flatMap((t) => [t, stem(t)]));
  if (!a.length) return false;
  const hit = a.filter((t) => b.has(t) || b.has(stem(t))).length;
  return hit >= Math.max(1, Math.ceil(a.length * 0.45));
}

function quoteShingles(text, size = 5) {
  const tokens = asText(text).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i + size <= tokens.length; i += 1) out.push(tokens.slice(i, i + size).join(" "));
  return out;
}

function buildReview(args, ctx) {
  const resume = capText(args.resume, MAX_RESUME_CHARS);
  const jd = capText(args.jobDescription, MAX_JD_CHARS);
  const prompt = capText(promptValue(args), MAX_PROMPT_CHARS);
  const clarifications = capText(args.clarifications, MAX_CLARIFICATIONS_CHARS);
  const draft = asText(args.draft);
  const analysis = buildAnalysis(resume, jd, prompt, clarifications);
  const checks = [];
  const fixes = [];
  const add = (status, label, detail, fix) => {
    checks.push({ status, label, detail });
    if (fix) fixes.push(fix);
  };

  const rows = parseDraftRows(draft);
  add(
    /^RESUME × JD CROSS-SECTION\b/.test(draft) ? "PASS" : "FAIL",
    "Header",
    /^RESUME × JD CROSS-SECTION\b/.test(draft) ? "cross-section header present" : "missing `RESUME × JD CROSS-SECTION` header",
    /^RESUME × JD CROSS-SECTION\b/.test(draft) ? null : "Start with `RESUME × JD CROSS-SECTION — <Role> at <Company>`."
  );

  const matrixPresent = /^#\s*Requirement Cross-Section\b/im.test(draft) && rows.length > 0;
  add(
    matrixPresent ? "PASS" : "FAIL",
    "Requirement matrix",
    matrixPresent ? `${rows.length} matrix row(s)` : "requirement cross-section table missing or empty",
    matrixPresent ? null : "Include `# Requirement Cross-Section` with `| # | JD requirement | Resume evidence | Status | How to use |` rows."
  );

  // Every computed requirement must appear in the drafted matrix.
  const missingRows = [];
  for (const req of analysis.requirements) {
    if (!rows.some((row) => requirementMatches(req.text, row.requirement))) missingRows.push(req.text);
  }
  add(
    missingRows.length === 0 ? "PASS" : "FAIL",
    "Requirement coverage",
    missingRows.length === 0 ? `all ${analysis.requirements.length} computed requirement(s) covered` : `missing ${missingRows.length} requirement(s): ${missingRows.slice(0, 3).join("; ")}`,
    missingRows.length === 0 ? null : `Add matrix rows for: ${missingRows.slice(0, 5).join("; ")}.`
  );

  // Evidence quotes must exist in the resume. Only quote-bearing evidence
  // sections are checked: matrix rows, priority lines and strongest-evidence
  // lines that carry a DIRECT / ADJACENT / GAP / UNVERIFIED status label.
  const badQuotes = [];
  for (const raw of asText(draft).split("\n")) {
    const trimmed = raw.trim();
    if (!/^(?:\||\s*[-*]\s*\[(?:DIRECT|ADJACENT|GAP|UNVERIFIED)\]|\d+\.\s*\[(?:DIRECT|ADJACENT|GAP|UNVERIFIED)\])/i.test(trimmed)) continue;
    const re = /"([^"\n]{8,260})"/g;
    let m;
    while ((m = re.exec(raw)) !== null) {
      const quote = m[1].trim();
      if (!quote || /^(?:—|no resume evidence)/i.test(quote)) continue;
      if (!evidenceInResume(quote, resume)) badQuotes.push(quote);
    }
  }
  const uniqBadQuotes = uniq(badQuotes);
  add(
    uniqBadQuotes.length === 0 ? "PASS" : "FAIL",
    "Evidence fidelity",
    uniqBadQuotes.length === 0 ? "every quoted resume line appears in the resume" : `quote(s) not in resume: ${uniqBadQuotes.slice(0, 3).map((q) => oneLine(q, 80)).join(" | ")}`,
    uniqBadQuotes.length === 0 ? null : "Replace each quoted line with an exact resume line or mark it `— no resume evidence`."
  );

  // Statuses may be understated but never inflated.
  const inflated = [];
  for (const req of analysis.requirements) {
    const row = rows.find((r) => requirementMatches(req.text, r.requirement));
    if (!row) continue;
    if ((STATUS_RANK[row.status] || 0) > (STATUS_RANK[req.status] || 0)) {
      inflated.push(`${req.text}: drafted ${row.status}, computed ${req.status}`);
    }
  }
  add(
    inflated.length === 0 ? "PASS" : "FAIL",
    "Status honesty",
    inflated.length === 0 ? "no requirement is upgraded above its computed status" : inflated.slice(0, 3).join("; "),
    inflated.length === 0 ? null : "Lower each inflated status to the computed one and name the adjacent tool or gap plainly."
  );

  const requiredSections = ["# Do-Not-Claim List", "# Strongest Evidence to Lead With"];
  const missingSections = uniq(requiredSections).filter((heading) => !new RegExp(`^#\\s*${escapeRe(heading.replace(/^#\s*/, ""))}\\s*$`, "im").test(draft));
  add(
    missingSections.length === 0 ? "PASS" : "FAIL",
    "Required sections",
    missingSections.length === 0 ? "all core sections present" : `missing: ${missingSections.join(", ")}`,
    missingSections.length === 0 ? null : `Add the missing sections: ${missingSections.join(", ")}.`
  );

  if (analysis.contract.supplied) {
    const promptSections = ["# Client Prompt Contract", "# Prompt Placeholder Resolution", "# Prompt Claims Audit"];
    const missingPromptSections = promptSections.filter((heading) => !new RegExp(`^#\\s*${escapeRe(heading.replace(/^#\s*/, ""))}\\s*$`, "im").test(draft));
    add(
      missingPromptSections.length === 0 ? "PASS" : "FAIL",
      "Prompt sections",
      missingPromptSections.length === 0 ? "client prompt contract, placeholder resolution and claims audit present" : `missing: ${missingPromptSections.join(", ")}`,
      missingPromptSections.length === 0 ? null : "Include the client prompt contract, placeholder resolution and claims audit sections."
    );

    const unresolved = analysis.contract.unresolved;
    const badUnresolved = [];
    for (const p of unresolved) {
      const line = asText(draft).split("\n").find((l) => l.includes(`[${oneLine(p.raw, 80)}]`));
      if (!line || !/NEEDS CLARIFICATION/i.test(line)) badUnresolved.push(p.raw);
    }
    add(
      badUnresolved.length === 0 ? "PASS" : "FAIL",
      "Unresolved placeholders",
      badUnresolved.length === 0 ? `${unresolved.length} unresolved placeholder(s) marked for clarification` : `not marked NEEDS CLARIFICATION: ${badUnresolved.slice(0, 3).map((p) => `[${oneLine(p, 50)}]`).join(", ")}`,
      badUnresolved.length === 0 ? null : "Mark each unresolvable placeholder `NEEDS CLARIFICATION`; never invent its value."
    );

    const unsupportedClaims = analysis.contract.claims.filter((c) => c.status === "NOT EVIDENCED");
    const badClaims = [];
    for (const claim of unsupportedClaims) {
      const shingles = quoteShingles(claim.sentence, 5);
      const lines = asText(draft).split("\n");
      const hit = lines.find((line) => shingles.some((s) => line.toLowerCase().includes(s)));
      if (!hit || !/NOT EVIDENCED/i.test(hit)) badClaims.push(claim.sentence);
    }
    add(
      badClaims.length === 0 ? "PASS" : "FAIL",
      "Prompt claims audit",
      badClaims.length === 0 ? `${analysis.contract.claims.length} prompt claim(s) audited; unsupported claims flagged` : `${badClaims.length} unsupported claim(s) not flagged NOT EVIDENCED`,
      badClaims.length === 0 ? null : "Mark every unsupported prompt claim NOT EVIDENCED and tell the writer not to repeat it as fact."
    );

    const missingContract = [];
    if (analysis.contract.wordRange) {
      const range = `${analysis.contract.wordRange.min}-${analysis.contract.wordRange.max}`;
      if (!draft.includes(range)) missingContract.push(`word range ${range}`);
    }
    if (analysis.contract.salutation.resolved && !draft.includes(analysis.contract.salutation.resolved)) missingContract.push(`salutation "${analysis.contract.salutation.resolved}"`);
    add(
      missingContract.length === 0 ? "PASS" : "FAIL",
      "Prompt contract",
      missingContract.length === 0 ? `word range${analysis.contract.wordRange ? ` (${analysis.contract.wordRange.min}-${analysis.contract.wordRange.max})` : ""} and salutation reflected` : `missing: ${missingContract.join("; ")}`,
      missingContract.length === 0 ? null : "Carry the parsed word range and resolved salutation into the client prompt contract."
    );
  }

  const failed = checks.filter((c) => c.status === "FAIL").length;
  const verdict = failed === 0 ? "APPROVED" : `CHANGES NEEDED (${failed})`;
  const lines = [
    `CROSS-SECTION REVIEW — ${verdict}`,
    "",
    `Stats: ${analysis.requirements.length} requirement(s) | ${analysis.priorities.length} priority item(s) | ${analysis.counts.direct} direct | ${analysis.counts.adjacent} adjacent | ${analysis.counts.gap} gap | ${rows.length} drafted row(s)`,
    "",
    "CHECKS",
    ...checks.map((c) => `[${c.status}] ${c.label}: ${c.detail}`),
  ];
  if (fixes.length) {
    lines.push("", "FIX LIST (apply exactly; keep everything that passes)", ...fixes.map((f, i) => `${i + 1}. ${f}`));
  }
  lines.push("", "DRAFT UNDER REVIEW", "--- DRAFT START ---", safeInput(draft), "--- DRAFT END ---");
  return lines.join("\n");
}

function promptValue(args) {
  const src = args || {};
  const candidates = [src.prompt, src.clientPrompt, src.userPrompt, src.customPrompt, src.instructions, src.template];
  return asText(candidates.find((item) => asText(item).length > 0));
}

// ------------------------------------------------------------------ handler

module.exports.runtime = {
  handler: async function (args = {}) {
    const ctx = this || {};
    const config = ctx.config || {};
    const caller = `Cross-Section Resume JD${config.version ? ` v${config.version}` : ""}`;
    try {
      const a = args || {};
      if (typeof ctx.introspect === "function") ctx.introspect(`${caller}: cross-sectioning resume against JD`);
      if (a.draft !== undefined && a.draft !== null) {
        const draft = asText(a.draft);
        if (!isMeaningful(draft, 80)) {
          return "CROSS-SECTION SKILL - INPUT NEEDED: the `draft` looks empty or is still a placeholder. Paste the full cross-section output.";
        }
        const resume = capText(a.resume, MAX_RESUME_CHARS);
        const jd = capText(a.jobDescription, MAX_JD_CHARS);
        if (!isMeaningful(resume, 40)) return "CROSS-SECTION SKILL - INPUT NEEDED: paste the full resume text in `resume`.";
        if (!isMeaningful(jd, 40)) return "CROSS-SECTION SKILL - INPUT NEEDED: paste the full job description text in `jobDescription`.";
        return buildReview(a, ctx);
      }

      const resume = capText(a.resume, MAX_RESUME_CHARS);
      const jd = capText(a.jobDescription, MAX_JD_CHARS);
      const prompt = capText(promptValue(a), MAX_PROMPT_CHARS);
      const clarifications = capText(a.clarifications != null ? a.clarifications : a.answers, MAX_CLARIFICATIONS_CHARS);
      if (!isMeaningful(resume, 40)) return "CROSS-SECTION SKILL - INPUT NEEDED: paste the full resume text in `resume`. A placeholder such as `<paste resume here>` is not accepted.";
      if (!isMeaningful(jd, 40)) return "CROSS-SECTION SKILL - INPUT NEEDED: paste the full job description text in `jobDescription`.";
      const analysis = buildAnalysis(resume, jd, prompt, clarifications);
      return renderCrossSection(analysis);
    } catch (e) {
      const message = e && e.message ? e.message : String(e);
      if (typeof ctx.logger === "function") ctx.logger(`${caller} failed: ${message}`);
      return `CROSS-SECTION SKILL - ERROR: ${message}. Nothing was generated.`;
    }
  },
};
