// Local contract tests for the four skills in this repo.
// Run: node .\tests\skills.test.js
// Mocks the AnythingLLM runtime context ({ config, runtimeArgs, introspect,
// logger }) and asserts manifest validity, generation, header formatting and
// the deterministic review modes.
"use strict";

const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const SKILLS = ["assess-job-fit", "edit-british-english", "extract-job-description", "write-cover-letter"];
const SETUP_KEYS = ["CANDIDATE_NAME", "CANDIDATE_EMAIL", "CANDIDATE_PHONE", "LINKEDIN_URL", "GITHUB_URL"];

const resume = [
  "Jane Smith — Principal Platform Architect, Seattle WA",
  "jane@example.com | +1 555 010 0000",
  "21 years in platform engineering.",
  "",
  "EXPERIENCE",
  "Acme Corp — Principal Platform Architect (2016 - Present)",
  "- Led cloud platform migration cutting infrastructure spend 38% ($2.4M/yr) across Azure and AKS for 120+ engineers.",
  "- Consolidated 7 CI/CD toolchains into one GitOps pipeline, cutting release lead time from 9 days to 2 days.",
  "- Mentored 12 architects and ran a Kafka event platform serving 4M requests/month.",
  "- Owned the observability roadmap for a multi-tenant platform.",
  "",
  "Initech — Senior Engineer (2008 - 2016)",
  "- Delivered enterprise integration and data platforms for two Fortune 500 clients.",
  "- Built the CI/CD baseline that cut manual release work by 30%.",
  "",
  "EDUCATION",
  "BSc Computer Science, University of Washington, 2004.",
].join("\n");

const jobDescription = [
  "Senior Platform Architect — Globex (Remote, UK).",
  "Requirements: 10+ years of infrastructure experience, Kubernetes cluster design and upgrades at scale, GitOps delivery, Terraform and FinOps.",
  "You will lead platform strategy and own the observability roadmap for a multi-tenant platform.",
].join("\n");

const CONTACT = {
  candidateName: "Jane Smith",
  candidateEmail: "jane@example.com",
  candidatePhone: "+1 555 010 0000",
  linkedinUrl: "linkedin.com/in/janesmith",
  githubUrl: "https://github.com/janedoe",
};

function loadSkill(slug, expectedParamCount, setupKeys = []) {
  const dir = path.join(root, slug);
  const files = fs.readdirSync(dir).sort();
  assert.deepStrictEqual(files, ["README.md", "handler.js", "plugin.json"], `${slug}: exactly three files, no common.js`);

  const plugin = JSON.parse(fs.readFileSync(path.join(dir, "plugin.json"), "utf8"));
  assert.strictEqual(plugin.hubId, slug, `${slug}: hubId == folder name`);
  assert.strictEqual(plugin.schema, "skill-1.0.0", `${slug}: schema`);
  assert.strictEqual(plugin.active, true, `${slug}: active`);
  assert.strictEqual(plugin.imported, true, `${slug}: imported`);
  assert.ok(plugin.name && plugin.version && plugin.description, `${slug}: identity fields`);
  assert.strictEqual(plugin.entrypoint.file, "handler.js", `${slug}: entrypoint file`);

  const params = plugin.entrypoint.params;
  assert.strictEqual(Object.keys(params).length, expectedParamCount, `${slug}: lean parameter set`);
  for (const [key, spec] of Object.entries(params)) {
    assert.ok(spec.description, `${slug}: ${key} has a description`);
    assert.ok(["string", "number", "boolean"].includes(spec.type), `${slug}: ${key} has a valid type`);
  }

  assert.deepStrictEqual(
    Object.keys(plugin.setup_args || {}).sort(),
    setupKeys.slice().sort(),
    `${slug}: expected setup args`
  );

  assert.ok(Array.isArray(plugin.examples) && plugin.examples.length >= 2, `${slug}: examples present`);
  for (const ex of plugin.examples) {
    const call = JSON.parse(ex.call);
    assert.ok(call && typeof call === "object", `${slug}: example call parses`);
    for (const key of Object.keys(call)) {
      assert.ok(params[key], `${slug}: example key ${key} is a declared param`);
    }
  }

  const { handler } = require(path.join(dir, "handler.js")).runtime;
  assert.strictEqual(typeof handler, "function", `${slug}: runtime.handler exported`);
  return { plugin, handler };
}

function makeCtx(plugin, runtimeArgs = {}) {
  return {
    config: { name: plugin.name, hubId: plugin.hubId, version: plugin.version },
    runtimeArgs,
    introspect: () => {},
    logger: () => {},
  };
}

const cleanLetter = [
  "Jane Smith",
  "jane@example.com | +1 555 010 0000",
  "linkedin.com/in/janesmith | github.com/janedoe",
  "",
  "Hiring Team, Globex",
  "Senior Platform Architect — Remote, UK",
  "",
  "Dear Hiring Team,",
  "",
  "I am applying for the Senior Platform Architect role at Globex, remote from the UK. My CV spans 21 years and carries more history than any one role needs; this letter is deliberately selective, focusing on the platform, delivery and cost work that maps most directly to your scope. The result is a shorter, more relevant account, not a reduced record.",
  "",
  "As I read it, this role is asking for someone to own platform strategy and the observability roadmap for a multi-tenant estate, while keeping delivery safe and infrastructure spend under control. Success looks like a platform that a large engineering organisation can build on without the operational drag that usually accumulates at that scale. That means the platform has to stay reliable, observable and financially defensible at the same time.",
  "",
  "The direct matches are strong:",
  "- **Platform strategy and ownership:** At Acme Corp I owned the observability roadmap for a multi-tenant platform and set the platform direction for 120+ engineers, including the cloud migration that cut infrastructure spend by 38% ($2.4M a year).",
  "- **Kubernetes at scale:** My Kubernetes work has been on AKS, where I delivered that migration and the multi-tenant platform for 120+ engineers, so the operating model is familiar even though your estate may run a different distribution.",
  "- **GitOps delivery:** I consolidated 7 CI/CD toolchains into one GitOps pipeline, cutting release lead time from 9 days to 2 days across the platform.",
  "- **Observability:** I owned the observability roadmap for a multi-tenant platform and ran a Kafka event platform serving 4M requests a month, so request-level visibility was part of the operating model rather than an afterthought.",
  "",
  "Two areas need a more careful account:",
  "- **Terraform and FinOps:** FinOps is direct evidence — the 38% ($2.4M a year) infrastructure reduction was a cost programme. Terraform is the tool difference: my cloud platform work has been on Azure and AKS rather than Terraform, so the declarative, reviewable change model is familiar but the tool itself is not.",
  "- **Terraform at production depth:** this is the thinnest part of my toolset. I am currently completing the HashiCorp Terraform Associate certification and rebuilding a lab platform in Terraform, with the same declarative, reviewable approach I use for platform change, so I can close the gap rather than describe it.",
  "",
  "I would welcome a technical conversation about the platform roadmap and the observability priorities. The 38% cost programme is a useful example to walk through. Thank you for your time and consideration.",
  "",
  "Sincerely,",
  "Jane Smith",
].join("\n");

const jobPosting = {
  "@context": "https://schema.org",
  "@type": "JobPosting",
  title: "Senior Platform Architect",
  hiringOrganization: { "@type": "Organization", name: "Globex" },
  jobLocation: {
    "@type": "Place",
    address: { addressLocality: "London", addressCountry: "GB" },
  },
  employmentType: "FULL_TIME",
  datePosted: "2026-01-05",
  validThrough: "2026-02-05",
  baseSalary: {
    "@type": "MonetaryAmount",
    currency: "GBP",
    value: { "@type": "QuantitativeValue", minValue: 90000, maxValue: 110000, unitText: "YEAR" },
  },
  description: [
    "<p>We are looking for a Senior Platform Architect to lead our platform strategy.</p>",
    "<h2>Responsibilities</h2>",
    "<ul><li>Lead platform strategy across Azure and AKS.</li>",
    "<li>Own the observability roadmap for a multi-tenant platform.</li></ul>",
    "<h2>Requirements</h2>",
    "<ul><li>10+ years of infrastructure experience.</li>",
    "<li>Kubernetes cluster design and upgrades at scale.</li>",
    "<li>GitOps delivery with Terraform and FinOps.</li></ul>",
    "<h2>Nice to have</h2>",
    "<ul><li>Experience with Kafka event platforms.</li></ul>",
  ].join(""),
};

const jobPageHtml = [
  "<!doctype html><html><head>",
  "<title>Senior Platform Architect - Globex | Careers</title>",
  '<meta property="og:site_name" content="Globex">',
  '<script type="application/ld+json">',
  JSON.stringify(jobPosting),
  "</script></head><body>",
  "<header><nav>Home | Jobs | About</nav><a>Sign in</a></header>",
  "<main><h1>Senior Platform Architect</h1><p>Apply now</p><p>Save this job</p></main>",
  "<footer>© Globex. All rights reserved. Privacy policy.</footer>",
  "</body></html>",
].join("\n");

