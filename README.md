# AnythingLLM Career Skills

Four self-contained [AnythingLLM](https://docs.anythingllm.com/agent/custom/introduction)
agent skills for the job-application workflow:

**extract the job description → assess fit → write the cover letter → optional British English pass.**

- **Evidence first.** The fit assessment maps requirements to exact resume
  evidence; the cover letter cannot invent numbers or company facts.
- **Deterministic review.** Every skill has a review mode that re-checks the
  output against the source instead of trusting the model's self-report.
- **Self-contained.** Each skill folder has exactly three files
  (`handler.js`, `plugin.json`, `README.md`). Copy one folder and it works.
- **No dependencies.** No build step, no npm packages, no API keys. The only
  network call is the job-page fetch you explicitly ask for.

## Contents

| Skill | Folder | Version | Inputs | Output |
|---|---|---|---|---|
| **Extract Job Description** | [`extract-job-description/`](extract-job-description/README.md) | 1.2.0 | `url` or `pageText`, optional `draft` | Structured JD between `--- JD START ---` / `--- JD END ---`; review verdict with `draft` |
| **Assess Job Fit** | [`assess-job-fit/`](assess-job-fit/README.md) | 1.2.0 | `resume`, `jobDescription`, optional `draft` | Evidence-based score, verdict, requirement map, gaps, red flags; review verdict with `draft` |
| **Write Cover Letter** | [`write-cover-letter/`](write-cover-letter/README.md) | 3.2.0 | `resume`, `jobDescription`, optional `assessment`, contact values, optional `draft` | DOCX production brief; review verdict with `draft` |
| **Edit British English** | [`edit-british-english/`](edit-british-english/README.md) | 1.3.0 | `text`, optional `documentType`, optional `draft` | EN-GB conversion brief; review verdict with `draft` |

None of the career skills calls `edit-british-english` automatically. Their output
follows the source's spelling and date style, using US English when the source
is neutral. Run the British pass explicitly when you want EN-GB.

## Requirements

- **AnythingLLM Desktop** (the skills work on current releases; DOCX generation
  through `create-docx-file` needs v1.12.0 or newer).
- **Node.js 18+** for the local test suite only. The skills themselves run
  inside AnythingLLM.
- **No API keys, no npm install, no build step.** The test suite uses Node's
  built-in `node:assert`, `node:fs` and `node:path`.

## Install

### From a checkout (PowerShell)

```powershell
$dest = "$env:APPDATA\anythingllm-desktop\storage\plugins\agent-skills"
New-Item -ItemType Directory -Force -Path $dest | Out-Null

"assess-job-fit","extract-job-description","write-cover-letter","edit-british-english" | ForEach-Object {
  $target = Join-Path $dest $_
  if (Test-Path $target) { Remove-Item -Recurse -Force $target }  # avoid nested folders
  Copy-Item -Recurse -Force ".\$_" $target
}
```

### From a checkout (bash)

```bash
DEST="${ANYTHINGLLM_SKILLS_DIR:-$HOME/.config/anythingllm-desktop/storage/plugins/agent-skills}"
mkdir -p "$DEST"
for skill in assess-job-fit extract-job-description write-cover-letter edit-british-english; do
  rm -rf "$DEST/$skill"
  cp -R "$skill" "$DEST/$skill"
done
```

Then reload AnythingLLM → **Settings → Agent Skills** → enable the four skills.
For cover-letter DOCX output, also enable **Document Generation**.
`/exit` any open `@agent` chat so the new handlers hot-load.

### Update without losing setup values

AnythingLLM stores the five cover-letter contact values in the installed
`plugin.json`. **Do not overwrite that file** during an update, or the values
are cleared. Copy only the handler and docs:

```powershell
$dest = "$env:APPDATA\anythingllm-desktop\storage\plugins\agent-skills"
"assess-job-fit","extract-job-description","write-cover-letter","edit-british-english" | ForEach-Object {
  Copy-Item ".\$_\handler.js" "$dest\$_" -Force
  Copy-Item ".\$_\README.md" "$dest\$_" -Force
}
```

The `handler.js` and `README.md` are versioned; `plugin.json` is installed once
and then owned by AnythingLLM. If a release adds a new parameter, back up the
five setup values, replace `plugin.json` once, then re-enter them.

### Remove older, unrelated skills

```powershell
$dest = "$env:APPDATA\anythingllm-desktop\storage\plugins\agent-skills"
"tailor-resume-to-jd","interview-prep","linkedin-about-writer","resume-tailor","polish-cv" | ForEach-Object {
  Remove-Item -Recurse -Force "$dest\$_" -ErrorAction SilentlyContinue
}
```

## Quick start

```text
@agent use extract-job-description on https://example.com/jobs/senior-platform-architect
```

Copy only the block between `--- JD START ---` and `--- JD END ---`, then:

```text
@agent use assess-job-fit on this JD and my resume.
Resume: <paste resume>
Job description: <paste JD block>
```

If the verdict is worth pursuing, pass the assessment to the letter skill:

```text
@agent use write-cover-letter with this assessment.
Resume: <paste resume>
Job description: <paste JD block>
Assessment: <paste assess-job-fit output>
```

Optionally finish with an explicit British English pass:

```text
@agent use edit-british-english on the letter, documentType: "cover-letter".
```

## Skill reference

### 1. Extract Job Description

```json
{ "url": "https://example.com/jobs/senior-platform-architect" }
```

or paste the visible page text/HTML:

```json
{ "pageText": "Senior Platform Architect\nGlobex\nLondon\n\nResponsibilities\n- ..." }
```

- Reads schema.org `JobPosting` JSON-LD first, correlates it with the visible
  `<h1>` / `og:title` when a page publishes several postings, then merges the
  visible page sections.
- Returns a fixed-shape block:

  ```text
  ROLE / COMPANY / LOCATION / WORK MODE / EMPLOYMENT TYPE / SENIORITY /
  SALARY / POSTED / CLOSES / SOURCE

  ROLE SUMMARY
  KEY RESPONSIBILITIES
  MUST-HAVE REQUIREMENTS
  NICE-TO-HAVE REQUIREMENTS
  SKILLS AND TECHNOLOGIES (as stated)
  TOOLS MENTIONED
  BENEFITS AND PACKAGE
  HIRING PROCESS
  ABOUT THE COMPANY / ABOUT THE TEAM
  LEGAL / EEO
  MISSING INFORMATION
  ```

- Keeps the page's exact requirement wording. A field the page does not state is
  `Not stated` and listed under `MISSING INFORMATION`; the skill never guesses a
  salary, upgrades a title, infers a company from the domain or converts a
  currency.
- If no standard headings exist, the whole cleaned JD is returned verbatim under
  `FULL JOB DESCRIPTION (verbatim; no standard headings detected)` so nothing is
  lost.
- Fetches are bounded: 15-second timeout, 8 MB response cap, status and content
  type checked before the body is read, and a 2 MB cap on pasted text.
- Private, loopback, link-local, CGNAT and internal addresses are refused on the
  original URL and on every redirect hop.
- Non-English pages are preserved in their own language; they are not reported
  as fetch failures.
- Review mode (`draft` + the same `url`/`pageText`) checks role, company,
  location, source, core sections, content fidelity, numbers, dates, currency,
  missing-field accuracy and missing-field completeness. Paraphrasing,
  invented lines, shifted dates and currency swaps block approval.

### 2. Assess Job Fit

```json
{ "resume": "<full resume>", "jobDescription": "<full JD>" }
```

Returns a deterministic assessment before any rewriting starts:

```text
JOB FIT ASSESSMENT — Role at Company
Verdict: STRONG MATCH | VIABLE | STRETCH | NOT YET (0-100)
# Summary / Score Breakdown / Requirement Map
# Strengths to Lead With / Gaps and Risks
# Red Flags in the Job Description
# Application Strategy / Missing Information
```

- Extracts must-have and nice-to-have requirements; must-haves are prioritised
  when a long JD exceeds the 30-requirement cap.
- Maps each requirement to exact resume evidence. Direct match = `MET`;
  adjacent tool-family evidence = `PARTIAL`; eligibility or soft claims the
  resume does not state = `UNVERIFIED`; everything else = `GAP`.
- Career length is read from the experience section only, using merged date
  intervals. Education and certification years do not inflate it; a single
  `2016 - Present` range counts to today.
- A compound requirement such as `10+ years, including 2 with Kubernetes` is
  governed by the main threshold, not the smallest clause.
- A master's or PhD satisfies a bachelor's requirement. A missing must-have
  degree, work-authorisation or clearance gate caps the score at 55; an
  unverified eligibility gate caps it at 65.
- Unknown seniority is reported as `Not stated` / `UNVERIFIED`, never guessed as
  `Intern`.
- Review mode (`draft` + the same resume and JD) checks score/verdict
  consistency, requirement-map coverage, evidence-quote fidelity, gap honesty
  and red-flag coverage. Claimed `[MET]` lines that contradict the computed map
  fail, as do duplicate verdict lines.

Score weights: must-haves 70% (85% when there are no nice-to-haves),
nice-to-haves 15%, seniority 10%, domain 5%. The score is deterministic and
conservative; it is not a probability of being hired.

| Score | Verdict | Default recommendation |
|---|---|---|
| 75–100 | `STRONG MATCH` | Apply; tailor lightly |
| 60–74 | `VIABLE` | Apply after tailoring the framing, not the facts |
| 45–59 | `STRETCH` | Apply only with evidence outside the resume |
| 0–44 | `NOT YET` | Hold; target a closer role |

### 3. Write Cover Letter

Produces a one-page letter in five moves:

1. **Career frame** — a 20+ year CV is deliberately selective; the letter
   focuses on the experience that maps to the role's scope. This is a strength,
   not an apology.
2. **Role understanding** — what the job is asking, in the candidate's own words.
3. **Direct matches** — three or four bold bullets with proven resume evidence.
4. **Partial matches** — the toolset differs, but the principle transfers. The
   difference is named honestly; the exact tool is never implied.
5. **Gaps and plan** — the requirement where evidence is thinnest, plus a
   concrete current plan (course, certification, project, pairing).

The gap section is mandatory: `No gaps`, `100% match` and `all requirements met`
fail review. An honest development plan is allowed; an apology or "fast learner"
is not. Company-directed promises and invented company problems are banned.

The default deliverable is a real `.docx` through AnythingLLM's built-in
**Document Generation** skill (`create-docx-file`), not a markdown block. A
manual Google Sans spec is appended for hand-built files. See
[DOCX formatting](#docx-formatting).

Review mode checks word count, career framing, role understanding, direct /
partial / gap coverage, the gap plan, clichés, speculation, apologetic language,
assessment alignment, salutation, sign-off, address lines, contact block,
fabricated numbers and readability. A review without a resume fails: the
zero-fabrication check cannot run.

#### Contact block and address

The header is fixed at three lines, then a two-line plain address block and a
salutation:

```text
Jane Smith
jane@example.com | +1 555 010 0000
linkedin.com/in/janesmith | github.com/janedoe

the CTO and hiring team, Clearer.io
Staff AI Engineer, Agentic Systems — Remote (UK or Ireland)

Dear CTO and hiring team,
```

- Name; Email | Mobile; LinkedIn | GitHub.
- Missing values are omitted, never invented. Invalid URLs are dropped and
  reported in the brief.
- Profile URLs are normalised and percent-encoded when needed:
  `https://www.linkedin.com/in/jane/` → `linkedin.com/in/jane`;
  `linkedin.com/in/josé-garcía` → `linkedin.com/in/jos%C3%A9-garc%C3%ADa`.
  Bare handles are accepted.
- The first address line is recipient/company (`Hiring Team, <Company>` when the
  JD does not name a function). The second is the exact role title, plus the
  location only when the JD states it. No `To:` / `Re:` / `Subject:` labels and
  no merged line.
- If the JD names a function, the salutation may be `Dear CTO and hiring team,`;
  otherwise use `Dear Hiring Team,`. The opening sentence also names the role
  and company. Never `To whom it may concern`, `Dear Sir/Madam`, or an invented
  name.

#### Setup arguments

Set these once in AnythingLLM; per-call parameters override them.

| Setup arg | Example |
|---|---|
| `CANDIDATE_NAME` | `Jane Smith` |
| `CANDIDATE_EMAIL` | `jane@example.com` |
| `CANDIDATE_PHONE` | `+1 555 010 0000` |
| `LINKEDIN_URL` | `linkedin.com/in/janesmith` |
| `GITHUB_URL` | `github.com/janedoe` |

### 4. Edit British English

Explicit, opt-in EN-GB pass for email, CV, cover letter, proposal, chat message,
blog post or web copy. It changes spelling (`organise`, `colour`, `centre`),
vocabulary (`CV`, `mobile`, `postcode`), dates (`15 January 2026`), sign-offs and
American business idioms. It does not rewrite arguments, shorten documents or
change facts.

```json
{ "text": "<text to convert>", "documentType": "cover-letter" }
```

`documentType` is `email`, `cv`, `cover-letter` or `general`; it only adjusts
sign-off and date guidance, never the content rules.

Hard preserves: every number (including units and repeated figures), the
original currency and count, proper nouns, code spans/fences, URLs, file paths,
commands and document structure. `-ize` forms are converted to `-ise`; code and
URLs are masked first. A capitalised US spelling is a `WARN` for a proper-noun
check rather than a hard failure. A plan/schedule `program` (for example
`training program`) is a hard `FAIL`; software `program` is kept.

Review checks US spellings/vocabulary, date format, changed numbers or
currency, forced Britishisms, hyperbole, salutation and sign-off. Returns
`BRITISH ENGLISH REVIEW — APPROVED` or `CHANGES NEEDED (n)`.

## Contracts

All four skills follow the official AnythingLLM custom-skill contract:

- folder name **=** `hubId` in `plugin.json`;
- `plugin.json` with `schema: "skill-1.0.0"`, `active`, `imported: true`,
  `entrypoint { file: "handler.js", params }`;
- `handler.js` exports `runtime.handler`, accepts one object argument, always
  returns a **string**, and wraps everything in `try/catch`;
- `write-cover-letter` uses `setup_args` for the five contact values;
  `assess-job-fit`, `edit-british-english` and `extract-job-description` need no setup.

The fixed-shape contracts between skills:

| Producer | Consumer | Contract |
|---|---|---|
| `extract-job-description` | `assess-job-fit`, `write-cover-letter` | Copy only the text between `--- JD START ---` and `--- JD END ---` into `jobDescription`. |
| `assess-job-fit` | `write-cover-letter` | Pass the whole assessment as `assessment`. Its `[MET]` / `[PARTIAL]` / `[GAP]` map is authoritative. |
| Any review | The next revision | Apply the `FIX LIST`, keep everything that passes, and call the same skill again with the corrected `draft` and the same source. |

Reference: [Developer Guide](https://docs.anythingllm.com/agent/custom/developer-guide) ·
[plugin.json](https://docs.anythingllm.com/agent/custom/plugin-json) ·
[handler.js](https://docs.anythingllm.com/agent/custom/handler-js).

## Repository layout

```text
anythingllm-skills/
├── README.md
├── LICENSE
├── CHANGELOG.md
├── CONTRIBUTING.md
├── SECURITY.md
├── package.json                 # test script only; no dependencies
├── .editorconfig
├── .gitattributes
├── .gitignore
├── .github/workflows/test.yml
├── assess-job-fit/
│   ├── handler.js
│   ├── plugin.json
│   └── README.md
├── edit-british-english/
│   ├── handler.js
│   ├── plugin.json
│   └── README.md
├── extract-job-description/
│   ├── handler.js
│   ├── plugin.json
│   └── README.md
├── write-cover-letter/
│   ├── handler.js
│   ├── plugin.json
│   └── README.md
└── tests/
    └── skills.test.js
```

Each skill folder is intentionally independent. Do not add a shared
`common.js`: AnythingLLM imports a skill by copying that folder alone.

## DOCX formatting

`write-cover-letter` asks the agent to create a real `.docx` with AnythingLLM's
built-in **Document Generation** skill (`create-docx-file`) by default. Enable it
in **Settings → Agent Skills** (v1.12.0+), and approve the file-creation prompt.
The manual path appends a Google Sans DOCX spec for hand-built files.

The built-in tool uses its own font (Calibri), standard margin presets and a
small footer. The Google Sans spec is the manual path when exact formatting
matters.

| Element | Cover letter |
|---|---|
| Font | Google Sans everywhere |
| Name | 16–18pt Medium |
| Body | 11pt, line spacing 1.08–1.15 |
| Margins | 0.6–0.7in top/bottom, 0.7in sides |
| Headings | none inside the letter |
| Layout | single column, no tables/text boxes/images |

Google Sans is a Google Workspace font, not a free download. Either build the
file in **Google Docs** and use **File → Download → Microsoft Word (.docx)**, or
install Google Sans locally and enable **File → Options → Save → Embed fonts in
the file** in Word. If the font is missing, Word substitutes it and the layout
shifts.

## Development

```powershell
# Node 18+; no npm install required
npm test
# or
node .\tests\skills.test.js
```

The suite mocks the AnythingLLM runtime and `fetch()`. It asserts manifest
validity, JSON-LD and plain-text JD extraction, verbatim fallback, fetch guards,
fit scoring, requirement evidence, gap and red-flag detection, cover-letter DOCX
output contract, career framing, role understanding, direct/partial/gap coverage,
gap plans, contact-block normalisation, header formatting, review approval and
failure paths (clichés, missing career frame, missing role understanding,
apologetic language, no-gap claims, speculation, fabricated numbers and units,
invented JD fields, merged lines, dropped dates, US spellings, changed currency,
forced Britishisms, inflated fit scores and invented evidence).

The regression block at the end of the suite covers the specific failure modes
fixed in 1.1.0–3.2.0: unit and occurrence changes, education-year inflation,
single open date ranges, inverted `[MET]` claims, escaped evidence quotes,
profile URL truncation, assessment-gap coverage, SSRF/redirect guards,
form-wrapped pages, multi-posting JSON-LD, role shortening, negated work modes,
benefits-as-salary and non-English pastes.

### Adding or changing a skill

1. Keep the folder to exactly `handler.js`, `plugin.json`, `README.md`.
2. Keep the handler dependency-free and synchronous or `async` as needed.
3. Return a string from every path, including errors.
4. Add a `draft` review mode with deterministic checks.
5. Update the tests and the version in `plugin.json`.
6. Update this README and the skill README.

### Performance

The handlers are synchronous except for the job-page fetch. Spot checks on this
machine: a 2 MB British English review takes about 0.7 s, an 80k-character
`<`-heavy paste about 27 ms, and 500k backticks about 0.24 s. Long pages are
capped at 8 MB for fetches and 2 MB for pasted text.

## Security and privacy

- `extract-job-description` is the only skill that makes a network request, and
  only to the `url` you supply or the `SOURCE:` URL in a draft when no other
  source is present.
- The fetch guard refuses loopback, RFC 1918, link-local, CGNAT, multicast and
  internal hostnames, rejects URL credentials, and re-validates every redirect
  hop. Response bodies are capped at 8 MB.
- The guard is hostname-based. A public hostname that resolves to a private IP
  is a residual risk; run the skill in an environment with network egress
  filtering if that matters to you.
- The skills do not collect telemetry, do not write files, and do not send the
  resume or JD anywhere except the page fetch. AnythingLLM itself may log agent
  activity according to your settings.
- Do not commit real resumes, contact details, API keys or private job URLs to
  this repository. The tests use synthetic fixtures only.

See [SECURITY.md](SECURITY.md) for reporting.

## Version history

| Date | Version | Change |
|---|---|---|
| 2026-12-14 | `assess-job-fit` 1.2.0 · `edit-british-english` 1.3.0 · `extract-job-description` 1.2.0 · `write-cover-letter` 3.2.0 | Initial public check-in. Verb-first skill rename; evidence and date fixes, unit/currency-aware number checks, review-map inversion checks, SSRF and fetch hardening, multi-posting JSON-LD selection, profile URL handling, assessment-gap blocking, document and test suite refresh. |

See [CHANGELOG.md](CHANGELOG.md) for the detailed list.

## License

MIT. See [LICENSE](LICENSE).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: keep each skill self-contained,
add a regression test for every behaviour change, run `npm test`, and update the
skill version and README.
