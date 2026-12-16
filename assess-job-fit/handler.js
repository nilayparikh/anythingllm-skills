// assess-job-fit — AnythingLLM custom agent skill
// Evaluates a resume against a job description, maps every extracted
// requirement to resume evidence, and returns a conservative fit assessment.
// Self-contained: no shared files, no packages.
"use strict";

const MAX_REQUIREMENTS = 30;
const MAX_EVIDENCE = 2;
const QUOTE_CHARS = 220;

// [label, matcher, group]. Aliases live in the matcher; the group supplies
// adjacent evidence only — never a direct match.
const SKILLS = [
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
  ["Infrastructure as Code", /\b(?:infrastructure as code|iac)\b/i, "iac"],
  ["Reliability", /\b(?:reliability|reliable|site reliability|error budget|slo|sla)\b/i, "reliability"],
  ["Architecture", /\b(?:architecture|architectural|system design|systems design)\b/i, "architecture"],
  ["AI governance", /\b(?:ai governance|responsible ai|model governance|governed ai|ai (?:risk|guardrails?|safety|assurance))\b/i, "governance"],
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

const GROUPS = new Map();
for (const [name, , group] of SKILLS) {
  if (!GROUPS.has(group)) GROUPS.set(group, []);
  GROUPS.get(group).push(name);
}

const RED_FLAGS = [
  {
    re: /\b(?:rockstar|ninja|guru|wizard|unicorn)\b/i,
    severity: "MEDIUM",
    label: "Unrealistic role language",
    why: "Vague superlatives usually mean an undefined hiring bar and scope creep.",
    ask: "What does success look like at 6 and 12 months?",
  },
  {
    re: /\b(?:work hard[, ]+play hard|hustle culture|grind|we(?:'re| are) like a family)\b/i,
    severity: "MEDIUM",
    label: "Culture / boundary warning",
    why: "Family and hustle language often precedes long hours and blurred boundaries.",
    ask: "What are the team's normal hours and on-call expectations?",
  },
  {
    re: /\b(?:24\/7|on[- ]call|after[- ]hours|weekends?|night shifts?)\b/i,
    severity: "MEDIUM",
    label: "Availability pressure",
    why: "The posting expects out-of-hours cover; the rotation and compensation are not stated.",
    ask: "How is on-call rotated and compensated?",
  },
  {
    re: /\b(?:fast[- ]paced|high[- ]pressure|deadline[- ]driven|wear(?:ing)? many hats|jack of all trades)\b/i,
    severity: "LOW",
    label: "Broad, high-pressure scope",
    why: "The role may blend several jobs; priorities are not stated.",
    ask: "Which three outcomes matter most in the first year?",
  },
  {
    re: /\b(?:competitive salary|salary commensurate|commensurate with experience|salary doe|negotiable salary)\b/i,
    severity: "MEDIUM",
    label: "No salary band",
    why: "Compensation is deliberately unstated, which weakens your negotiating position.",
    ask: "What is the approved salary band for this level?",
  },
  {
    re: /\b(?:equity only|commission only|unpaid|volunteer|deferred salary)\b/i,
    severity: "HIGH",
    label: "Pay risk",
    why: "Cash compensation may be absent or deferred.",
    ask: "What is the guaranteed cash component?",
  },
  {
    re: /\bunlimited (?:pto|vacation|leave|holiday)\b/i,
    severity: "LOW",
    label: "Unlimited leave ambiguity",
    why: "Unlimited leave can hide low actual usage or approval pressure.",
    ask: "What is the minimum leave the team is expected to take?",
  },
  {
    re: /\b(?:urgent(?:ly)? hiring|immediate start|start immediately|asap)\b/i,
    severity: "LOW",
    label: "Urgency signal",
    why: "Urgency can mean turnover, a failed search or an unrealistic timeline.",
    ask: "Why is this role open now, and what is the start date?",
  },
  {
    re: /\b(?:contract[- ]to[- ]hire|temp[- ]to[- ]perm|zero[- ]hours|probation(?:ary)? period)\b/i,
    severity: "MEDIUM",
    label: "Contract / status risk",
    why: "The employment status or conversion path is not fully secure.",
    ask: "What is the contract length and conversion track record?",
  },
  {
    re: /\b(?:no (?:visa )?sponsorship|must be (?:authori[sz]ed|eligible) to work|right to work)\b/i,
    severity: "INFO",
    label: "Work authorization gate",
    why: "Eligibility is a hard gate; confirm it before investing time.",
    ask: "Can the role sponsor, or is local authorization mandatory?",
  },
  {
    re: /\bsecurity clearance\b|\bclearance required\b/i,
    severity: "INFO",
    label: "Security clearance",
    why: "Clearance can take months and may be a hard gate.",
    ask: "Which clearance level is required, and is it already held by the team?",
  },
  {
    re: /\b(?:bachelor'?s? degree required|degree (?:is )?required|must (?:have|hold) a degree)\b/i,
    severity: "LOW",
    label: "Degree gate",
    why: "A credential filter may screen out equivalent experience.",
    ask: "Is equivalent experience accepted in place of the degree?",
  },
  {
    re: /\b(?:own (?:laptop|computer|equipment)|byod)\b/i,
    severity: "LOW",
    label: "Equipment cost shift",
    why: "The candidate may be expected to supply work equipment.",
    ask: "Is equipment provided, or is there a stipend?",
  },
  {
    re: /\b(?:young (?:team|environment)|energetic team|digital native)\b/i,
    severity: "MEDIUM",
    label: "Age-coded language",
    why: "Age-coded wording can signal a discriminatory or narrow culture.",
    ask: "How does the team support different career stages?",
  },
  {
    re: /\b(?:native (?:english )?speaker|native english)\b/i,
    severity: "MEDIUM",
    label: "Native-speaker requirement",
    why: "Native-speaker wording can be discriminatory and is rarely a true job requirement.",
    ask: "Is professional fluency sufficient, or is native-level required?",
  },
  {
    re: /\b(?:culture fit|culture add)\b/i,
    severity: "LOW",
    label: "Vague culture-fit language",
    why: "Unstructured culture fit can hide bias and an undefined bar.",
    ask: "How is culture fit assessed, and against which behaviours?",
  },
];

const MUST_HEADING = /^(?:must[- ]haves?|requirements?|required(?: qualifications?| skills?)?|qualifications?|what (?:you(?:'| wi)ll need|we(?:'re| are) looking for)|the kind of person (?:i'?m|we'?re|we are) (?:after|looking for)|essential(?: requirements)?|minimum(?: requirements?| qualifications?)?|you have|who you are|about you|your profile|experience(?: required)?|skills?(?: and| &)? experience)\b/i;
const NICE_HEADING = /^(?:nice[- ]to[- ]haves?|preferred(?: qualifications)?|bonus(?: points)?|desirable|good to have|advantage(?:ous)?|plus(?:es)?)\b/i;
const STOP_HEADING = /^(?:role summary|key responsibilities|responsibilities|what you(?:'| wi)ll do|the role|in this role|day[- ]to[- ]day|benefits?|perks?|benefits and package|compensation|salary|pay|location|work mode|employment type|job type|contract type|seniority|posted|closes|closing date|deadline|department|reporting to|start date|about(?: (?:us|the (?:company|team|role|job)))?|why (?:join|work)|how to apply|hiring process|tools mentioned|skills and technologies|technical stack|tech stack|missing information|full job description|extraction notes|source|equal opportunity|our (?:mission|values))\b/i;
const PAGE_HEADING = /^(?:page content|full job description)\b/i;
const TERMINAL_HEADING = /^(?:benefits?|perks?|benefits and package|compensation|salary|pay|equal opportunity|legal|privacy|how to apply|hiring process|missing information|other jobs|search context|saved search|extraction notes|similar jobs|related jobs)\b/i;
const NICE_PREFIX = /^(?:bonus(?: points)?|nice[- ]to[- ]haves?|preferred|desirable|plus|a plus|good to have|advantageous)\b/i;
const REQUIREMENT_CUE = /\b(?:must|required|requirements?|non[- ]negotiable|experience|proficien\w*|knowledge|familiar\w*|ability|skills?|expertise|background|degree|years?|hands[- ]on|track record|understanding|working with|competenc\w*|certif\w*)\b/i;
const PAGE_CUE = /\b(?:must|required|requirements?|non[- ]negotiable|experience|proficien\w*|knowledge|familiar\w*|ability|skills?|expertise|background|degree|years?|hands[- ]on|track record|understanding|competenc\w*|certif\w*)\b/i;

const STOPWORDS = new Set(
  ("a an and are as at be been being but by can could do does for from had has have if in into is it its may might more most must needed of on or our over per please plus required requirements role should so some such than that the their them then there these they this those through to under up us use used using via was we were what when where which while who will with within without work working years year you your candidate ideal successful strong ability experience skills skill knowledge excellent good great familiarity understanding background proven demonstrated hands-on etc").split(/\s+/)
);

// Benefits and application instructions are not requirements, even when they
// follow a `Requirements` heading.
const NON_REQUIREMENT =
  /\b(?:days? (?:holiday|annual leave|pto)|pension|private (?:health|medical)|health(?:care| insurance)|dental|vision|life insurance|bonus (?:scheme|pay|package|potential)|equity|stock options|cycle to work|season ticket|gym|wellness|to apply|apply (?:now|via|at|through)|email your|send your|contact us|equal opportunity|reasonable adjustments|visa sponsorship is not)\b/i;

const LEVELS = [
  ["intern", 0], ["junior", 1], ["entry", 1], ["associate", 1], ["mid[- ]level", 2],
  ["senior", 3], ["staff", 4], ["lead", 4], ["principal", 5], ["manager", 5],
  ["director", 6], ["vp", 7], ["vice president", 7], ["head", 8],
  ["chief", 8], ["cto", 8], ["cio", 8], ["coo", 8],
];
const LEVEL_NAMES = ["Intern", "Junior", "Mid-level", "Senior", "Staff / Lead", "Principal / Manager", "Director", "VP", "Chief / Head"];

const DOMAINS = [
  ["fintech", /\b(?:fintech|financial services|banking|payments?|insurance)\b/i],
  ["healthcare", /\b(?:healthcare|health tech|clinical|medical|pharma)\b/i],
  ["ecommerce", /\b(?:e-?commerce|retail|marketplace)\b/i],
  ["AI/ML", /\b(?:machine learning|artificial intelligence|ai\/ml|llm|genai|generative ai)\b/i],
  ["data engineering", /\bdata (?:engineering|platform|pipelines?)\b/i],
  ["security", /\b(?:cybersecurity|infosec|security engineering)\b/i],
  ["SaaS", /\bsaas\b|\bb2b\b/i],
  ["platform engineering", /\bplatform (?:engineering|architect|strategy|team)\b/i],
  ["cloud infrastructure", /\b(?:cloud|infrastructure|devops|sre|reliability engineering)\b/i],
];

const DOMAIN_RELATED = {
  "platform engineering": ["cloud infrastructure", "data engineering", "security"],
  "cloud infrastructure": ["platform engineering", "security", "data engineering"],
  "data engineering": ["analytics", "AI/ML", "platform engineering"],
  "AI/ML": ["data engineering", "analytics"],
  "security": ["cloud infrastructure", "platform engineering"],
  "SaaS": ["platform engineering", "ecommerce"],
  "ecommerce": ["SaaS", "fintech"],
  "fintech": ["ecommerce", "SaaS"],
  "healthcare": ["data engineering", "AI/ML"],
};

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

function uniq(values) {
  return [...new Set(values.filter(Boolean))];
}

function words(text) {
  return asText(text).split(/\s+/).filter(Boolean).length;
}

function cleanLine(line) {
  return oneLine(line, 400)
    .replace(/<[^>]{0,200}>/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s#>*•·▪◦●\-–—]+/, "")
    .replace(/^(?:[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}]\s*)+/u, "")
    .trim();
}

function headingKind(line) {
  const text = oneLine(line, 120).replace(/^#+\s*/, "").replace(/\*+/g, "").replace(/:$/, "").trim();
  if (!text || text.split(/\s+/).length > 6) return "";
  if (/\d/.test(text) || /[.!?]$/.test(text)) return "";
  if (/\b(?:strong|proven|hands[- ]on|excellent|ability to|experience (?:with|in)|knowledge of|familiar(?:ity)? with|proficien\w*|years?)\b/i.test(text)) return "";
  if (NICE_HEADING.test(text)) return "nice";
  if (MUST_HEADING.test(text)) return "must";
  if (STOP_HEADING.test(text)) return "stop";
  return "";
}

function splitInline(text) {
  const out = [];
  for (const chunk of asText(text).split(/[;•]/)) {
    const parts = chunk.split(/,\s*(?:and\s+)?(?=[A-Z0-9])/);
    if (parts.length >= 3 || (parts.length === 2 && parts.every((p) => p.trim().length >= 8))) {
      out.push(...parts);
    } else {
      out.push(chunk);
    }
  }
  return out;
}

function inferKind(text) {
  if (/\b(?:nice[- ]to[- ]have|preferred|bonus|desirable|ideally|a plus|advantage(?:ous)?|good to have)\b/i.test(text)) return "nice";
  return "must";
}

function looksLikeRequirement(text) {
  if (REQUIREMENT_CUE.test(text)) return true;
  if (NICE_PREFIX.test(text)) return true;
  return /^(?:you (?:have|bring|need)|we (?:need|require)|the ideal candidate)\b/i.test(text);
}

function extractRequirements(jd) {
  const seen = new Set();
  const out = [];
  let section = "";
  let truncated = false;

  const add = (raw, kind, inline) => {
    const kindCount = out.filter((item) => item.kind === kind).length;
    if (kindCount >= MAX_REQUIREMENTS * 2) {
      truncated = true;
      return;
    }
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
    const line = cleanLine(raw);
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

    if (PAGE_HEADING.test(line)) {
      if (section !== "page") section = out.length > 0 ? "stop" : "page";
      continue;
    }
    if (section === "page" && TERMINAL_HEADING.test(line)) {
      section = "stop";
      continue;
    }

    const heading = headingKind(line);
    if (heading) {
      // Inside a raw page dump, neutral headings such as "About the job" must
      // not end the scan; only terminal sections (benefits, other jobs) do.
      if (section === "page" && heading === "stop") continue;
      section = heading;
      continue;
    }

    if (section === "page" && /^[A-Z][A-Z /&()'-]{2,30}:\s/.test(line)) continue;

    if (/^(?:responsibilities|what you(?:'| wi)ll do|the role|in this role|day[- ]to[- ]day|we offer|we provide|benefits include|perks include|you(?:'| wi)ll get)\b/i.test(line) ||
        /^(?:you will|you'll|you would)\s+(?!need\b|require\b|have\b|bring\b)/i.test(line)) {
      section = "stop";
      continue;
    }

    if (section === "stop") continue;
    if (NON_REQUIREMENT.test(line)) {
      if (section !== "page") section = "stop";
      continue;
    }
    if (section === "must" || section === "nice") {
      const kind = section === "must" && NICE_PREFIX.test(line) ? "nice" : section;
      add(line, kind, true);
      continue;
    }
    if (section === "page") {
      if (PAGE_CUE.test(line) || NICE_PREFIX.test(line)) add(line, inferKind(line), false);
      continue;
    }
    if (looksLikeRequirement(line)) add(line, inferKind(line), false);
  }

  // Must-haves are prioritised so thirty nice-to-haves cannot crowd out the
  // one requirement that decides the verdict.
  const must = out.filter((item) => item.kind === "must");
  const nice = out.filter((item) => item.kind === "nice");
  const combined = [...must, ...nice];
  if (combined.length > MAX_REQUIREMENTS) truncated = true;
  return { requirements: combined.slice(0, MAX_REQUIREMENTS), truncated };
}

// ----------------------------------------------------------- matching helpers

function keywords(text) {
  const out = [];
  for (const raw of asText(text).toLowerCase().match(/[a-z][a-z0-9+#./-]{2,}/g) || []) {
    const token = raw.replace(/[./-]+$/, "");
    if (token.length < 3 || STOPWORDS.has(token)) continue;
    out.push(token);
  }
  return uniq(out);
}

function stem(word) {
  return String(word)
    .replace(/ies$/i, "y")
    .replace(/(?:ing|ed)$/i, "")
    .replace(/es$/i, "")
    .replace(/s$/i, "")
    .slice(0, 24);
}

function resumeLines(resume) {
  return uniq(
    asText(resume)
      .split("\n")
      .map((line) => cleanLine(line))
      .filter((line) => line.length > 0)
  );
}

function skillsIn(text) {
  const source = asText(text);
  return SKILLS.filter(([, re]) => re.test(source)).map(([name]) => name);
}

function termRegex(name) {
  const found = SKILLS.find(([label]) => label === name);
  return found ? found[1] : null;
}

function termGroup(name) {
  const found = SKILLS.find(([label]) => label === name);
  return found ? found[2] : "";
}

function findTermLine(lines, name) {
  const re = termRegex(name);
  if (!re) return "";
  return lines.find((line) => re.test(line)) || "";
}

function findSiblingLine(lines, name) {
  const group = termGroup(name);
  if (!group) return null;
  for (const sibling of GROUPS.get(group) || []) {
    if (sibling === name) continue;
    const line = findTermLine(lines, sibling);
    if (line) return { name: sibling, line };
  }
  return null;
}

function bestKeywordLine(lines, tokens) {
  let best = { score: 0, line: "" };
  if (!tokens.length) return best;
  for (const line of lines) {
    const lineStems = new Set(keywords(line).map(stem));
    const score = tokens.filter((token) => lineStems.has(stem(token))).length;
    if (score > best.score) best = { score, line };
  }
  return best;
}

function requiredYears(text) {
  const matches = [...asText(text).matchAll(/\b(\d{1,2})\s*(?:\+|plus)?\s*(?:-|–|to)?\s*(?:\d{1,2})?\s*\+?\s*(?:years?|yrs?)\b/gi)];
  const values = matches.map((m) => Number(m[1])).filter((n) => n > 0 && n < 40);
  // A compound requirement ("10+ years, including 2 with Kubernetes") is
  // governed by the overall threshold, not the smallest clause.
  return values.length ? Math.max(...values) : 0;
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
    // No heading: keep every line that is not obviously education or a
    // certification, so `BSc 2008 - 2012` cannot inflate the career span.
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
  const total = merged.reduce((sum, [start, end]) => sum + (end - start), 0);
  return Math.min(50, total);
}

function resumeYears(resume) {
  const text = asText(resume);
  const experience = experienceText(text);
  // An explicit total ("21 years in platform engineering") is authoritative
  // even when it sits in a summary above the experience heading.
  const explicit = [...text.matchAll(/\b(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b/gi)]
    .map((m) => Number(m[1]))
    .filter((n) => n > 0 && n < 60);
  const span = yearIntervals(experience);
  return Math.max(0, ...explicit, span);
}

function detectLevel(text) {
  const source = asText(text);
  let best = -1;
  for (const [label, level] of LEVELS) {
    if (new RegExp(`\\b(?:${label})\\b`, "i").test(source) && level > best) best = level;
  }
  return best;
}

function levelFromYears(years) {
  if (!(years > 0)) return -1;
  if (years >= 15) return 5;
  if (years >= 10) return 4;
  if (years >= 7) return 3;
  if (years >= 4) return 2;
  if (years >= 2) return 1;
  return 0;
}

function domainOf(text) {
  const source = asText(text);
  for (const [name, re] of DOMAINS) {
    if (re.test(source)) return name;
  }
  return "";
}

const ROLE_HINT =
  /\b(?:engineer|engineering|architect|developer|programmer|manager|director|lead|principal|staff|senior|junior|analyst|designer|scientist|researcher|consultant|specialist|officer|administrator|coordinator|executive|president|head|vp|chief|intern|associate|assistant|writer|editor|producer|marketer|recruiter|accountant|lawyer|nurse|teacher|technician|supervisor|owner|founder|operator|planner|strategist|auditor|controller)\b/i;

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

function roleCompany(jd) {
  const lines = resumeLines(jd);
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
        // `Role — Company` is the common shape, but `Company — Role` also
        // occurs (`Visa Inc — Senior Engineer`). Use the role vocabulary on
        // each side to decide which is which.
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
    // A sentence such as "We are hiring a Senior Platform Architect to join our
    // growing team in London." is not a title. Only use a short title-shaped
    // first line, and strip the hiring preamble.
    if (words(first) <= 12 && !/[.!?]$/.test(first)) {
      role = cleanRole(first.split(/[—–|]/)[0]);
    }
  }
  if (!role) role = "Not stated";
  if (!company) company = "Not stated";
  return { role, company };
}

// ------------------------------------------------------------- requirement fit

const STATUS_SCORE = { MET: 1, PARTIAL: 0.5, UNVERIFIED: 0.25, GAP: 0 };
const SOFT_TERMS = new Set(["Communication", "Problem solving", "Stakeholder management"]);

function classifyRequirement(req, lines, resume, years) {
  const text = req.text;
  const minYears = requiredYears(text);
  const terms = skillsIn(text);
  const notes = [];
  const evidence = [];
  let status = "GAP";
  let termResults = [];
  let gate = "";

  const eligibility =
    /\b(?:work authori[sz]ation|authori[sz]ed to work|eligible to work|right to work|work permit|sponsorship|security clearance|clearance)\b/i.test(text) ||
    /\b(?:must|required?|need|hold|valid)\s+(?:a\s+)?visa\b|\bvisa\s+(?:required|sponsorship)\b|\bno (?:visa )?sponsorship\b/i.test(text);
  const wantsEnglish = /\benglish\b/i.test(text) && !/\b(?:english literature|english degree)\b/i.test(text);
  const degree = /\b(?:bachelor|master|phd|doctorate|degree)\b/i.test(text);

  if (eligibility) {
    gate = "eligibility";
    const stated =
      /\b(?:authori[sz]ed to work|right to work|work permit|citizen|permanent resident|green card|clearance|sponsor(?:ship|ed)?)\b/i.test(resume) ||
      /\b(?:visa (?:holder|status|sponsorship)|(?:valid|work|h-?1b|tier 2|skilled worker)\s+visa)\b/i.test(resume);
    status = stated ? "MET" : "UNVERIFIED";
    notes.push(stated ? "eligibility is stated in the resume" : "eligibility is not stated in the resume — confirm before applying");
    const line = lines.find(
      (item) =>
        /\b(?:authori[sz]ed to work|right to work|work permit|citizen|permanent resident|green card|clearance|sponsor(?:ship|ed)?)\b/i.test(item) ||
        /\b(?:visa (?:holder|status|sponsorship)|(?:valid|work|h-?1b|tier 2|skilled worker)\s+visa)\b/i.test(item)
    );
    if (line) evidence.push(line);
  } else if (wantsEnglish && !/\benglish\b/i.test(resume)) {
    status = "UNVERIFIED";
    notes.push("language level is not stated in the resume");
  } else if (degree) {
    const degreeGate = !/\bor equivalent (?:experience|qualification|practical experience)\b/i.test(text);
    if (degreeGate) gate = "degree";
    const wantsPostgrad = /\b(?:master'?s?|msc|mba|phd|doctorate)\b/i.test(text);
    const hasPostgrad = /\b(?:master'?s?|msc|mba|phd|doctorate)\b/i.test(resume);
    const hasDegree = /\b(?:bachelor'?s?|bsc|b\.?s\.?|b\.?a\.?|ba|master'?s?|msc|m\.?s\.?|mba|phd|doctorate|degree)\b/i.test(resume);
    status = wantsPostgrad ? (hasPostgrad ? "MET" : "GAP") : hasDegree ? "MET" : "GAP";
    notes.push(status === "MET" ? "degree level is evidenced" : "degree level is not evidenced");
    const line = lines.find((item) => /\b(?:bachelor|master|bsc|msc|mba|phd|doctorate|degree)\b/i.test(item));
    if (line) evidence.push(line);
  } else if (terms.length) {
    termResults = terms.map((term) => {
      const direct = findTermLine(lines, term);
      if (direct) return { term, status: "MET", line: direct, sibling: "" };
      const sibling = findSiblingLine(lines, term);
      if (sibling) return { term, status: "PARTIAL", line: sibling.line, sibling: sibling.name };
      if (SOFT_TERMS.has(term)) return { term, status: "UNVERIFIED", line: "", sibling: "" };
      return { term, status: "GAP", line: "", sibling: "" };
    });
    const directCount = termResults.filter((t) => t.status === "MET").length;
    const adjacentCount = termResults.filter((t) => t.status === "PARTIAL").length;
    const unverifiedCount = termResults.filter((t) => t.status === "UNVERIFIED").length;
    status = directCount === terms.length
      ? "MET"
      : directCount + adjacentCount > 0
        ? "PARTIAL"
        : unverifiedCount > 0
          ? "UNVERIFIED"
          : "GAP";
    evidence.push(...termResults.map((t) => t.line));
    const missing = termResults.filter((t) => t.status === "GAP").map((t) => t.term);
    const adjacent = termResults.filter((t) => t.status === "PARTIAL").map((t) => `${t.term} (adjacent: ${t.sibling})`);
    const soft = termResults.filter((t) => t.status === "UNVERIFIED").map((t) => t.term);
    if (missing.length) notes.push(`no evidence for ${missing.join(", ")}`);
    if (adjacent.length) notes.push(`adjacent evidence only for ${adjacent.join(", ")}`);
    if (soft.length) notes.push(`soft requirement not provable from a resume line: ${soft.join(", ")}`);
  } else {
    const tokens = keywords(text);
    const best = bestKeywordLine(lines, tokens);
    const ratio = tokens.length ? best.score / tokens.length : 0;
    const soft = /\b(?:communication|collaborat\w*|stakeholder|problem[- ]solving|attention to detail|self[- ]starter|ownership|independen\w*|interpersonal)\b/i.test(text);
    if (soft && ratio < 0.3) {
      status = "UNVERIFIED";
      notes.push("soft requirement — not provable from a resume line");
    } else {
      status = ratio >= 0.6 ? "MET" : ratio >= 0.3 ? "PARTIAL" : "GAP";
    }
    if (best.line) evidence.push(best.line);
  }

  if (minYears > 0) {
    if (years === 0) {
      if (status === "MET") status = "UNVERIFIED";
      notes.push("years of experience are not stated in the resume");
    } else if (years + 2 < minYears) {
      status = "GAP";
      notes.push(`asks for ${minYears}+ years; the resume shows about ${years}`);
    } else if (years < minYears) {
      if (status === "MET") status = "PARTIAL";
      notes.push(`asks for ${minYears}+ years; the resume shows about ${years}`);
    } else {
      // Enough years is direct evidence for a pure years requirement. Do not
      // leave a `10+ years` gate at GAP when the resume shows 14 years.
      if (terms.length === 0 && (status === "GAP" || status === "UNVERIFIED")) {
        status = "MET";
      }
      notes.push(`asks for ${minYears}+ years; the resume shows about ${years}`);
      const yearLine = lines.find((line) => /\b\d{1,2}\+?\s*(?:years?|yrs?)\b/i.test(line));
      if (yearLine) evidence.unshift(yearLine);
    }
  }

  return {
    text,
    kind: req.kind,
    status,
    minYears,
    terms,
    termResults,
    gate,
    evidence: uniq(evidence).slice(0, MAX_EVIDENCE),
    notes: uniq(notes),
  };
}

function pctOf(requirements) {
  if (!requirements.length) return null;
  const total = requirements.reduce((sum, req) => sum + (STATUS_SCORE[req.status] || 0), 0);
  return Math.round((total / requirements.length) * 100);
}

function verdictFor(score) {
  if (score >= 75) return "STRONG MATCH";
  if (score >= 60) return "VIABLE";
  if (score >= 45) return "STRETCH";
  return "NOT YET";
}

function detectRedFlags(jd) {
  const text = asText(jd);
  return RED_FLAGS.filter((flag) => flag.re.test(text)).map((flag) => ({
    severity: flag.severity,
    label: flag.label,
    why: flag.why,
    ask: flag.ask,
  }));
}

function seniorityInfo(resume, jd, years, jdYears) {
  const resumeHead = resumeLines(resume)
    .filter((line) => !/@|https?:\/\/|www\.|linkedin\.com|github\.com|\+?\d[\d\s().-]{7,}/i.test(line))
    .slice(0, 8)
    .join(" ");
  let resumeLevel = detectLevel(resumeHead);
  if (resumeLevel < 0) resumeLevel = levelFromYears(years);

  const jdHead = roleCompany(jd).role || resumeLines(jd).slice(0, 2).join(" ");
  let jdLevel = detectLevel(jdHead);
  if (jdLevel < 0) jdLevel = levelFromYears(jdYears);

  if (resumeLevel < 0 || jdLevel < 0) {
    return {
      status: "UNVERIFIED",
      note: "seniority is not stated clearly in the posting or the resume — confirm the level before applying",
      resumeLevel,
      jdLevel,
      resumeLabel: LEVEL_NAMES[resumeLevel] || "Not stated",
      jdLabel: LEVEL_NAMES[jdLevel] || "Not stated",
      overqualified: false,
      underqualified: false,
    };
  }

  let status;
  let note;
  if (resumeLevel >= jdLevel + 2) {
    status = "MET";
    note = "the resume reads two levels above the posting — address the overqualification risk";
  } else if (resumeLevel >= jdLevel) {
    status = "MET";
    note = "the resume's seniority matches the posting";
  } else if (resumeLevel === jdLevel - 1) {
    status = "PARTIAL";
    note = "the resume is one level below the posting — lead with scope, not the title";
  } else {
    status = "GAP";
    note = "the resume is below the posting's seniority";
  }

  return {
    status,
    note,
    resumeLevel,
    jdLevel,
    resumeLabel: LEVEL_NAMES[resumeLevel] || "Not stated",
    jdLabel: LEVEL_NAMES[jdLevel] || "Not stated",
    overqualified: resumeLevel >= jdLevel + 2,
    underqualified: resumeLevel < jdLevel,
  };
}

function domainInfo(resume, jd) {
  const resumeDomain = domainOf(resume);
  const jdDomain = domainOf(jd);
  if (!jdDomain) return { status: "MET", score: 1, resumeDomain, jdDomain, note: "no domain is stated in the posting" };
  if (!resumeDomain) return { status: "UNVERIFIED", score: 0.5, resumeDomain, jdDomain, note: "domain experience is not stated in the resume" };
  if (resumeDomain === jdDomain) return { status: "MET", score: 1, resumeDomain, jdDomain, note: "domain matches" };
  if ((DOMAIN_RELATED[jdDomain] || []).includes(resumeDomain)) {
    return { status: "PARTIAL", score: 0.5, resumeDomain, jdDomain, note: "adjacent domain — bridge it with transferable evidence" };
  }
  return { status: "PARTIAL", score: 0.5, resumeDomain, jdDomain, note: "different domain — do not overclaim it" };
}

function salaryFrom(text) {
  const lines = resumeLines(text);
  for (const line of lines) {
    if (!/\b(?:salary|compensation|remuneration|\bpay\b|\bpackage\b|\brate\b|\bOTE\b|\bband\b)\b/i.test(line)) continue;
    const m = line.match(/[$£€₹]\s?\d[\d,.]*(?:\s?(?:k|m))?(?:\s*(?:-|–|to)\s*[$£€₹]?\s?\d[\d,.]*(?:\s?(?:k|m))?)?(?:\s*(?:per|a|\/)\s*(?:year|annum|month|hour))?/i);
    if (m) return m[0];
  }
  const labelled = asText(text).match(/\b(?:salary|compensation|package|remuneration)\s*[:\-–—]\s*([^\n.]{2,100})/i);
  return labelled ? labelled[1] : "";
}

function postingFacts(jd) {
  const text = asText(jd);
  const first = resumeLines(jd)[0] || "";
  const salary = salaryFrom(text);
  const labelledLocation = (text.match(/^(?:location|based in|work location)\s*[:\-–—]\s*(.+)$/im) || [])[1] || "";
  const parenRaw = (first.match(/\(([^)]{2,80})\)/) || [])[1] || "";
  const paren = /\b(?:remote|hybrid|on[- ]?site)\b|,|^[A-Z]{2}$/i.test(parenRaw) ? parenRaw : "";
  const location = oneLine(labelledLocation || paren, 80);
  const remoteNegated = /\b(?:not|no|non)[- ]remote\b|\bremote (?:is )?not (?:available|offered|possible)\b/i.test(text);
  const workMode = remoteNegated
    ? ""
    : /\bremote\b/i.test(text) ? "Remote"
      : /\bhybrid\b/i.test(text) ? "Hybrid"
        : /\bon[- ]?site\b/i.test(text) ? "On-site" : "";
  const employment = (text.match(/\b(full[- ]time|part[- ]time|contract|permanent|temporary|internship)\b/i) || [])[1] || "";
  const closes = (text.match(/\b(?:closing date|closes|apply by|deadline)\s*[:\-–—]?\s*([^\n.]{2,60})/i) || [])[1] || "";
  const visa = /\b(?:work authori[sz]ation|authori[sz]ed to work|right to work|work permit|sponsorship|no (?:visa )?sponsorship|visa (?:required|sponsorship|holder))\b/i.test(text);
  const metrics = resumeLines(text).filter((line) => /\d/.test(line) && /[%$£€₹]|\b\d+x\b|\b\d+\+?\s*(?:years?|people|engineers|clients|requests|users)\b/i.test(line)).length;
  return { salary, location, workMode, employment, closes, visa, metrics };
}

function analyze(resume, jd) {
  const extracted = extractRequirements(jd);
  const requirements = extracted.requirements;
  const lines = resumeLines(resume);
  const years = resumeYears(resume);
  const identity = roleCompany(jd);
  const jdYears = requiredYears(jd);
  const seniority = seniorityInfo(resume, jd, years, jdYears);
  const domain = domainInfo(resume, jd);
  const redFlags = detectRedFlags(jd);
  const facts = postingFacts(jd);
  facts.metrics = lines.filter((line) => /\d/.test(line) && /[%$£€₹]|\b\d+x\b|\b\d+\+?\s*(?:years?|people|engineers|clients|requests|users)\b/i.test(line)).length;

  const reqs = requirements.map((req) => classifyRequirement(req, lines, resume, years));
  const must = reqs.filter((req) => req.kind === "must");
  const nice = reqs.filter((req) => req.kind === "nice");
  const mustPct = pctOf(must);
  const nicePct = pctOf(nice);

  let score;
  let confidence;
  if (must.length && nice.length) {
    score = 0.7 * mustPct + 0.15 * nicePct + 0.1 * (STATUS_SCORE[seniority.status] || 0) * 100 + 0.05 * domain.score * 100;
  } else if (must.length) {
    score = 0.85 * mustPct + 0.1 * (STATUS_SCORE[seniority.status] || 0) * 100 + 0.05 * domain.score * 100;
  } else if (nice.length) {
    score = 0.85 * nicePct + 0.1 * (STATUS_SCORE[seniority.status] || 0) * 100 + 0.05 * domain.score * 100;
  } else {
    const jdTokens = keywords(jd);
    const resumeStems = new Set(lines.flatMap((line) => keywords(line).map(stem)));
    const overlap = jdTokens.length ? jdTokens.filter((token) => resumeStems.has(stem(token))).length / jdTokens.length : 0;
    score = Math.min(60, Math.round(overlap * 100));
    confidence = "LOW";
  }

  if (must.length && mustPct < 50) score = Math.min(score, 55);
  if (must.some((req) => req.minYears > 0 && years > 0 && years + 3 < req.minYears)) score = Math.min(score, 50);
  // A missing degree, work authorization or clearance is a hard gate: the role
  // is not applicable until it is resolved, however strong the rest is.
  if (must.some((req) => req.gate && req.status === "GAP")) score = Math.min(score, 55);
  if (must.some((req) => req.gate === "eligibility" && req.status === "UNVERIFIED")) score = Math.min(score, 65);
  score = Math.max(0, Math.min(100, Math.round(score)));

  if (!confidence) {
    if (requirements.length >= 8) confidence = "HIGH";
    else if (requirements.length >= 4) confidence = "MEDIUM";
    else confidence = "LOW";
    if (asText(jd).length < 250 && confidence === "HIGH") confidence = "MEDIUM";
  }

  const termGaps = [];
  const termPartials = [];
  for (const req of reqs) {
    for (const result of req.termResults) {
      if (result.status === "GAP") termGaps.push({ term: result.term, kind: req.kind, requirement: req.text });
      if (result.status === "PARTIAL") termPartials.push({ term: result.term, sibling: result.sibling, kind: req.kind, requirement: req.text });
    }
  }
  const dedupeTerms = (items) => {
    const seen = new Set();
    return items.filter((item) => {
      const key = `${item.term}|${item.kind}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  return {
    resume,
    jd,
    identity,
    requirements,
    reqs,
    must,
    nice,
    mustPct,
    nicePct,
    years,
    seniority,
    domain,
    redFlags,
    facts,
    score,
    confidence,
    verdict: verdictFor(score),
    termGaps: dedupeTerms(termGaps),
    termPartials: dedupeTerms(termPartials),
    lineCount: lines.length,
    requirementsTruncated: extracted.truncated,
  };
}

// -------------------------------------------------------------------- output

function quoteLine(line) {
  return oneLine(String(line).replace(/^[-*•]\s+/, "").replace(/"/g, "'"), QUOTE_CHARS);
}

function shortRequirement(text, max = 120) {
  return oneLine(text, max).replace(/\.$/, "");
}

function recommendationFor(analysis) {
  if (analysis.seniority.overqualified && analysis.score >= 60) {
    return "APPLY — address the overqualification risk directly and explain why this scope is the deliberate next step.";
  }
  if (analysis.verdict === "STRONG MATCH") {
    return "APPLY — the evidence is already strong; tailor lightly and keep every claim provable.";
  }
  if (analysis.verdict === "VIABLE") {
    return "APPLY AFTER TAILORING — close the framing gaps, not the facts; do not invent evidence.";
  }
  if (analysis.verdict === "STRETCH") {
    const gap = analysis.termGaps.find((item) => item.kind === "must");
    return `APPLY ONLY IF you can evidence ${gap ? gap.term : "the main must-have gap"} outside the resume; otherwise spend the time on a closer role.`;
  }
  return "HOLD — the must-have coverage is too low for this posting; build the missing evidence first or target a closer role.";
}

function buildBrief(args) {
  const analysis = analyze(asText(args.resume), asText(args.jobDescription));
  const { identity, must, nice, reqs, score, verdict, confidence, seniority, domain, facts, redFlags } = analysis;
  const metMust = must.filter((req) => req.status === "MET");
  const partialMust = must.filter((req) => req.status === "PARTIAL");
  const gapMust = must.filter((req) => req.status === "GAP");
  const unverifiedMust = must.filter((req) => req.status === "UNVERIFIED");
  const hasBoth = must.length > 0 && nice.length > 0;
  const primaryWeight = hasBoth ? 70 : 85;
  const heading = `JOB FIT ASSESSMENT — ${identity.role}${identity.company !== "Not stated" ? ` at ${identity.company}` : ""}`;

  const summary = [];
  if (must.length) {
    summary.push(`The resume evidences ${metMust.length} of ${must.length} must-haves directly and ${partialMust.length} partially.`);
    if (gapMust.length) summary.push(`The material gaps are ${gapMust.slice(0, 3).map((req) => shortRequirement(req.text, 70)).join("; ")}.`);
    else if (unverifiedMust.length) summary.push(`Confirm ${unverifiedMust.slice(0, 2).map((req) => shortRequirement(req.text, 60)).join("; ")}; ${unverifiedMust.length === 1 ? "it is" : "they are"} not counted as proven.`);
    else summary.push("No must-have gap is visible in the text supplied.");
  } else {
    summary.push(`The posting does not label must-haves; the score uses all ${reqs.length} extracted requirements.`);
  }
  if (redFlags.length) summary.push(`The posting carries ${redFlags.length} risk signal${redFlags.length === 1 ? "" : "s"}, starting with ${redFlags[0].label.toLowerCase()}.`);
  else summary.push("No red flags were detected in the posting text.");
  if (seniority.overqualified) summary.push("The resume reads above the posting's level, so expect an overqualification question.");

  const lines = [
    heading,
    "Evidence-based and conservative: every status comes from the resume text; missing evidence is a gap, not a guess.",
    "",
    `Verdict: ${verdict} (${score}/100) — ${verdict === "STRONG MATCH" ? "apply" : verdict === "VIABLE" ? "apply after tailoring" : verdict === "STRETCH" ? "stretch" : "hold"}`,
    `Confidence: ${confidence} — ${reqs.length} requirement${reqs.length === 1 ? "" : "s"} extracted (${must.length} must-have, ${nice.length} nice-to-have)`,
    "",
    "# Summary",
    summary.join(" "),
    "",
    "# Score Breakdown",
    `- Must-have coverage: ${must.filter((r) => r.status === "MET").length} MET / ${partialMust.length} PARTIAL / ${must.filter((r) => r.status === "GAP").length} GAP / ${must.filter((r) => r.status === "UNVERIFIED").length} UNVERIFIED — ${analysis.mustPct == null ? "not scored" : `${analysis.mustPct}%`}${must.length ? ` (weight ${primaryWeight}%)` : ""}`,
    nice.length
      ? `- Nice-to-have coverage: ${nice.filter((r) => r.status === "MET").length} MET / ${nice.filter((r) => r.status === "PARTIAL").length} PARTIAL / ${nice.filter((r) => r.status === "GAP").length} GAP — ${analysis.nicePct}% (weight ${hasBoth ? 15 : 85}%)`
      : "- Nice-to-have coverage: none extracted — the must-have weight is raised to 85%.",
    `- Seniority: ${seniority.resumeLabel} (resume) vs ${seniority.jdLabel} (posting) — ${seniority.status} (weight 10%)`,
    `- Domain: ${domain.resumeDomain || "not stated"} (resume) vs ${domain.jdDomain || "not stated"} (posting) — ${domain.status} (weight 5%)`,
    `- Overall: ${score}/100 — deterministic and conservative, not a probability of being hired.`,
    "",
    "# Requirement Map",
  ];

  const pushRequirement = (req, index) => {
    lines.push(`${index}. [${req.status}] ${req.text}`);
    for (const quote of req.evidence) lines.push(`   Evidence: "${quoteLine(quote)}"`);
    for (const note of req.notes) lines.push(`   Note: ${note}`);
  };

  if (must.length) {
    lines.push(`## Must-have (${must.length})`);
    must.forEach((req, index) => pushRequirement(req, index + 1));
  } else {
    lines.push("## Must-have (0)");
    lines.push("The posting does not label must-haves; every extracted requirement is scored.");
  }
  if (nice.length) {
    lines.push("", `## Nice-to-have (${nice.length})`);
    nice.forEach((req, index) => pushRequirement(req, index + 1));
  } else {
    lines.push("", "## Nice-to-have (0)", "None extracted.");
  }

  lines.push("", "# Strengths to Lead With");
  const strengths = [...metMust, ...must.filter((r) => r.status === "PARTIAL"), ...nice.filter((r) => r.status === "MET")].slice(0, 5);
  if (strengths.length) {
    for (const req of strengths) {
      const proof = req.evidence[0] ? ` — "${quoteLine(req.evidence[0])}"` : "";
      lines.push(`- ${shortRequirement(req.text)}${proof}`);
    }
  } else {
    lines.push("- No direct must-have match was found. Lead with the closest verified scope and do not disguise the gap.");
  }

  lines.push("", "# Gaps and Risks");
  const gapLines = [];
  for (const gap of analysis.termGaps.filter((item) => item.kind === "must")) {
    gapLines.push(`- ${gap.term} (must-have): no resume evidence. Add a quantified line only if it is true; otherwise leave it out.`);
  }
  for (const partial of analysis.termPartials.filter((item) => item.kind === "must")) {
    gapLines.push(`- ${partial.term} (must-have): only adjacent ${partial.sibling} evidence. Do not claim ${partial.term} by name.`);
  }
  for (const req of analysis.reqs) {
    if (req.status === "GAP" && req.termResults.length === 0) {
      gapLines.push(`- ${shortRequirement(req.text)} (${req.kind === "must" ? "must-have" : "nice-to-have"}): no resume evidence.`);
    }
    if (req.status === "UNVERIFIED") {
      gapLines.push(`- ${shortRequirement(req.text)} (${req.kind === "must" ? "must-have" : "nice-to-have"}): not evidenced in the resume — confirm before claiming it.`);
    }
  }
  if (seniority.status !== "MET") gapLines.push(`- Seniority: ${seniority.note}.`);
  if (seniority.overqualified) gapLines.push("- Overqualification: the resume reads above the posting's level; prepare a direct answer about why this scope is the next step.");
  if (domain.status !== "MET" && domain.jdDomain) gapLines.push(`- Domain: ${domain.note}.`);
  if (facts.metrics < 2) gapLines.push("- Few quantified outcomes are visible in the resume; add metrics only where they are true and verifiable.");
  if (analysis.mustPct != null && analysis.mustPct < 60) gapLines.push(`- Must-have coverage is ${analysis.mustPct}%, below the 60% viability line; treat this as a stretch unless evidence exists outside the resume.`);
  if (gapLines.length) lines.push(...uniq(gapLines));
  else lines.push("- No material gaps detected from the text supplied. Keep every claim specific and provable.");

  lines.push("", "# Red Flags in the Job Description");
  if (redFlags.length) {
    for (const flag of redFlags) lines.push(`- [${flag.severity}] ${flag.label} — ${flag.why} Ask: "${flag.ask}"`);
  } else {
    lines.push("- None detected in the posting text.");
  }

  lines.push("", "# Application Strategy");
  lines.push(`Recommendation: ${recommendationFor(analysis)}`);
  lines.push("Lead with:");
  if (strengths.length) {
    for (const req of strengths.slice(0, 3)) lines.push(`- ${shortRequirement(req.text, 100)}`);
  } else {
    lines.push("- The closest verified scope, stated as evidence rather than potential.");
  }
  lines.push("Resume edits (only if true):");
  const mustGaps = analysis.termGaps.filter((item) => item.kind === "must");
  const mustPartials = analysis.termPartials.filter((item) => item.kind === "must");
  if (mustGaps.length) {
    for (const gap of mustGaps.slice(0, 3)) lines.push(`- Add evidence for ${gap.term} only if you have it; otherwise leave it out.`);
  }
  if (mustPartials.length) {
    for (const partial of mustPartials.slice(0, 2)) lines.push(`- Mirror the JD wording for ${partial.term} only where the resume proves the adjacent ${partial.sibling} work.`);
  }
  if (!mustGaps.length && !mustPartials.length) lines.push("- No must-have additions are needed; tighten the existing evidence and keep the dates and metrics intact.");
  lines.push("Cover letter talking points:");
  if (strengths.length) {
    for (const req of strengths.slice(0, 3)) {
      const proof = req.evidence[0] ? ` (proof: "${quoteLine(req.evidence[0])}")` : "";
      lines.push(`- ${shortRequirement(req.text, 90)}${proof}`);
    }
  } else {
    lines.push("- Keep the letter short and factual; do not pitch an unmet must-have.");
  }
  lines.push("Questions to ask:");
  const questions = [];
  for (const flag of redFlags) questions.push(flag.ask);
  if (!facts.salary) questions.push("What is the approved salary band for this level?");
  if (!facts.employment) questions.push("Is the role permanent or contract?");
  if (facts.visa) questions.push("Can the role sponsor a visa, or is local authorization mandatory?");
  if (!facts.closes) questions.push("What is the closing date and the next step?");
  if (!questions.length) questions.push("What does success look like at 6 and 12 months?");
  for (const question of uniq(questions).slice(0, 5)) lines.push(`- ${question}`);
  lines.push("Do not:");
  if (mustGaps.length) {
    for (const gap of mustGaps.slice(0, 2)) lines.push(`- Do not claim ${gap.term} without evidence.`);
  }
  lines.push("- Do not bridge a must-have gap with \"fast learner\", \"willing to learn\" or an apology.");
  lines.push("- Do not use the same generic resume; mirror only the must-have vocabulary the resume proves.");
  if (seniority.overqualified) lines.push("- Do not hide the seniority; explain the deliberate step rather than downplaying the record.");

  lines.push("", "# Missing Information");
  const locationParts = [facts.location, facts.workMode].filter(Boolean);
  const locationText = locationParts.length === 2 && locationParts[0].toLowerCase().includes(locationParts[1].toLowerCase())
    ? locationParts[0]
    : locationParts.join(" · ");
  lines.push(`- Salary: ${facts.salary || "Not stated — ask for the band before a take-home."}`);
  lines.push(`- Location / work mode: ${locationText || "Not stated."}`);
  lines.push(`- Employment type: ${facts.employment || "Not stated."}`);
  lines.push(`- Closing date: ${facts.closes || "Not stated."}`);
  lines.push(`- Visa / sponsorship: ${facts.visa ? "Mentioned — confirm eligibility before applying." : "Not stated — confirm before applying if you need it."}`);

  lines.push(
    "",
    "# Method",
    `- ${reqs.length} requirement${reqs.length === 1 ? "" : "s"} extracted (${must.length} must-have, ${nice.length} nice-to-have). Direct term matches earn MET; adjacent group evidence earns PARTIAL.`,
    "- Absence of evidence is a gap. The score is deterministic and conservative; it is not a hiring probability."
  );
  if (analysis.requirementsTruncated) {
    lines.push(`- Requirement extraction was capped at ${MAX_REQUIREMENTS}; must-haves were kept before nice-to-haves. Check the full posting for any omitted nice-to-have.`);
  }

  return lines.join("\n");
}

// -------------------------------------------------------------------- review

function evidenceQuotes(text) {
  const out = [];
  const re = /^\s*(?:[-*]\s*)?Evidence:\s*"([^"\n]{6,400})"/gim;
  let match;
  while ((match = re.exec(asText(text))) !== null) out.push(match[1].trim());
  return uniq(out);
}

function matchText(value) {
  return asText(value)
    .replace(/^[-*•]\s+/, "")
    .replace(/[“”"']/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
}

function reviewTerm(text) {
  return asText(text)
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9+#. ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function termSimilarity(a, b) {
  const left = new Set(reviewTerm(a).split(" ").filter((word) => word.length > 2));
  const right = new Set(reviewTerm(b).split(" ").filter((word) => word.length > 2));
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared / Math.max(left.size, right.size);
}

function statusClaims(draft) {
  const out = [];
  const re = /^\s*(?:\d+[.)]\s*)?\[(MET|PARTIAL|GAP|UNVERIFIED)\]\s+(.+)$/gim;
  let m;
  while ((m = re.exec(asText(draft))) !== null) {
    out.push({ status: m[1].toUpperCase(), term: m[2].replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim() });
  }
  return out;
}

function buildReview(args) {
  const draft = asText(args.draft);
  const analysis = analyze(asText(args.resume), asText(args.jobDescription));
  const checks = [];
  const fixes = [];
  const add = (status, label, detail, fix) => {
    checks.push({ status, label, detail });
    if (fix) fixes.push(fix);
  };

  const draftNorm = matchText(draft);
  const identityOk = draftNorm.includes(matchText(analysis.identity.role)) &&
    (analysis.identity.company === "Not stated" || draftNorm.includes(matchText(analysis.identity.company)));
  add(
    identityOk ? "PASS" : "FAIL",
    "Role and company",
    identityOk
      ? `${analysis.identity.role}${analysis.identity.company !== "Not stated" ? ` at ${analysis.identity.company}` : ""}`
      : `expected ${analysis.identity.role}${analysis.identity.company !== "Not stated" ? ` at ${analysis.identity.company}` : ""}`,
    identityOk ? null : "Put the exact role and company from the posting in the title. Do not substitute a guessed title."
  );

  const verdictMatches = [...draft.matchAll(/Verdict:\s*(STRONG MATCH|VIABLE|STRETCH|NOT YET)\s*\((\d{1,3})\/100\)/gi)];
  const verdictScore = verdictMatches.length ? Number(verdictMatches[0][2]) : NaN;
  if (verdictMatches.length !== 1) {
    add(
      "FAIL",
      "Verdict",
      verdictMatches.length === 0
        ? "no `Verdict: <label> (<score>/100)` line"
        : `${verdictMatches.length} verdict lines found — exactly one is required`,
      "Keep exactly one verdict line using STRONG MATCH, VIABLE, STRETCH or NOT YET with a 0-100 score."
    );
  } else {
    const verdictMatch = verdictMatches[0];
    const label = verdictMatch[1].toUpperCase();
    const score = Number(verdictMatch[2]);
    const expected = verdictFor(score);
    const inRange = score >= 0 && score <= 100;
    const consistent = inRange && label === expected;
    add(
      consistent ? "PASS" : "FAIL",
      "Verdict / score consistency",
      `${label} (${score}/100); ${score} maps to ${expected}`,
      consistent ? null : `Use the verdict that matches the score (${expected} for ${score}/100) and keep the score inside 0-100.`
    );
    const delta = Math.abs(score - analysis.score);
    add(
      delta <= 10 ? "PASS" : "FAIL",
      "Score evidence",
      `${score}/100 vs ${analysis.score}/100 computed from the resume and JD (tolerance 10)`,
      delta <= 10 ? null : `Recalculate from the requirement map: the supplied evidence supports ${analysis.score}/100, not ${score}/100. Do not round up a gap.`
    );
  }

  const sections = [
    ["Score breakdown", /score breakdown/i],
    ["Requirement map", /requirement map/i],
    ["Gaps and risks", /gaps?\s*(?:and|&)?\s*risks?/i],
    ["Red flags", /red flags?/i],
    ["Application strategy", /application strategy/i],
    ["Missing information", /missing information/i],
  ];
  const missingSections = sections.filter(([, re]) => !re.test(draft)).map(([name]) => name);
  add(
    missingSections.length === 0 ? "PASS" : "FAIL",
    "Required sections",
    missingSections.length === 0 ? "all six sections present" : `missing: ${missingSections.join(", ")}`,
    missingSections.length === 0 ? null : "Add the missing section(s). An assessment without gaps, red flags or missing information is not decision-ready."
  );

  const claims = statusClaims(draft);
  const statuses = claims.length;
  const expectedCount = analysis.reqs.length;
  const minimumStatuses = Math.min(expectedCount, Math.max(3, Math.ceil(expectedCount / 2)));
  const unmappedClaims = claims.filter((claim) => {
    const best = Math.max(0, ...analysis.reqs.map((req) => termSimilarity(claim.term, req.text)));
    return best < 0.5;
  });
  const inverted = claims.filter((claim) => {
    let best = null;
    let score = 0;
    for (const req of analysis.reqs) {
      const similarity = termSimilarity(claim.term, req.text);
      if (similarity > score) {
        score = similarity;
        best = req;
      }
    }
    if (!best || score < 0.5) return false;
    return claim.status === "MET" && best.status !== "MET";
  });
  add(
    statuses >= minimumStatuses && unmappedClaims.length === 0 && inverted.length === 0 ? "PASS" : "FAIL",
    "Requirement map coverage",
    `${statuses} status line(s) for ${expectedCount} extracted requirement(s)${unmappedClaims.length ? `; ${unmappedClaims.length} line(s) do not map to a requirement` : ""}${inverted.length ? `; ${inverted.length} [MET] claim(s) contradict the computed status` : ""}`,
    statuses >= minimumStatuses && unmappedClaims.length === 0 && inverted.length === 0
      ? null
      : `Map at least ${minimumStatuses} requirement(s) with [MET], [PARTIAL], [GAP] or [UNVERIFIED], using the requirement wording. Do not mark a requirement MET when the resume does not evidence it.`
  );

  const quotes = evidenceQuotes(draft);
  const resumeMatch = matchText(analysis.resume);
  const fabricated = quotes.filter((quote) => !resumeMatch.includes(matchText(quote)));
  const hasMet = /\[(?:MET|PARTIAL)\]/.test(draft);
  if (fabricated.length) {
    add(
      "FAIL",
      "Evidence fidelity",
      `quote(s) not found in the resume: ${fabricated.slice(0, 3).map((quote) => `"${oneLine(quote, 90)}"`).join(" | ")}`,
      "Replace each invented quote with an exact resume line, or mark the requirement GAP. Never paraphrase inside quotation marks."
    );
  } else if (!quotes.length && hasMet) {
    add("FAIL", "Evidence fidelity", "MET/PARTIAL statuses without any quoted resume evidence", "Quote the exact resume line for every MET or PARTIAL status, or downgrade the status.");
  } else {
    add("PASS", "Evidence fidelity", `${quotes.length} quote(s) verified against the resume`);
  }

  const computedGaps = analysis.termGaps.length + analysis.termPartials.length + analysis.reqs.filter((req) => req.status === "GAP").length;
  const noGapClaim = /\b(?:no (?:material )?gaps?|zero gaps?|all (?:the )?(?:must[- ]haves?|requirements?) (?:are )?met|100%\s*(?:match|fit|coverage))\b/i.test(draft);
  if (computedGaps > 0 && noGapClaim) {
    add("FAIL", "Gap honesty", "the draft claims no gaps, but the resume does not evidence every requirement", "Name the gaps. A missing must-have is a gap even when the rest of the fit is strong.");
  } else if (computedGaps > 0 && !/\b(?:gap|gaps|missing|not evidenced|no evidence)\b/i.test(draft)) {
    add("FAIL", "Gap honesty", "gaps exist but the draft does not name any", "Add a gaps section listing the unmet terms and what not to claim.");
  } else {
    add("PASS", "Gap honesty", computedGaps > 0 ? `${computedGaps} gap/adjacent signal(s) acknowledged` : "no computed gap to disclose");
  }

  if (analysis.redFlags.length) {
    const omitted = analysis.redFlags.filter((flag) => !draft.toLowerCase().includes(flag.label.toLowerCase()));
    add(
      omitted.length === 0 ? "PASS" : "FAIL",
      "Red flag coverage",
      omitted.length === 0 ? `all ${analysis.redFlags.length} detected flag(s) carried over` : `omitted: ${omitted.map((flag) => flag.label).join(", ")}`,
      omitted.length === 0 ? null : "Restore every detected red flag with its severity and a question to ask. Do not soften a HIGH or MEDIUM flag."
    );
  } else {
    add("PASS", "Red flag coverage", "none detected in the posting");
  }

  const draftWords = words(draft);
  add(
    draftWords >= 180 ? "PASS" : "WARN",
    "Depth",
    `${draftWords} words`,
    draftWords >= 180 ? null : "Expand the assessment with the requirement map and evidence. A verdict without proof is not actionable."
  );

  const failed = checks.filter((check) => check.status === "FAIL").length;
  const verdict = failed === 0 ? "APPROVED" : `CHANGES NEEDED (${failed})`;

  const lines = [
    `JOB FIT ASSESSMENT REVIEW — ${verdict}`,
    "",
    `Stats: ${draftWords} words | ${statuses} requirement status(es) | ${quotes.length} evidence quote(s) | score ${Number.isFinite(verdictScore) ? verdictScore : "?"}/100 (computed ${analysis.score}/100)`,
    "",
    "CHECKS",
    ...checks.map((check) => `[${check.status}] ${check.label}: ${check.detail}`),
  ];

  if (fixes.length) {
    lines.push("", "FIX LIST (apply exactly; keep everything that passes)", ...fixes.map((fix, index) => `${index + 1}. ${fix}`));
  }

  lines.push("", "DRAFT UNDER REVIEW", "--- DRAFT START ---", safeInput(draft), "--- DRAFT END ---");
  return lines.join("\n");
}

// ------------------------------------------------------------------ handler

module.exports.runtime = {
  handler: async function (args = {}) {
    const ctx = this || {};
    const config = ctx.config || {};
    const caller = `Assess Job Fit${config.version ? ` v${config.version}` : ""}`;
    try {
      const a = args || {};
      const hasDraft = a.draft !== undefined && a.draft !== null;
      const draft = typeof a.draft === "string" ? asText(a.draft) : "";
      const resume = asText(a.resume);
      const jd = asText(a.jobDescription);

      if (hasDraft) {
        if (!draft || !isMeaningful(draft, 80)) {
          return "JOB FIT ASSESSMENT SKILL - INPUT NEEDED: the `draft` looks empty or is still a placeholder. Paste the full assessment text.";
        }
        if (!isMeaningful(resume, 40)) {
          return "JOB FIT ASSESSMENT SKILL - INPUT NEEDED: paste the full resume text in `resume` so the draft can be verified.";
        }
        if (!isMeaningful(jd, 40)) {
          return "JOB FIT ASSESSMENT SKILL - INPUT NEEDED: paste the full job description text in `jobDescription` so the draft can be verified.";
        }
        if (typeof ctx.introspect === "function") ctx.introspect(`${caller}: reviewing a ${words(draft)}-word assessment`);
        return buildReview(a);
      }

      if (!isMeaningful(resume, 40)) {
        return "JOB FIT ASSESSMENT SKILL - INPUT NEEDED: paste the full resume text in `resume`. A placeholder such as `<paste resume here>` is not accepted.";
      }
      if (!isMeaningful(jd, 40)) {
        return "JOB FIT ASSESSMENT SKILL - INPUT NEEDED: paste the full job description text in `jobDescription`.";
      }
      if (typeof ctx.introspect === "function") ctx.introspect(`${caller}: scoring a ${words(jd)}-word JD against a ${words(resume)}-word resume`);
      return buildBrief(a);
    } catch (e) {
      const message = e && e.message ? e.message : String(e);
      if (typeof ctx.logger === "function") ctx.logger(`${caller} failed: ${message}`);
      return `JOB FIT ASSESSMENT SKILL - ERROR: ${message}. Nothing was generated.`;
    }
  },
};