const pastedJobText = [
  "Senior Platform Architect — Globex (Remote, UK).",
  "Requirements: 10+ years of infrastructure experience, Kubernetes cluster design and upgrades at scale, GitOps delivery, Terraform and FinOps.",
  "You will lead platform strategy and own the observability roadmap for a multi-tenant platform.",
].join("\n");

const fallbackJobText = [
  "Job title: Data Platform Engineer",
  "Company: Acme Data Ltd",
  "Location: Hybrid - Manchester, UK",
  "Job type: Permanent",
  "Salary: £65,000 - £80,000 per year",
  "Posted: 2 days ago",
  "",
  "We are looking for a data platform engineer to build reliable pipelines.",
  "You will design and operate batch and streaming data pipelines.",
  "You will work with Python, SQL, Airflow, dbt and Snowflake.",
  "You have 5+ years of data engineering experience.",
  "Experience with Kafka is desirable.",
  "Benefits: 25 days holiday, pension and private medical cover.",
  "Closing date: 31 January 2026.",
].join("\n");

const skillDirs = fs
  .readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "tests")
  .map((entry) => entry.name)
  .sort();
assert.deepStrictEqual(skillDirs, SKILLS.slice().sort(), "repo contains exactly the declared skill folders");

// No skill may chain into the opt-in British English pass on its own.
for (const slug of ["assess-job-fit", "extract-job-description", "write-cover-letter"]) {
  const source = fs.readFileSync(path.join(root, slug, "handler.js"), "utf8");
  assert.ok(!/edit-british-english/i.test(source), `${slug}: handler does not call the edit-british-english skill`);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, slug, "plugin.json"), "utf8"));
  assert.ok(!/edit-british-english/i.test(manifest.description), `${slug}: manifest does not trigger a British English pass`);
}

(async () => {
  // -------------------------------------------------------- write-cover-letter
  {
    const { plugin, handler } = loadSkill("write-cover-letter", 9, SETUP_KEYS);
    assert.deepStrictEqual(Object.keys(plugin.entrypoint.params).sort(), [
      "assessment", "candidateEmail", "candidateName", "candidatePhone", "draft", "githubUrl", "jobDescription", "linkedinUrl", "resume",
    ].sort());

    const fitAssessment = [
      "JOB FIT ASSESSMENT — Senior Platform Architect at Globex",
      "Verdict: STRONG MATCH (90/100) — apply",
      "",
      "# Requirement Map",
      "1. [MET] 10+ years of infrastructure experience",
      "2. [MET] Kubernetes cluster design and upgrades at scale",
      "3. [MET] GitOps delivery",
      "4. [PARTIAL] Terraform and FinOps",
    ].join("\n");

    const ctx = makeCtx(plugin);
    const brief = await handler.call(ctx, { resume, jobDescription, assessment: fitAssessment, ...CONTACT });
    assert.strictEqual(typeof brief, "string");
    assert.ok(brief.includes("COVER LETTER BRIEF"));
    assert.ok(brief.includes("Jane Smith\njane@example.com | +1 555 010 0000\nlinkedin.com/in/janesmith | github.com/janedoe"), "letter: exactly three contact lines");
    assert.ok(brief.includes("420-560") && brief.includes("480-540"), "letter: 420-560 word budget with senior target");
    assert.ok(!brief.includes("300-500"), "letter: old 300-500 budget removed");
    assert.ok(brief.includes("Five moves") && brief.includes("career frame") && brief.includes("Role understanding"), "letter: first two moves required");
    assert.ok(brief.includes("Direct matches") && brief.includes("Partial matches") && brief.includes("Gaps and plan"), "letter: match and gap sections required");
    assert.ok(brief.includes("Silent Requirement Map") && brief.includes("MATCH") && brief.includes("PARTIAL") && brief.includes("GAP"), "letter: requirement map");
    assert.ok(!brief.includes("TRANSFERABLE") && !brief.includes("OMIT"), "letter: old transferable/omit map removed");
    assert.ok(brief.includes("Address Block and Salutation") && brief.includes("Recipient and company") && brief.includes("Role and location"), "letter: two-line address block required");
    assert.ok(brief.includes("exactly two plain address lines") && brief.includes("Never put the recipient and role on the same line"), "letter: address lines kept separate");
    assert.ok(brief.includes("Never write `To:`") && !brief.includes("To: <Company> Hiring Team"), "letter: no To/Re labels");
    assert.ok(brief.includes("Dear Hiring Team,"), "letter: universal salutation");
    assert.ok(brief.includes("Never use `To whom it may concern`"), "letter: banned salutation rule");
    assert.ok(brief.includes("Sign off with `Sincerely,`"), "letter: neutral default sign-off");
    assert.ok(!brief.includes("edit-british-english") && !brief.includes("British English (required)"), "letter: no automatic British English pass");
    assert.ok(brief.includes("match the resume's English variety") && brief.includes("Do not convert to another variety"), "letter: language variety follows the resume");
    assert.ok(brief.includes("Google Sans") && brief.includes("DOCX Production Spec"), "letter: Google Sans spec");
    assert.ok(brief.includes("# Output Contract") && brief.includes("create-docx-file"), "letter: DOCX output contract");
    assert.ok(brief.includes("not a markdown block") && brief.includes("Do not return the letter as a code fence"), "letter: markdown output banned");
    assert.ok(brief.includes("includeTitlePage") && brief.includes("false"), "letter: no title page in DOCX");
    assert.ok(brief.includes("Firstname-Lastname-Cover-Letter-<Company>.docx"), "letter: DOCX file name");
    assert.ok(brief.includes("Document Generation") && brief.includes("Settings → Agent Skills"), "letter: document-tool fallback");
    assert.ok(!brief.includes("output ONLY the finished letter"), "letter: old markdown-first instruction removed");
    assert.ok(brief.includes("NO COMPANY-DIRECTED SPECULATION"), "letter: company-promise ban");
    assert.ok(brief.includes("PERSONAL DEVELOPMENT PLANS ARE ALLOWED"), "letter: gap plan allowed");
    assert.ok(brief.includes("NEVER HIDE A GAP") && brief.includes("Never use `bloated`"), "letter: honest gap and career framing rules");
    assert.ok(brief.includes("--- ASSESSMENT START ---") && brief.includes("[PARTIAL] Terraform and FinOps"), "letter: assessment handed through");
    assert.ok(!/INPUT NEEDED/.test(brief));

    const fallback = await handler.call(
      makeCtx(plugin, { CANDIDATE_NAME: "Saved Name", LINKEDIN_URL: "linkedin.com/in/saved", GITHUB_URL: "github.com/saved" }),
      { resume, jobDescription }
    );
    assert.ok(fallback.includes("Saved Name") && fallback.includes("linkedin.com/in/saved") && fallback.includes("github.com/saved"), "letter: setup fallbacks");

    const missing = await handler.call(ctx, { resume: "", jobDescription: "" });
    assert.ok(missing.includes("COVER LETTER SKILL - INPUT NEEDED"));
    const placeholder = await handler.call(ctx, { resume: "<paste resume here>", jobDescription });
    assert.ok(placeholder.includes("INPUT NEEDED"));

    const clean = await handler.call(ctx, { draft: cleanLetter, resume, assessment: fitAssessment, ...CONTACT });
    assert.ok(clean.includes("COVER LETTER REVIEW — APPROVED"), "letter review: clean draft approved");
    assert.ok(/\[PASS\] Word count/.test(clean) && /\[PASS\] Salutation/.test(clean) && /\[PASS\] Sign-off/.test(clean));
    assert.ok(/\[PASS\] Career framing/.test(clean) && /\[PASS\] Role understanding/.test(clean), "letter review: career frame and role understanding verified");
    assert.ok(/\[PASS\] Direct matches/.test(clean) && /\[PASS\] Partial matches/.test(clean) && /\[PASS\] Gaps and plan/.test(clean), "letter review: direct, partial and gap coverage verified");
    assert.ok(/\[PASS\] Assessment alignment/.test(clean), "letter review: assessment alignment verified");
    assert.ok(/\[PASS\] No To\/Re header/.test(clean) && /\[PASS\] Address lines/.test(clean) && /\[PASS\] Contact block/.test(clean), "letter review: clean header accepted");
    assert.ok(clean.includes("21 years in resume"), "letter review: career length reported");
    assert.ok(!clean.includes("edit-british-english"), "letter review: no automatic British English pass");

    const bad = [
      "To: Globex Hiring Team",
      "Re: Senior Platform Architect",
      "",
      "To whom it may concern,",
      "",
      "I am writing to express my keen interest in the role. I am a passionate self-starter who would hit the ground running.",
      "",
      "Although I have not used Kubernetes, I am a fast learner and believe I would be a great fit. I increased revenue by 250% and saved $9M.",
      "",
      "Two things I would bring in the first month: an evaluation harness and a public verdict on your protocol experiments. You should consolidate your tooling.",
      "",
      "Regards",
    ].join("\n");
    const badReview = await handler.call(ctx, { draft: bad, resume, ...CONTACT });
    assert.ok(badReview.includes("COVER LETTER REVIEW — CHANGES NEEDED"), "letter review: bad draft rejected");
    assert.ok(/\[FAIL\] Word count/.test(badReview));
    assert.ok(/\[FAIL\] Clichés/.test(badReview));
    assert.ok(/\[FAIL\] Career framing/.test(badReview), "letter review: missing long-career frame caught");
    assert.ok(/\[FAIL\] Role understanding/.test(badReview), "letter review: missing role paraphrase caught");
    assert.ok(/\[FAIL\] Direct matches/.test(badReview) && /\[FAIL\] Partial matches/.test(badReview), "letter review: missing direct/partial sections caught");
    assert.ok(/\[FAIL\] Gaps and plan/.test(badReview), "letter review: missing gap plan caught");
    assert.ok(/\[FAIL\] Apologetic \/ self-deprecating language/.test(badReview));
    assert.ok(/\[FAIL\] Company-directed speculation/.test(badReview));
    assert.ok(badReview.includes('"I would …"') && badReview.includes("first-30/60/90-day promise"), "letter review: speculation labels");
    assert.ok(/\[FAIL\] Match bullets/.test(badReview));
    assert.ok(/\[FAIL\] Salutation/.test(badReview) && badReview.includes("To whom it may concern"), "letter review: banned salutation caught");
    assert.ok(/\[FAIL\] No To\/Re header/.test(badReview), "letter review: memo header caught");
    assert.ok(/\[FAIL\] Sign-off/.test(badReview), "letter review: missing signature caught");
    assert.ok(/\[FAIL\] Contact block/.test(badReview), "letter review: missing contact block caught");
    assert.ok(/\[FAIL\] Zero-fabrication/.test(badReview), "letter review: fabricated numbers caught");
    assert.ok(badReview.includes("250") && badReview.includes("9"), "letter review: unsupported numbers listed");
    assert.ok(badReview.includes("FIX LIST"));

    const mergedHeader = cleanLetter.replace(
      "Jane Smith\njane@example.com | +1 555 010 0000\nlinkedin.com/in/janesmith | github.com/janedoe",
      "Jane Smith jane@example.com | +1 555 010 0000 blog.example.com | github.com/janedoe"
    );
    const mergedReview = await handler.call(ctx, { draft: mergedHeader, resume, ...CONTACT });
    assert.ok(mergedReview.includes("expected 3 header line(s), found 1"), "letter review: merged header caught");
    assert.ok(mergedReview.includes("unexpected contact detail"), "letter review: blog URL in header caught");

    const mergedAddress = cleanLetter.replace(
      "\n\nDear Hiring Team,",
      "\n\nTo: the CTO and hiring team, Clearer.io Re: Staff AI Engineer, Agentic Systems — Remote (UK or Ireland)\n\nDear Hiring Team,"
    );
    const mergedAddressReview = await handler.call(ctx, { draft: mergedAddress, resume, ...CONTACT });
    assert.ok(/\[FAIL\] No To\/Re header/.test(mergedAddressReview), "letter review: merged To/Re line caught");
    assert.ok(/\[FAIL\] Address lines/.test(mergedAddressReview), "letter review: merged address line caught");
    assert.ok(mergedAddressReview.includes("Clearer.io"), "letter review: bad merged line named");

    const noAddress = cleanLetter.replace("Hiring Team, Globex\nSenior Platform Architect — Remote, UK\n\n", "");
    const noAddressReview = await handler.call(ctx, { draft: noAddress, resume, ...CONTACT });
    assert.ok(/\[FAIL\] Address lines/.test(noAddressReview), "letter review: missing address lines caught");

    const softGapLetter = cleanLetter.replace(
      "Terraform is the tool difference:",
      "My closest equivalents are ASOS payment and checkout platform work, but the tool difference is:"
    );
    const softGapReview = await handler.call(ctx, { draft: softGapLetter, resume, ...CONTACT });
    assert.ok(softGapReview.includes("COVER LETTER REVIEW — APPROVED"), "letter review: soft gap phrasing does not fail");
    assert.ok(/\[WARN\] Gap phrasing/.test(softGapReview), "letter review: closest-equivalent framing warned");
    assert.ok(softGapReview.includes('"closest equivalent" framing'), "letter review: closest-equivalent label");
    assert.ok(/\[PASS\] Partial matches/.test(softGapReview), "letter review: partial match still recognised");

    const noPlanLetter = cleanLetter.replace(
      "I am currently completing the HashiCorp Terraform Associate certification and rebuilding a lab platform in Terraform, with the same declarative, reviewable approach I use for platform change, so I can close the gap rather than describe it.",
      "This is the thinnest part of my toolset."
    );
    const noPlanReview = await handler.call(ctx, { draft: noPlanLetter, resume, ...CONTACT });
    assert.ok(/\[FAIL\] Gaps and plan/.test(noPlanReview), "letter review: gap without plan caught");
    assert.ok(noPlanReview.includes("gap named without a concrete plan"), "letter review: missing plan explained");

    const noGapLetter = cleanLetter.replace(
      "- **Terraform at production depth:** this is the thinnest part of my toolset. I am currently completing the HashiCorp Terraform Associate certification and rebuilding a lab platform in Terraform, with the same declarative, reviewable approach I use for platform change, so I can close the gap rather than describe it.",
      "- **Terraform at production depth:** No gaps. All requirements met."
    );
    const noGapReview = await handler.call(ctx, { draft: noGapLetter, resume, ...CONTACT });
    assert.ok(/\[FAIL\] Gaps and plan/.test(noGapReview), "letter review: no-gap claim caught");
    assert.ok(noGapReview.includes("no gaps or all requirements met"), "letter review: no-gap claim explained");

    const noFrameLetter = cleanLetter.replace(
      "My CV spans 21 years and carries more history than any one role needs; this letter is deliberately selective, focusing on the platform, delivery and cost work that maps most directly to your scope. The result is a shorter, more relevant account, not a reduced record.",
      "I have led platform and observability work for large engineering organisations."
    );
    const noFrameReview = await handler.call(ctx, { draft: noFrameLetter, resume, ...CONTACT });
    assert.ok(/\[FAIL\] Career framing/.test(noFrameReview), "letter review: missing long-career frame caught");

    const noUnderstandingLetter = cleanLetter.replace(
      "As I read it, this role is asking for someone to own platform strategy and the observability roadmap for a multi-tenant estate, while keeping delivery safe and infrastructure spend under control. Success looks like a platform that a large engineering organisation can build on without the operational drag that usually accumulates at that scale. That means the platform has to stay reliable, observable and financially defensible at the same time.",
      "I have led platform strategy and observability for large engineering organisations, with a record of delivering change across multi-tenant estates."
    );
    const noUnderstandingReview = await handler.call(ctx, { draft: noUnderstandingLetter, resume, ...CONTACT });
    assert.ok(/\[FAIL\] Role understanding/.test(noUnderstandingReview), "letter review: missing role paraphrase caught");

    const noPartialLetter = cleanLetter.replace(
      "- **Terraform and FinOps:** FinOps is direct evidence — the 38% ($2.4M a year) infrastructure reduction was a cost programme. Terraform is the tool difference: my cloud platform work has been on Azure and AKS rather than Terraform, so the declarative, reviewable change model is familiar but the tool itself is not.\n",
      ""
    );
    const noPartialReview = await handler.call(ctx, { draft: noPartialLetter, resume, ...CONTACT });
    assert.ok(/\[FAIL\] Partial matches/.test(noPartialReview), "letter review: missing partial section caught");

    const gapAssessment = [
      "JOB FIT ASSESSMENT — Senior Platform Architect at Globex",
      "Verdict: STRONG MATCH (90/100) — apply",
      "",
      "# Requirement Map",
      "1. [GAP] CKA",
    ].join("\n");
    const gapAlignment = await handler.call(ctx, { draft: cleanLetter, resume, assessment: gapAssessment });
    assert.ok(/\[FAIL\] Assessment alignment/.test(gapAlignment), "letter review: unaddressed assessment gap fails");
    assert.ok(gapAlignment.includes("0/1 gap(s)"), "letter review: assessment gap count reported");

    const altSignoff = cleanLetter.replace("Sincerely,", "Kind regards,");
    const signoffReview = await handler.call(ctx, { draft: altSignoff, resume, ...CONTACT });
    assert.ok(/\[PASS\] Sign-off/.test(signoffReview), "letter review: alternative sign-off accepted");
    assert.ok(!signoffReview.includes("US form"), "letter review: no British-only sign-off rule");

    console.log("PASS write-cover-letter: DOCX output contract + career frame + role understanding + direct/partial/gap plan + review");
  }

  // ------------------------------------------------------------ edit-british-english
  {
    const { plugin, handler } = loadSkill("edit-british-english", 3, []);
    assert.deepStrictEqual(Object.keys(plugin.entrypoint.params).sort(), ["documentType", "draft", "text"]);
    assert.ok(/only when the user explicitly asks/i.test(plugin.description), "british: opt-in only");

    const ctx = makeCtx(plugin);
    const usText = [
      "Subject: Follow-up on the program",
      "",
      "Hi Sarah,",
      "",
      "Thanks for reaching out. I wanted to touch base about the color scheme and organize a deep dive next week. The initial analysis will leverage our center of excellence in London and prioritize the catalog work.",
      "",
      "We have 3 proposals and $2.4M approved. The deadline is January 15, 2026.",
      "",
      "Best,",
      "Jane",
    ].join("\n");

    const brief = await handler.call(ctx, { text: usText, documentType: "email" });
    assert.strictEqual(typeof brief, "string");
    assert.ok(brief.includes("BRITISH ENGLISH BRIEF"));
    assert.ok(brief.includes("# Document Type: Email"));
    assert.ok(brief.includes("Kind regards,"), "british: email sign-off guidance");
    assert.ok(brief.includes("organize → organise") && brief.includes("color → colour") && brief.includes("center → centre"), "british: spelling hints");
    assert.ok(brief.includes("catalog → catalogue") && brief.includes("prioritize → prioritise"), "british: more spelling hints");
    assert.ok(brief.includes("reaching out → getting in touch") && brief.includes("touch base → check in"), "british: vocabulary hints");
    assert.ok(brief.includes("deep dive → closer look") && brief.includes("leverage → use"), "british: idiom hints");
    assert.ok(brief.includes("January 15, 2026"), "british: US date flagged");
    assert.ok(brief.includes('Sign-off: "Best"'), "british: sign-off detected");
    assert.ok(!/INPUT NEEDED/.test(brief));

    const codeText = "Update the `color` token in `organize.css` and see https://example.com/organize for details. The prose is already fine.";
    const codeBrief = await handler.call(ctx, { text: codeText });
    assert.ok(!codeBrief.includes("color → colour") && !codeBrief.includes("organize → organise"), "british: code, URLs and file names protected");

    const cvBrief = await handler.call(ctx, { text: usText, documentType: "cv" });
    assert.ok(cvBrief.includes("# Document Type: CV") && cvBrief.includes("No sign-off belongs in a CV."), "british: CV guidance");

    const cvSource = [
      "Jane Smith",
      "EXPERIENCE",
      "Acme Corp — Principal Platform Architect (2016 - Present)",
      "- Organized the platform program and prioritized the catalog.",
      "",
      "Sincerely,",
      "Jane Smith",
    ].join("\n");
    const cvDraft = cvSource
      .replace("Organized", "Organised")
      .replace("program", "programme")
      .replace("prioritized", "prioritised")
      .replace("catalog", "catalogue");
    const cvReview = await handler.call(ctx, { text: cvSource, draft: cvDraft, documentType: "cv" });
    assert.ok(cvReview.includes("BRITISH ENGLISH REVIEW — CHANGES NEEDED"), "british review: CV sign-off rejected");
    assert.ok(/\[FAIL\] Sign-off/.test(cvReview) && cvReview.includes("should not appear in a CV"), "british review: CV sign-off explained");

    const toneText = "Whilst the update was amazing, we should action it. It is absolutely game-changing.";
    const toneBrief = await handler.call(ctx, { text: toneText });
    assert.ok(toneBrief.includes("Forced Britishisms: 1"), "british: forced Britishism counted");
    assert.ok(/Hyperbole\/superlatives: [1-9]/.test(toneBrief), "british: hyperbole counted");

    const missing = await handler.call(ctx, { text: "" });
    assert.ok(missing.includes("BRITISH ENGLISH SKILL - INPUT NEEDED"));
    const placeholder = await handler.call(ctx, { text: "<paste text here>" });
    assert.ok(placeholder.includes("INPUT NEEDED"));

    const cleanBritish = [
      "Subject: Follow-up on the programme",
      "",
      "Hi Sarah,",
      "",
      "Thank you for getting in touch. I wanted to check in about the colour scheme and arrange a closer look next week. The initial analysis will use our centre of excellence in London and prioritise the catalogue work.",
      "",
      "We have 3 proposals and $2.4M approved. The deadline is 15 January 2026.",
      "",
      "Kind regards,",
      "Jane",
    ].join("\n");

    const clean = await handler.call(ctx, { text: usText, draft: cleanBritish, documentType: "email" });
    assert.ok(clean.includes("BRITISH ENGLISH REVIEW — APPROVED"), "british review: clean draft approved");
    assert.ok(/\[PASS\] Numbers preserved/.test(clean) && /\[PASS\] Currency unchanged/.test(clean));
    assert.ok(/\[PASS\] Date format/.test(clean) && /\[PASS\] Sign-off/.test(clean));

    const bad = [
      "Dear Sir/Madam,",
      "",
      "Whilst I appreciate the update, thanks for reaching out. Let's touch base about the color scheme and organize a deep dive. We will leverage our center of excellence and prioritize the catalog.",
      "",
      "This is an amazing opportunity. The deadline is January 15, 2026 and we have 5 proposals and £2.4M approved.",
      "",
      "Sincerely,",
      "Jane",
    ].join("\n");

    const badReview = await handler.call(ctx, { text: usText, draft: bad, documentType: "email" });
    assert.ok(badReview.includes("BRITISH ENGLISH REVIEW — CHANGES NEEDED"), "british review: bad draft rejected");
    assert.ok(/\[FAIL\] US spellings/.test(badReview) && badReview.includes("organize → organise"), "british review: spellings caught");
    assert.ok(/\[FAIL\] US vocabulary/.test(badReview), "british review: vocabulary caught");
    assert.ok(/\[FAIL\] Date format/.test(badReview) && badReview.includes("January 15, 2026"), "british review: US date caught");
    assert.ok(/\[FAIL\] Numbers preserved/.test(badReview), "british review: changed number caught");
    assert.ok(badReview.includes("missing: 3") && badReview.includes("added: 5"), "british review: number delta named");
    assert.ok(/\[FAIL\] Currency unchanged/.test(badReview), "british review: currency change caught");
    assert.ok(/\[WARN\] Salutation/.test(badReview) && badReview.includes("Dear Sir/Madam"), "british review: dated salutation warned");
    assert.ok(/\[WARN\] Sign-off/.test(badReview) && badReview.includes("Sincerely"), "british review: US sign-off warned");
    assert.ok(/\[WARN\] Forced Britishisms/.test(badReview), "british review: whilst warned");
    assert.ok(/\[WARN\] Tone \(hyperbole\)/.test(badReview), "british review: hyperbole warned");
    assert.ok(/\[WARN\] American business idioms/.test(badReview), "british review: idioms warned");
    assert.ok(badReview.includes("FIX LIST"));

    const noSource = await handler.call(ctx, { text: "", draft: cleanBritish });
    assert.ok(noSource.includes("BRITISH ENGLISH SKILL - INPUT NEEDED"), "british review: source text required");

    console.log("PASS edit-british-english: EN-GB conversion + review (spelling, dates, numbers, currency, tone)");
  }

  // ------------------------------------------------------------ assess-job-fit
  {
    const { plugin, handler } = loadSkill("assess-job-fit", 3, []);
    assert.deepStrictEqual(Object.keys(plugin.entrypoint.params).sort(), ["draft", "jobDescription", "resume"]);

    const ctx = makeCtx(plugin);
    const brief = await handler.call(ctx, { resume, jobDescription });
    assert.strictEqual(typeof brief, "string");
    assert.ok(brief.startsWith("JOB FIT ASSESSMENT — Senior Platform Architect at Globex"), "fit: role and company header");
    assert.ok(/Verdict: (STRONG MATCH|VIABLE) \(\d{1,3}\/100\)/.test(brief), "fit: verdict and score");
    assert.ok(brief.includes("# Score Breakdown") && brief.includes("Must-have coverage"), "fit: score breakdown");
    assert.ok(brief.includes("# Requirement Map") && brief.includes("[MET] 10+ years of infrastructure experience"), "fit: requirement map");
    assert.ok(brief.includes("[PARTIAL] Terraform and FinOps"), "fit: partial requirement");
    assert.ok(brief.includes('Evidence: "21 years in platform engineering."'), "fit: exact evidence quote");
    assert.ok(brief.includes("# Strengths to Lead With") && brief.includes("# Gaps and Risks"), "fit: strengths and gaps");
    assert.ok(brief.includes("- Terraform (must-have): no resume evidence") && brief.includes("Do not claim Terraform"), "fit: gap named and claim banned");
    assert.ok(brief.includes("# Red Flags in the Job Description") && brief.includes("None detected"), "fit: no false red flags");
    assert.ok(brief.includes("# Application Strategy") && brief.includes("# Missing Information"), "fit: strategy and missing info");
    assert.ok(!brief.includes("edit-british-english"), "fit: no automatic British English pass");
    assert.ok(!/INPUT NEEDED/.test(brief));

    const clean = await handler.call(ctx, { draft: brief, resume, jobDescription });
    assert.ok(clean.includes("JOB FIT ASSESSMENT REVIEW — APPROVED"), "fit review: generated assessment approved");
    assert.ok(/\[PASS\] Evidence fidelity/.test(clean) && /\[PASS\] Gap honesty/.test(clean), "fit review: evidence and gaps verified");
    assert.ok(/\[PASS\] Red flag coverage/.test(clean), "fit review: red flags checked");

    const weakResume = [
      "Sam Lee — Barista",
      "Seattle, WA",
      "2 years in hospitality. Made coffee and managed the till.",
      "EDUCATION",
      "High school diploma, 2022.",
    ].join("\n");
    const weak = await handler.call(ctx, { resume: weakResume, jobDescription });
    assert.ok(weak.includes("Verdict: NOT YET") && weak.includes("# Gaps and Risks"), "fit: weak resume gets NOT YET");
    assert.ok(weak.includes("Kubernetes (must-have): no resume evidence"), "fit: weak resume gaps listed");
    assert.ok(/Verdict: NOT YET \(\d{1,2}\/100\)/.test(weak), "fit: weak resume scores low");

    const redFlagJd = [
      "Staff Backend Engineer — Initech",
      "We are looking for a rockstar ninja who thrives in a fast-paced, work hard play hard environment. Competitive salary. Unlimited PTO. Must be available 24/7 on-call.",
      "Requirements: 5+ years Python, Kubernetes, AWS, and Terraform.",
      "You will build payments services.",
    ].join("\n");
    const redFlagged = await handler.call(ctx, { resume, jobDescription: redFlagJd });
    assert.ok(redFlagged.includes("Unrealistic role language") && redFlagged.includes("No salary band"), "fit: role and salary flags detected");
    assert.ok(redFlagged.includes("Availability pressure") && redFlagged.includes("Unlimited leave ambiguity"), "fit: availability and leave flags detected");
    assert.ok(redFlagged.includes("Ask:"), "fit: red flags include questions");

    const missing = await handler.call(ctx, { resume: "", jobDescription: "" });
    assert.ok(missing.includes("JOB FIT ASSESSMENT SKILL - INPUT NEEDED"), "fit: no input asks for resume and JD");
    const placeholder = await handler.call(ctx, { resume: "<paste resume here>", jobDescription });
    assert.ok(placeholder.includes("INPUT NEEDED"), "fit: placeholder resume rejected");

    const badAssessment = [
      "JOB FIT ASSESSMENT — Senior Platform Architect at Globex",
      "Verdict: STRONG MATCH (50/100)",
      "",
      "SCORE BREAKDOWN",
      "- Must-have coverage: 100%",
      "",
      "REQUIREMENT MAP",
      "1. [MET] Terraform and FinOps",
      '   Evidence: "Led the Terraform FinOps programme for 12 years."',
      "",
      "GAPS AND RISKS",
      "No gaps. All requirements met.",
      "",
      "RED FLAGS IN THE JOB DESCRIPTION",
      "None detected.",
      "",
      "APPLICATION STRATEGY",
      "Apply immediately.",
    ].join("\n");
    const badReview = await handler.call(ctx, { draft: badAssessment, resume, jobDescription });
    assert.ok(badReview.includes("JOB FIT ASSESSMENT REVIEW — CHANGES NEEDED"), "fit review: bad assessment rejected");
    assert.ok(/\[FAIL\] Verdict \/ score consistency/.test(badReview), "fit review: mismatched verdict caught");
    assert.ok(/\[FAIL\] Score evidence/.test(badReview), "fit review: inflated score caught");
    assert.ok(/\[FAIL\] Required sections/.test(badReview) && badReview.includes("Missing information"), "fit review: missing section caught");
    assert.ok(/\[FAIL\] Requirement map coverage/.test(badReview), "fit review: thin requirement map caught");
    assert.ok(/\[FAIL\] Evidence fidelity/.test(badReview) && badReview.includes("Terraform FinOps programme"), "fit review: fabricated quote caught");
    assert.ok(/\[FAIL\] Gap honesty/.test(badReview), "fit review: no-gap claim caught");
    assert.ok(badReview.includes("FIX LIST"), "fit review: fix list present");

    console.log("PASS assess-job-fit: evidence score + gaps + red flags + review (verdict, quotes, gap honesty)");
  }

  // ---------------------------------------------------- extract-job-description
  {
    const { plugin, handler } = loadSkill("extract-job-description", 3, []);
    assert.deepStrictEqual(Object.keys(plugin.entrypoint.params).sort(), ["draft", "pageText", "url"].sort());

    const ctx = makeCtx(plugin);
    const htmlOut = await handler.call(ctx, { pageText: jobPageHtml, url: "https://globex.example/jobs/123" });
    assert.strictEqual(typeof htmlOut, "string");
    assert.ok(htmlOut.startsWith("JOB DESCRIPTION EXTRACT — Senior Platform Architect at Globex"), "jd: header");
    assert.ok(htmlOut.includes("--- JD START ---") && htmlOut.includes("--- JD END ---"), "jd: delimiters");
    assert.ok(htmlOut.includes("ROLE: Senior Platform Architect") && htmlOut.includes("COMPANY: Globex"), "jd: JSON-LD role and company");
    assert.ok(htmlOut.includes("LOCATION: London, GB") && htmlOut.includes("EMPLOYMENT TYPE: Full-time"), "jd: JSON-LD location and employment type");
    assert.ok(htmlOut.includes("SALARY: £90,000–£110,000 per year (GBP)"), "jd: JSON-LD salary");
    assert.ok(htmlOut.includes("POSTED: 2026-01-05") && htmlOut.includes("CLOSES: 2026-02-05"), "jd: JSON-LD dates");
    assert.ok(htmlOut.includes("KEY RESPONSIBILITIES") && htmlOut.includes("- Lead platform strategy across Azure and AKS."), "jd: responsibilities grouped");
    assert.ok(htmlOut.includes("MUST-HAVE REQUIREMENTS") && htmlOut.includes("- GitOps delivery with Terraform and FinOps."), "jd: requirements grouped");
    assert.ok(htmlOut.includes("NICE-TO-HAVE REQUIREMENTS") && htmlOut.includes("- Experience with Kafka event platforms."), "jd: nice-to-haves grouped");
    assert.ok(htmlOut.includes("TOOLS MENTIONED") && htmlOut.includes("- Kubernetes") && htmlOut.includes("- Terraform"), "jd: tools index");
    assert.ok(!htmlOut.includes("Skip to content") && !htmlOut.includes("© Globex") && !htmlOut.includes("Apply now"), "jd: page chrome stripped");
    assert.ok(htmlOut.includes("EXTRACTION NOTES (not part of the JD)") && htmlOut.includes("JobPosting JSON-LD"), "jd: extraction notes outside block");

    const jdBlock = htmlOut.split("--- JD START ---")[1].split("--- JD END ---")[0].trim();
    const review = await handler.call(ctx, { draft: jdBlock, pageText: jobPageHtml, url: "https://globex.example/jobs/123" });
    assert.ok(review.includes("JOB DESCRIPTION REVIEW — APPROVED"), "jd review: extracted block approved");
    assert.ok(review.includes("DRAFT UNDER REVIEW") && review.includes("--- DRAFT START ---"), "jd review: draft echoed");
    assert.ok(!/\[FAIL\]/.test(review), "jd review: no failures on a clean extraction");
    const tamperedTools = jdBlock.replace("- FinOps", "- FinOps\n- COBOL");
    const toolsReview = await handler.call(ctx, { draft: tamperedTools, pageText: jobPageHtml, url: "https://globex.example/jobs/123" });
    assert.ok(toolsReview.includes("CHANGES NEEDED"), "jd review: added tool rejected");
    assert.ok(/\[FAIL\] Tools accuracy/.test(toolsReview) && toolsReview.includes("COBOL"), "jd review: invented tool named");

    const plainOut = await handler.call(ctx, { pageText: pastedJobText, url: "https://globex.example/jobs/123" });
    assert.ok(plainOut.includes("ROLE: Senior Platform Architect") && plainOut.includes("COMPANY: Globex"), "jd: plain-text role and company");
    assert.ok(plainOut.includes("LOCATION: Remote, UK") && plainOut.includes("WORK MODE: Remote"), "jd: plain-text location and work mode");
    assert.ok(
      plainOut.includes("- 10+ years of infrastructure experience, Kubernetes cluster design and upgrades at scale, GitOps delivery, Terraform and FinOps."),
      "jd: exact requirement wording retained"
    );
    assert.ok(plainOut.includes("KEY RESPONSIBILITIES") && plainOut.includes("- You will lead platform strategy"), "jd: 'you will' line moved to responsibilities");
    assert.ok(plainOut.includes("MISSING INFORMATION") && plainOut.includes("Employment type not stated"), "jd: missing fields flagged");

    const fallback = await handler.call(ctx, { pageText: fallbackJobText });
    assert.ok(fallback.includes("ROLE: Data Platform Engineer") && fallback.includes("COMPANY: Acme Data Ltd"), "jd fallback: labelled fields");
    assert.ok(fallback.includes("SALARY: £65,000 - £80,000 per year") && fallback.includes("CLOSES: 31 January 2026"), "jd fallback: salary and closing date");
    assert.ok(fallback.includes("FULL JOB DESCRIPTION (verbatim; no standard headings detected)"), "jd fallback: verbatim section");
    assert.ok(fallback.includes("- You have 5+ years of data engineering experience."), "jd fallback: every line kept");
    assert.ok(fallback.includes("- SQL") && fallback.includes("- Kafka") && fallback.includes("- Airflow"), "jd fallback: tools index");
    const fallbackBlock = fallback.split("--- JD START ---")[1].split("--- JD END ---")[0].trim();
    const fallbackReview = await handler.call(ctx, { draft: fallbackBlock, pageText: fallbackJobText });
    assert.ok(fallbackReview.includes("JOB DESCRIPTION REVIEW — APPROVED"), "jd review: verbatim fallback block approved");
    assert.ok(/\[PASS\] Core sections: full JD present/.test(fallbackReview), "jd review: verbatim JD accepted as core sections");

    const badDraft = [
      "ROLE: Staff Platform Architect",
      "COMPANY: Initech",
      "LOCATION: Berlin, Germany",
      "WORK MODE: Hybrid",
      "EMPLOYMENT TYPE: Contract",
      "SENIORITY: Staff",
      "SALARY: £150,000 per year",
      "POSTED: 2026-03-01",
      "CLOSES: Not stated",
      "SOURCE: https://initech.example/jobs/999",
      "",
      "KEY RESPONSIBILITIES",
      "- Lead platform strategy across Azure and AKS.",
      "- Manage a team of 40 engineers.",
      "",
      "MUST-HAVE REQUIREMENTS",
      "- 15+ years of infrastructure experience.",
      "- Mastery of quantum computing.",
    ].join("\n");
    const badReview = await handler.call(ctx, { draft: badDraft, pageText: pastedJobText, url: "https://globex.example/jobs/123" });
    assert.ok(badReview.includes("JOB DESCRIPTION REVIEW — CHANGES NEEDED"), "jd review: fabricated draft rejected");
    assert.ok(/\[FAIL\] Role/.test(badReview) && /\[FAIL\] Company/.test(badReview) && /\[FAIL\] Location/.test(badReview), "jd review: invented identity caught");
    assert.ok(/\[FAIL\] Content fidelity/.test(badReview) && badReview.includes("Mastery of quantum computing"), "jd review: invented line named");
    assert.ok(/\[FAIL\] Numbers and dates/.test(badReview) && badReview.includes("40"), "jd review: invented number named");
    assert.ok(/\[FAIL\] Currency/.test(badReview), "jd review: invented currency caught");
    assert.ok(/\[FAIL\] Dates/.test(badReview), "jd review: invented date caught");
    assert.ok(badReview.includes("FIX LIST") && badReview.includes("DRAFT UNDER REVIEW"), "jd review: fix list and draft echoed");

    // Mock fetch: success, then network failure, then a JavaScript-only shell.
    const realFetch = global.fetch;
    try {
      global.fetch = async () => ({
        ok: true,
        status: 200,
        statusText: "OK",
        url: "https://globex.example/jobs/123",
        headers: { get: () => "text/html; charset=utf-8" },
        text: async () => jobPageHtml,
      });
      const fetched = await handler.call(ctx, { url: "https://globex.example/jobs/123" });
      assert.ok(fetched.includes("Retrieval: fetched HTML (HTTP 200)"), "jd: fetch path used");
      assert.ok(fetched.includes("ROLE: Senior Platform Architect") && fetched.includes("SALARY: £90,000–£110,000"), "jd: fetched HTML extracted");

      global.fetch = async () => {
        throw new Error("getaddrinfo ENOTFOUND");
      };
      const blocked = await handler.call(ctx, { url: "https://globex.example/jobs/123" });
      assert.ok(blocked.includes("JOB DESCRIPTION SKILL - FETCH NEEDED"), "jd: fetch failure asks for text");
      assert.ok(blocked.includes("https://globex.example/jobs/123") && blocked.includes("pageText"), "jd: fetch failure gives next step");
      assert.ok(!blocked.includes("ROLE:"), "jd: fetch failure invents nothing");

      global.fetch = async () => ({
        ok: true,
        status: 200,
        statusText: "OK",
        url: "https://globex.example/jobs/123",
        headers: { get: () => "text/html" },
        text: async () => '<html><body><noscript>You need to enable JavaScript to run this app.</noscript><div id="root"></div></body></html>',
      });
      const shell = await handler.call(ctx, { url: "https://globex.example/jobs/123" });
      assert.ok(shell.includes("JOB DESCRIPTION SKILL - FETCH NEEDED"), "jd: JavaScript shell asks for text");
    } finally {
      global.fetch = realFetch;
    }

    const missing = await handler.call(ctx, {});
    assert.ok(missing.includes("JOB DESCRIPTION SKILL - INPUT NEEDED"), "jd: no input asks for url/pageText");
    const placeholder = await handler.call(ctx, { pageText: "<paste page text here>" });
    assert.ok(placeholder.includes("INPUT NEEDED"), "jd: placeholder page text rejected");
    const draftNoSource = jdBlock
      .split("\n")
      .filter((line) => !/^SOURCE:/i.test(line))
      .join("\n");
    const noSource = await handler.call(ctx, { draft: draftNoSource });
    assert.ok(noSource.includes("SOURCE NEEDED"), "jd review: draft without a source is not reviewed");
    const draftPlaceholder = await handler.call(ctx, { draft: "<paste structured JD here>", pageText: pastedJobText });
    assert.ok(draftPlaceholder.includes("INPUT NEEDED"), "jd review: placeholder draft rejected");

    console.log("PASS extract-job-description: JSON-LD, plain text, verbatim fallback, fetch guards, review (fabrication, numbers, currency, tools)");
  }

  // ------------------------------------------------------- regression guards
  {
    // edit-british-english: number units, years, proper nouns, dictionary gaps,
    // markdown links and the 24/7 false positive.
    const { handler } = loadSkill("edit-british-english", 3, []);
    const ctx = makeCtx({ name: "Edit British English", hubId: "edit-british-english", version: "1.0.0" });

    const unit = await handler.call(ctx, { text: "Revenue was 2m in the first half.", draft: "Revenue was 2bn in the first half." });
    assert.ok(/\[FAIL\] Numbers preserved/.test(unit), "british regression: m -> bn caught");

    const year = await handler.call(ctx, { text: "The deadline is 15 January 2026.", draft: "The deadline is 15 January 2027." });
    assert.ok(/\[FAIL\] Numbers preserved/.test(year), "british regression: changed year caught");

    const proper = await handler.call(ctx, { text: "We met at Rockefeller Center.", draft: "We met at Rockefeller Center." });
    assert.ok(/\[WARN\] US spellings/.test(proper) && proper.includes("APPROVED"), "british regression: proper noun not a hard failure");

    const dictionary = await handler.call(ctx, { text: "She analyzes the data and owns the optimization and organizer work.", draft: "She analyzes the data and owns the optimization and organizer work." });
    assert.ok(/\[FAIL\] US spellings/.test(dictionary) && dictionary.includes("analyzes → analyses") && dictionary.includes("optimization → optimisation"), "british regression: -ize variants generated");

    const link = await handler.call(ctx, { text: "Please update [your account](https://app.example.com/settings) so the color matches.", draft: "Please update [your account](https://app.example.com/settings) so the colour matches." });
    assert.ok(!/INPUT NEEDED/.test(link), "british regression: markdown link is not a placeholder");

    const alwaysOn = await handler.call(ctx, { text: "Support runs 24/7 for the whole client base.", draft: "Support runs 24/7 for the whole client base." });
    assert.ok(!/\[FAIL\] US vocabulary/.test(alwaysOn) && alwaysOn.includes("APPROVED"), "british regression: 24/7 is UK-neutral");

    const salutation = await handler.call(ctx, { text: "Dear Mr Smith\n\nWe met in Leeds.\n\nSincerely yours,\nJane", draft: "Dear Mr Smith\n\nWe met in Leeds.\n\nSincerely yours,\nJane" });
    assert.ok(/\[PASS\] Salutation/.test(salutation) && /\[PASS\] Sign-off/.test(salutation), "british regression: comma-less salutation and Sincerely yours accepted");

    const discovery = await handler.call(ctx, { text: "Notes from the discovery call with the client team.", documentType: "discovery call notes" });
    assert.ok(discovery.includes("# Document Type: General business text"), "british regression: documentType does not substring-match cover");
  }

  {
    // write-cover-letter: ended date ranges, fabricated numbers, units,
    // profile URLs and no-resume approval.
    const { handler } = loadSkill("write-cover-letter", 9, SETUP_KEYS);
    const ctx = makeCtx({ name: "Write Cover Letter", hubId: "write-cover-letter", version: "1.0.0" }, {});

    const shortCareer = await handler.call(ctx, { resume: "EXPERIENCE\nAnalyst, 2010 - 2012\nBuilt reports.", jobDescription: "Senior Platform Engineer at Acme Corp. Build reliable services." });
    assert.ok(shortCareer.includes("fewer than 15 years"), "letter regression: ended range not counted to today");

    const fabricated = await handler.call(ctx, { ...CONTACT, draft: cleanLetter.replace("4M requests a month", "2,400,000 requests a month"), resume });
    assert.ok(/\[FAIL\] Zero-fabrication \(numbers\)/.test(fabricated), "letter regression: large bare number caught");

    const unit = await handler.call(ctx, { ...CONTACT, draft: cleanLetter.replace("38% ($2.4M a year)", "38 billion pounds"), resume });
    assert.ok(/\[FAIL\] Zero-fabrication \(numbers\)/.test(unit), "letter regression: unit change caught");

    const profile = await handler.call(ctx, {
      ...CONTACT,
      linkedinUrl: "linkedin.com/in/josé-garcía",
      githubUrl: "github.com/orgs/acme/people",
      resume,
      jobDescription,
    });
    assert.ok(profile.includes("linkedin.com/in/jos%C3%A9-garc%C3%ADa"), "letter regression: non-ASCII profile encoded");
    assert.ok(profile.includes("GitHub URL") && profile.includes("could not be parsed"), "letter regression: org page rejected");

    const handles = await handler.call(ctx, { ...CONTACT, linkedinUrl: "janesmith", githubUrl: "janedoe", resume, jobDescription });
    assert.ok(handles.includes("linkedin.com/in/janesmith") && handles.includes("github.com/janedoe"), "letter regression: bare handles accepted");

    const bulletAssessment = await handler.call(ctx, {
      ...CONTACT,
      draft: cleanLetter,
      resume,
      assessment: "1. [GAP] Go and Rust across multiple production environments",
    });
    assert.ok(bulletAssessment.includes("0/1 gap(s)"), "letter regression: single shared word does not satisfy a gap");

    const noResume = await handler.call(ctx, { ...CONTACT, draft: cleanLetter });
    assert.ok(/\[FAIL\] Zero-fabrication \(numbers\)/.test(noResume) && noResume.includes("CHANGES NEEDED"), "letter regression: cannot approve without a resume");

    const ps = await handler.call(ctx, { ...CONTACT, draft: `${cleanLetter}\n\nP.S. Portfolio on request.`, resume });
    assert.ok(/\[PASS\] Sign-off/.test(ps), "letter regression: P.S. does not become the signature");

    const between = await handler.call(ctx, {
      ...CONTACT,
      draft: cleanLetter.replace(
        "Two areas need a more careful account:",
        "There is no gap between the platform strategy I led and the cost discipline this role needs."
      ),
      resume,
    });
    assert.ok(!between.includes("claims no gaps"), "letter regression: 'no gap between' is not a no-gap claim");
  }

  {
    // assess-job-fit: experience dates, year upgrades, eligibility, degrees,
    // seniority, hard gates, quote escaping and review inversion.
    const { handler } = loadSkill("assess-job-fit", 3, []);
    const ctx = makeCtx({ name: "Assess Job Fit", hubId: "assess-job-fit", version: "1.0.0" });

    const education = await handler.call(ctx, {
      resume: "EDUCATION\nBSc Computer Science, 2008 - 2012\nEXPERIENCE\nKubernetes platform work, 2020 - 2022",
      jobDescription: "Senior Platform Engineer\n\nMUST-HAVE REQUIREMENTS\n- Kubernetes and 10+ years of experience",
    });
    assert.ok(!/STRONG MATCH \(100\/100\)/.test(education), "fit regression: education years do not inflate experience");

    const present = await handler.call(ctx, {
      resume: "EXPERIENCE\nKubernetes platform work, 2015 - Present",
      jobDescription: "Senior Platform Engineer\n\nMUST-HAVE REQUIREMENTS\n- 5+ years of Kubernetes experience",
    });
    assert.ok(/\[MET\] 5\+ years of Kubernetes/.test(present), "fit regression: a single open range counts to now");

    const yearsOnly = await handler.call(ctx, {
      resume: "Jane Smith\nEXPERIENCE\nAnalyst, 2010 - 2024\nBuilt reports for the business.",
      jobDescription: "Senior Platform Engineer\n\nMUST-HAVE REQUIREMENTS\n- 10+ years of experience",
    });
    assert.ok(/\[MET\] 10\+ years of experience/.test(yearsOnly), "fit regression: sufficient years upgrade a pure years requirement");

    const compound = await handler.call(ctx, {
      resume: "EXPERIENCE\n2 years building Kubernetes services, 2024 - 2026",
      jobDescription: "Senior Platform Engineer\n\nMUST-HAVE REQUIREMENTS\n- 10+ years of experience including at least 2 years with Kubernetes",
    });
    assert.ok(/\[GAP\] 10\+ years/.test(compound), "fit regression: compound requirement uses the main threshold");

    const masters = await handler.call(ctx, {
      resume: "EXPERIENCE\nKubernetes platform work, 2020 - 2026\nEDUCATION\nMSc Computer Science, 2018",
      jobDescription: "Senior Platform Engineer\n\nMUST-HAVE REQUIREMENTS\n- Bachelor's degree required\n- Kubernetes",
    });
    assert.ok(/\[MET\] Bachelor's degree required/.test(masters), "fit regression: master's satisfies a bachelor's requirement");

    const unknownLevel = await handler.call(ctx, {
      resume: "EXPERIENCE\nKubernetes platform work, 2014 - 2026",
      jobDescription: "Backend Engineer — Globex\n\nMUST-HAVE REQUIREMENTS\n- Kubernetes",
    });
    assert.ok(unknownLevel.includes("vs Not stated (posting)") && !unknownLevel.includes("vs Intern (posting)"), "fit regression: no level signal is not Intern");

    const hardGate = await handler.call(ctx, {
      resume: "EXPERIENCE\nKubernetes, Terraform and AWS, 2014 - 2026",
      jobDescription: "Senior Platform Engineer\n\nMUST-HAVE REQUIREMENTS\n- Kubernetes\n- Terraform\n- AWS\n- Bachelor's degree required",
    });
    assert.ok(hardGate.includes("STRETCH") && !/STRONG MATCH \(7[5-9]\/100\)/.test(hardGate), "fit regression: degree gap caps the score");

    const quoted = await handler.call(ctx, {
      resume: 'EXPERIENCE\nLed the "Atlas" Kubernetes migration, 2014 - 2026',
      jobDescription: "Senior Platform Engineer\n\nMUST-HAVE REQUIREMENTS\n- Kubernetes",
    });
    assert.ok(quoted.includes("Led the 'Atlas' Kubernetes migration"), "fit regression: inner quotes escaped in evidence");
    const quotedReview = await handler.call(ctx, {
      draft: quoted,
      resume: 'EXPERIENCE\nLed the "Atlas" Kubernetes migration, 2014 - 2026',
      jobDescription: "Senior Platform Engineer\n\nMUST-HAVE REQUIREMENTS\n- Kubernetes",
    });
    assert.ok(/\[PASS\] Evidence fidelity/.test(quotedReview), "fit regression: escaped quote still verifies");

    const duplicateVerdict = await handler.call(ctx, {
      draft: `${quoted}\nVerdict: NOT YET (10/100)`,
      resume: 'EXPERIENCE\nLed the "Atlas" Kubernetes migration, 2014 - 2026',
      jobDescription: "Senior Platform Engineer\n\nMUST-HAVE REQUIREMENTS\n- Kubernetes",
    });
    assert.ok(/\[FAIL\] Verdict/.test(duplicateVerdict), "fit regression: duplicate verdict rejected");

    const invertedBase = await handler.call(ctx, {
      resume: "EXPERIENCE\nKubernetes platform work, 2014 - 2026",
      jobDescription: "Senior Platform Engineer\n\nMUST-HAVE REQUIREMENTS\n- Kubernetes\n- Terraform",
    });
    assert.ok(invertedBase.includes("[GAP] Terraform"), "fit regression: Terraform is a computed gap");
    const inverted = await handler.call(ctx, {
      draft: invertedBase.replace("[GAP] Terraform", "[MET] Terraform"),
      resume: "EXPERIENCE\nKubernetes platform work, 2014 - 2026",
      jobDescription: "Senior Platform Engineer\n\nMUST-HAVE REQUIREMENTS\n- Kubernetes\n- Terraform",
    });
    assert.ok(/\[FAIL\] Requirement map coverage/.test(inverted), "fit regression: inverted MET claim rejected");

    const dotnet = await handler.call(ctx, {
      resume: "EXPERIENCE\nBuilt .NET 8 microservices on SQL Server, 2020 - 2026",
      jobDescription: "Senior Platform Engineer\n\nMUST-HAVE REQUIREMENTS\n- .NET 8 and SQL Server",
    });
    assert.ok(/\[MET\] .NET 8/.test(dotnet), "fit regression: leading-space .NET matches");

    const funding = await handler.call(ctx, {
      resume: "EXPERIENCE\nKubernetes platform work, 2020 - 2026",
      jobDescription: "Senior Platform Engineer\n\nWe raised $50M in Series B funding.\n\nMUST-HAVE REQUIREMENTS\n- Kubernetes",
    });
    assert.ok(funding.includes("- Salary: Not stated"), "fit regression: funding is not a salary");

    const htmlHeading = await handler.call(ctx, {
      resume: "EXPERIENCE\nKubernetes platform work, 2020 - 2026",
      jobDescription: "Senior Platform Engineer\n\n<h2>Requirements</h2>\n- Kubernetes",
    });
    assert.ok(!htmlHeading.includes("[GAP] <h2>Requirements</h2>") && htmlHeading.includes("[MET] Kubernetes"), "fit regression: HTML headings stripped");

    const nice = Array.from({ length: 30 }, (_, i) => `- Preferred skill ${i + 1}`).join("\n");
    const capped = await handler.call(ctx, {
      resume: "EXPERIENCE\nKubernetes platform work, 2020 - 2026",
      jobDescription: `NICE-TO-HAVE REQUIREMENTS\n${nice}\n\nMUST-HAVE REQUIREMENTS\n- Kubernetes`,
    });
    assert.ok(capped.includes("1 must-have") && /\[MET\] Kubernetes/.test(capped), "fit regression: must-haves survive the cap");
  }

  {
    // extract-job-description: SSRF guard, HTML placeholders, forms, JSON-LD
    // selection, metadata, negation, review blocking and tool false positives.
    const { handler } = loadSkill("extract-job-description", 3, []);
    const ctx = makeCtx({ name: "Extract Job Description", hubId: "extract-job-description", version: "1.0.0" });

    const ssrf = await handler.call(ctx, { url: "http://127.0.0.1:1234/jobs/1" });
    assert.ok(ssrf.includes("INPUT NEEDED") && ssrf.includes("private/internal"), "jd regression: loopback URL refused");

    const classHtml = `<div class="job-description"><h1>Senior Platform Engineer</h1><p>Acme Corp is hiring in London.</p><h2>Responsibilities</h2><ul><li>Build reliable infrastructure for payments.</li></ul><h2>Requirements</h2><ul><li>Kubernetes and Terraform.</li></ul></div>`;
    const classOut = await handler.call(ctx, { pageText: classHtml });
    assert.ok(!/INPUT NEEDED/.test(classOut) && classOut.includes("ROLE: Senior Platform Engineer"), "jd regression: real HTML class is not a placeholder");

    const formHtml = `<html><body><form id="aspnetForm"><h1>Senior Platform Engineer</h1><p>Acme is hiring in London.</p><h2>Responsibilities</h2><ul><li>Build reliable infrastructure for payments.</li></ul><h2>Requirements</h2><ul><li>Kubernetes and Terraform.</li></ul></form></body></html>`;
    const formOut = await handler.call(ctx, { pageText: formHtml });
    assert.ok(formOut.includes("KEY RESPONSIBILITIES") && formOut.includes("- Kubernetes and Terraform."), "jd regression: form-wrapped page kept");

    const multipleHtml = `<html><head><title>Senior Platform Architect - Globex</title></head><body><h1>Senior Platform Architect</h1><p>Globex is hiring in London.</p><h2>Responsibilities</h2><ul><li>Lead platform strategy.</li></ul><h2>Requirements</h2><ul><li>Kubernetes.</li></ul><script type="application/ld+json">[{"@context":"https://schema.org","@type":"JobPosting","title":"Data Analyst","hiringOrganization":{"name":"Acme"},"description":"<p>Analyse data.</p>"},{"@context":"https://schema.org","@type":"JobPosting","title":"Senior Platform Architect","hiringOrganization":{"name":"Globex"},"description":"<p>Lead platform strategy.</p>"}]</script></body></html>`;
    const multipleOut = await handler.call(ctx, { pageText: multipleHtml });
    assert.ok(multipleOut.includes("ROLE: Senior Platform Architect") && multipleOut.includes("COMPANY: Globex"), "jd regression: matching JobPosting selected");

    const apostrophe = await handler.call(ctx, {
      pageText: `<html><head><meta property="og:site_name" content="O'Reilly Media"><title>Senior Platform Engineer</title></head><body><h1>Senior Platform Engineer</h1><p>Build reliable infrastructure.</p><h2>Responsibilities</h2><ul><li>Build reliable infrastructure.</li></ul><h2>Requirements</h2><ul><li>Kubernetes.</li></ul></body></html>`,
    });
    assert.ok(apostrophe.includes("COMPANY: O'Reilly Media"), "jd regression: apostrophe in meta content kept");

    const city = await handler.call(ctx, {
      pageText: `<html><head><title>Senior Platform Architect - London</title></head><body><h1>Senior Platform Architect</h1><p>Build reliable infrastructure.</p><h2>Responsibilities</h2><ul><li>Build reliable infrastructure.</li></ul><h2>Requirements</h2><ul><li>Kubernetes.</li></ul></body></html>`,
    });
    assert.ok(city.includes("COMPANY: Not stated") && city.includes("LOCATION: London"), "jd regression: city is not the employer");

    const negation = await handler.call(ctx, {
      pageText: "Senior Platform Engineer\nAcme\nLocation: London (not remote)\n\nResponsibilities\n- Build reliable infrastructure for payments.\n\nRequirements\n- Kubernetes.",
    });
    assert.ok(negation.includes("WORK MODE: Not stated"), "jd regression: negated remote is not Remote");

    const pkg = await handler.call(ctx, {
      pageText: "Senior Platform Engineer\nAcme\nLocation: London\nPackage: 25 days holiday, pension, private healthcare\n\nResponsibilities\n- Build reliable infrastructure for payments.\n\nRequirements\n- Kubernetes.",
    });
    assert.ok(pkg.includes("SALARY: Not stated"), "jd regression: benefits package is not a salary");

    const source = "Senior Platform Architect\nGlobex\nLondon\n\nResponsibilities\n- Lead platform strategy.\n\nRequirements\n- Kubernetes.";
    const truncatedDraft = `ROLE: Platform Architect\nCOMPANY: Globex\nLOCATION: London\nWORK MODE: Not stated\nEMPLOYMENT TYPE: Not stated\nSENIORITY: Not stated\nSALARY: Not stated\nPOSTED: Not stated\nCLOSES: Not stated\nSOURCE: Pasted page text\n\nKEY RESPONSIBILITIES\n- Lead platform strategy.\n\nMUST-HAVE REQUIREMENTS\n- Kubernetes.\n\nMISSING INFORMATION\n- Work mode not stated in the page.\n- Employment type not stated in the page.\n- Seniority not stated in the page.\n- Salary not stated in the page.\n- Posted date not stated in the page.\n- Closing date not stated in the page.`;
    const truncated = await handler.call(ctx, { pageText: source, draft: truncatedDraft });
    assert.ok(/\[FAIL\] Role/.test(truncated), "jd regression: shortened role rejected");

    const allCaps = await handler.call(ctx, {
      pageText: source,
      draft: truncatedDraft.replace("ROLE: Platform Architect", "ROLE: Senior Platform Architect").replace("- Kubernetes.", "TECHNICAL SKILLS\n- Kubernetes."),
    });
    assert.ok(/\[PASS\] Core sections/.test(allCaps), "jd regression: unknown all-caps subheading does not reset the section");

    const german = await handler.call(ctx, {
      pageText: "Senior Plattform Ingenieur\nAcme GmbH\nBerlin\n\nAufgaben\n- Zuverlässige Infrastruktur für Zahlungen bauen.\n\nAnforderungen\n- Kubernetes und Terraform.",
    });
    assert.ok(!/FETCH NEEDED/.test(german) && german.includes("--- JD START ---"), "jd regression: non-English paste is not a fetch failure");

    const inconsistent = await handler.call(ctx, {
      pageText: "Senior Platform Architect\nGlobex\nLondon\nHybrid\nFull-time\nSenior\nSalary: GBP 95000 per year\n\nResponsibilities\n- Lead platform strategy.\n\nRequirements\n- Kubernetes.",
      draft: `ROLE: Senior Platform Architect\nCOMPANY: Globex\nLOCATION: London\nWORK MODE: Hybrid\nEMPLOYMENT TYPE: Full-time\nSENIORITY: Senior\nSALARY: Not stated\nPOSTED: Not stated\nCLOSES: Not stated\nSOURCE: Pasted page text\n\nKEY RESPONSIBILITIES\n- Lead platform strategy.\n\nMUST-HAVE REQUIREMENTS\n- Kubernetes.\n\nMISSING INFORMATION\n- Salary not stated in the page.\n- Posted date not stated in the page.\n- Closing date not stated in the page.`,
    });
    assert.ok(inconsistent.includes("CHANGES NEEDED") && /\[FAIL\] Missing fields accuracy/.test(inconsistent), "jd regression: correctness warnings block approval");

    const proseTools = await handler.call(ctx, {
      pageText: source.replace("- Lead platform strategy.", "- Ready to Go. We report RAG status and you must Excel at stakeholder comms."),
    });
    assert.ok(!proseTools.includes("- Go") && !proseTools.includes("- RAG") && !proseTools.includes("- Excel"), "jd regression: prose words are not tools");
  }

  console.log("\nAll skill tests passed.");
})().catch((e) => {
  console.error("FAIL:", e.stack || e.message);
  process.exit(1);
});
