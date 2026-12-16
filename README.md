# AnythingLLM Career Skills

Four self-contained [AnythingLLM](https://docs.anythingllm.com/agent/custom/introduction)
agent skills for the job-application workflow:

**extract the job description → assess fit → write the cover letter (default or client prompt) → optional British English pass.**

- **Evidence first.** `assess-job-fit` maps every JD requirement to exact resume
  quotes with `MET` / `PARTIAL` / `GAP` / `UNVERIFIED` statuses. In client-prompt
  mode, `write-cover-letter` turns that authoritative map into the explicit
  Resume × JD cross-section (`DIRECT` / `ADJACENT` / `GAP` / `UNVERIFIED`), so the
  letter and the fit assessment cannot disagree and the cover letter cannot
  invent numbers, tools or company facts.
- **Client prompts are runtime input.** `write-cover-letter` accepts a
  `prompt` from the client and parses its word range, salutation, headings,
  placeholders, sign-off, contact footer and tone. No prompt or template is
  hardcoded in a handler. Always run `assess-job-fit` first and pass its output
  as `assessment`.
- **Deterministic review.** Every skill has a review mode that re-checks the
  output against the source instead of trusting the model's self-report.
- **Self-contained.** Each skill folder has exactly three files
  (`handler.js`, `plugin.json`, `README.md`). Copy one folder and it works.
- **No dependencies.** No build step, no npm packages, no API keys. The only
  network call is the job-page fetch you explicitly ask for.

## Contents

| Skill | Folder | Version | Inputs | Output |
|---|---|---|---|---|
| **Extract Job Description** | [`extract-job-description/`](extract-job-description/README.md) | 1.3.0 | `url` or `pageText`, optional `draft` | Complete page dump between `--- JD START ---` / `--- JD END ---`: structured focused-job sections plus `PAGE CONTENT (verbatim)` with every visible page line, and `PAGE TYPE`; review verdict with `draft` |
| **Assess Job Fit** | [`assess-job-fit/`](assess-job-fit/README.md) | 1.4.0 | `resume`, `jobDescription`, optional `draft` | Evidence-based score, verdict, authoritative requirement map, gaps, red flags; reads structured JD sections and raw `PAGE CONTENT` page dumps; review verdict with `draft` |
| **Write Cover Letter** | [`write-cover-letter/`](write-cover-letter/README.md) | 6.0.0 | `resume`, `jobDescription`, optional `prompt`, required `assessment` in client-prompt mode, `clarifications`, `candidateName`, optional `draft` | Client-prompt mode: parsed prompt contract + explicit Resume × JD cross-section derived from `assess-job-fit` + prompt-specific brief; missing assessment returns `ASSESSMENT NEEDED`. Default mode: clarification questions first, then a 420–560 word DOCX brief starting `Dear Hiring Team,`; review verdict with `draft` |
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

AnythingLLM stores the cover-letter `CANDIDATE_NAME` setup value in the
installed `plugin.json`. **Do not overwrite that file** during an update, or the
value is cleared. Copy only the handler and docs:

```powershell
$dest = "$env:APPDATA\anythingllm-desktop\storage\plugins\agent-skills"
"assess-job-fit","extract-job-description","write-cover-letter","edit-british-english" | ForEach-Object {
  Copy-Item ".\$_\handler.js" "$dest\$_" -Force
  Copy-Item ".\$_\README.md" "$dest\$_" -Force
}
```

The `handler.js` and `README.md` are versioned; `plugin.json` is installed once
and then owned by AnythingLLM. If a release changes parameters, back up the
saved setup value, replace `plugin.json` once, then re-enter it. The 6.0.0
manifest requires `assessment` in client-prompt mode and drops `crossSection`
(7 parameters). The 5.0.0 manifest added `prompt`; the 4.0.0 manifest had already
dropped the unused email, phone, LinkedIn and GitHub parameters. If an older
`cross-section-resume-jd` folder is still installed, remove it — the skill was
folded into `assess-job-fit → write-cover-letter`.

### Remove older, unrelated skills

```powershell
$dest = "$env:APPDATA\anythingllm-desktop\storage\plugins\agent-skills"
"tailor-resume-to-jd","interview-prep","linkedin-about-writer","resume-tailor","polish-cv" | ForEach-Object {
  Remove-Item -Recurse -Force "$dest\$_" -ErrorAction SilentlyContinue
}
```

## Quick start

The fixed pipeline is **`extract-job-description → assess-job-fit → write-cover-letter`**.
Always run `assess-job-fit` first and pass its full output as `assessment` to
`write-cover-letter`; in client-prompt mode the assessment is required and its
requirement map is authoritative.

```text
@agent use extract-job-description on https://example.com/jobs/senior-platform-architect
```

Copy only the block between `--- JD START ---` and `--- JD END ---`, then:

```text
@agent use assess-job-fit on this JD and my resume.
Resume: <paste resume>
Job description: <paste JD block>
```

### Client-prompt flow (bring your own prompt/template)

```text
@agent use write-cover-letter with this assessment and client prompt.
Resume: <paste full resume>
Job description: <paste JD block>
Assessment: <paste assess-job-fit output>
Prompt: <paste the client prompt/template>
```

The skill returns `COVER LETTER BRIEF — CLIENT PROMPT MODE` immediately. It
parses the prompt's word range, salutation, headings, placeholders, sign-off and
contact footer, then embeds a visible **Resume × JD cross-section** derived from
the assessment's requirement map: `MET → DIRECT`, `PARTIAL → ADJACENT`,
`GAP → GAP`, `UNVERIFIED → UNVERIFIED`, with the exact `Evidence:` quotes. The
agent follows the client prompt's template and delivers the letter as a `.docx`
(or the format the prompt requests). If `assessment` is missing or has no
parsable Requirement Map, the skill returns `ASSESSMENT NEEDED` instead of
drafting and tells you to run `assess-job-fit` first.

Review the draft against the same prompt, resume, JD and assessment:

```text
@agent use write-cover-letter to review this draft against the same prompt, resume, JD and assessment.
Draft: <paste finished letter>
Resume: <paste resume>
Job description: <paste JD block>
Assessment: <paste assess-job-fit output>
Prompt: <paste client prompt/template>
```

### Default flow (no client prompt)

If the verdict is worth pursuing, pass the assessment to the letter skill:

```text
@agent use write-cover-letter with this assessment.
Resume: <paste resume>
Job description: <paste JD block>
Assessment: <paste assess-job-fit output>
```

The skill replies with `CLARIFICATION NEEDED` and questions about gaps, partial
matches and any missing details. Answer them, then call it again:

```text
@agent use write-cover-letter again with my answers.
Resume: <paste resume>
Job description: <paste JD block>
Assessment: <paste assess-job-fit output>
Clarifications: <paste your numbered answers>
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
  SALARY / POSTED / CLOSES / SOURCE / PAGE TYPE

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
  PAGE CONTENT (verbatim)
  ```

- Scrapes all visible page information into chat context: every visible page
  line is retained verbatim in `PAGE CONTENT (verbatim)`, including other job
  cards on search-results pages, applicant counts, recruiter metadata and
  company notes. `PAGE TYPE` labels a single job page or a search-results page.
- Structured sections for the focused job are added above `PAGE CONTENT` as a
  reading aid when the page carries standard headings; if it does not, only
  `PAGE CONTENT` is returned, so nothing is lost or merged into a misleading
  summary.
- Does not generate a missing-information section or judge what is absent.
  Unstated header fields are simply `Not stated`; the skill never guesses a
  salary, upgrades a title, infers a company from the domain or converts a
  currency. `assess-job-fit` reads the retained page dump directly.
- `TOOLS MENTIONED` is scoped to the focused job: other search-result cards and
  the user's own saved-search keywords are not indexed as job tools.
- Fetches are bounded: 15-second timeout, 8 MB response cap, status and content
  type checked before the body is read, and a 2 MB cap on pasted text.
- Private, loopback, link-local, CGNAT and internal addresses are refused on the
  original URL and on every redirect hop.
- Non-English pages are preserved in their own language; they are not reported
  as fetch failures.
- Review mode (`draft` + the same `url`/`pageText`) checks role, company,
  location, source, core page retention, page content completeness, listing
  coverage on search-results pages, content fidelity, numbers, dates, currency,
  tools accuracy and missing-field accuracy. Paraphrasing, invented lines,
  dropped listings, shifted dates and currency swaps block approval.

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
- Recognises modern AI and platform terms alongside standard tools — including
  AI-SDLC, MLOps/LLMOps, RAG/retrieval, agentic AI, AI and data governance,
  infrastructure as code, reliability, architecture, platform engineering and
  strategy, technical leadership, cross-team enablement, and testing/evaluation
  — so Terraform is classified `PARTIAL` when the resume shows sibling
  Infrastructure as Code evidence, and a missing term inside a mixed requirement
  (such as AI-SDLC in a FinOps/security row) is named explicitly.
- The `# Requirement Map` is authoritative: `write-cover-letter` uses its
  `[MET]` / `[PARTIAL]` / `[GAP]` / `[UNVERIFIED]` rows and `Evidence:` quotes to
  build the client-prompt Resume × JD cross-section.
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

Two modes, chosen by whether `prompt` is supplied.

#### Client-prompt mode (`prompt` supplied)

`assessment` — the full `assess-job-fit` output — is **required** in this mode.
If it is missing or has no parsable `# Requirement Map`, the skill returns
`COVER LETTER SKILL - ASSESSMENT NEEDED` with the exact `assess-job-fit →
write-cover-letter` call instructions and drafts nothing.

The client prompt is runtime input, never hardcoded. The skill parses its word
range, salutation, sign-off, headings and `[...]` placeholders; resolves role,
company, location and contact placeholders from the resume/JD/clarifications;
audits static prompt claims; and builds an explicit **Resume × JD cross-section**
from the assessment's requirement map (`MET → DIRECT`, `PARTIAL → ADJACENT`,
`GAP → GAP`, `UNVERIFIED → UNVERIFIED`) with the exact `Evidence:` quotes,
adjacent/missing note details, JD priorities mapped separately, and a
do-not-claim list. The full assessment is also embedded as the authoritative
map. The brief tells the agent that the prompt controls format, structure, tone
and length, while the resume, JD and assessment control every fact — the default
420–560 word template and clarification gate do not apply.

Prompt-mode review (`draft` + `prompt` + `assessment`) recomputes the
assessment-derived cross-section and checks the prompt's word range, resolved
salutation, sign-off, signature, required headings in order, unresolved `[...]`
placeholders, contact footer accuracy, prompt-claim misuse, cross-section
alignment, gap/adjacent honesty, tool grounding, clichés, speculation,
apologetic language, zero-fabrication numbers, structure and readability. A
missing assessment returns `ASSESSMENT NEEDED` instead of a review. The full
contract is in [`write-cover-letter/README.md`](write-cover-letter/README.md).

#### Default mode (no `prompt`)

**Asks before it writes.** The first generation call returns
`COVER LETTER SKILL - CLARIFICATION NEEDED` with targeted questions instead of
guessing. Questions cover:

- **Gaps** — requirements with no resume evidence, taken from the supplied
  assessment (`[GAP]` / `[UNVERIFIED]`) or from a lightweight JD-vs-resume scan
  when no assessment is supplied. The question asks about direct experience
  outside the resume and the concrete current plan (course, certification,
  project, pairing or study path) the letter should name.
- **Partial matches** — `[PARTIAL]` requirements or requirements with only
  adjacent evidence. The question asks whether the missing part was used
  directly and what plan, if any, applies.
- **Missing details** — a company name, exact role title or sign-off name the
  inputs do not state.
- **Thinnest area and plan** — when no gap is detected, the skill still asks
  which requirement is thinnest and what plan should be named.

Every gap/partial question tells the user to write "no plan" if they have no
current plan; the letter then names the gap without inventing one. Answers are
passed back in `clarifications` and become authoritative candidate-supplied
facts (including any numbers). A placeholder answer is rejected with
`CLARIFICATION NEEDED` again.

Once clarifications are supplied, the brief asks for a one-page letter in five
moves:

1. **Career frame** — a 20+ year CV is deliberately selective; the letter
   focuses on the experience that maps to the role's scope. This is a strength,
   not an apology.
2. **Role understanding** — what the job is asking, in the candidate's own words.
3. **Direct matches** — three or four bold bullets with proven resume evidence
   (or direct experience the candidate confirmed).
4. **Partial matches** — the toolset differs, but the principle transfers. The
   difference is named honestly; the exact tool is never implied.
5. **Gaps and plan** — the requirement where evidence is thinnest, plus only the
   concrete plan the candidate confirmed in the clarifications (course,
   certification, project, pairing or study path), or the gap named plainly when
   they said there is no plan.

The gap section is mandatory: `No gaps`, `100% match` and `all requirements met`
fail review. An honest, candidate-confirmed plan is allowed; an invented plan,
an apology or "fast learner" is not. Company-directed promises and invented
company problems are banned.

The default deliverable is a real `.docx` through AnythingLLM's built-in
**Document Generation** skill (`create-docx-file`), not a markdown block. A
manual Google Sans spec is appended for hand-built files. See
[DOCX formatting](#docx-formatting).

Default review mode checks word count, career framing, role understanding,
direct / partial / gap coverage, the gap plan, clichés, speculation, apologetic
language, assessment alignment, opening, salutation, sign-off, structure,
fabricated numbers and readability. A review without a resume fails: the
zero-fabrication check cannot run.

#### Opening and sign-off — no letterhead

The letter starts directly with `Dear Hiring Team,` and ends with the sign-off:

```text
Dear Hiring Team,

...

Sincerely,
Jane Smith
```

- No candidate name, contact block, address block, headline, date or
  `To:` / `Re:` / `Subject:` / `Attn:` line before the salutation.
- The salutation is always exactly `Dear Hiring Team,` — never a named person,
  a function such as `Dear CTO and hiring team,`, `To whom it may concern` or
  `Dear Sir/Madam`.
- The opening sentence still names the role and company, using the JD or the
  candidate's clarifications.
- The candidate's name appears only in the sign-off (and the DOCX file name and
  author metadata). Missing company, role or sign-off name is asked as a
  clarification question, never guessed.
- Sign off with `Sincerely,` and the candidate's full name on its own line.

#### Setup arguments

Set this once in AnythingLLM; the per-call `candidateName` parameter overrides
it.

| Setup arg | Example |
|---|---|
| `CANDIDATE_NAME` | `Jane Smith` |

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
- `write-cover-letter` uses `setup_args` for `CANDIDATE_NAME`;
  `assess-job-fit`, `edit-british-english` and `extract-job-description` need
  no setup.

The fixed-shape contracts between skills:

| Producer | Consumer | Contract |
|---|---|---|
| `extract-job-description` | `assess-job-fit`, `write-cover-letter` | Copy only the text between `--- JD START ---` and `--- JD END ---` into `jobDescription`. |
| `assess-job-fit` | `write-cover-letter` | Pass the whole assessment as `assessment`. Its `[MET]` / `[PARTIAL]` / `[GAP]` / `[UNVERIFIED]` requirement map is authoritative in default mode and **required** in client-prompt mode, where it drives the Resume × JD cross-section. |
| Client prompt | `write-cover-letter` | Pass the prompt/template verbatim as `prompt`; it controls format, structure, tone, length and template, never facts. |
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

The table below is the **default-mode** layout. In client-prompt mode the
client prompt controls the salutation, headings, bold labels, template blocks
and contact footer; the agent follows that template instead.

| Element | Default cover letter |
|---|---|
| Font | Google Sans everywhere |
| Opening | first line is `Dear Hiring Team,` — no name, contact block, address block, headline or date |
| Body | 11pt, line spacing 1.08–1.15 (sign-off name 11pt) |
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
validity, JSON-LD and plain-text JD extraction, complete page retention,
search-results detection and listing coverage, fetch guards, fit scoring,
requirement evidence, gap and red-flag detection, page-dump requirement
scanning, cover-letter
clarification gate (gap, partial-match, missing-detail and thinnest-area
questions), clarification answers as facts, direct `Dear Hiring Team,` opening,
no letterhead rejection, DOCX output contract, career framing, role
understanding, direct/partial/gap coverage, gap plans and explicit no-plan
answers, review approval and failure paths (clichés, missing career frame,
missing role understanding, apologetic language, no-gap claims, speculation,
fabricated numbers and units, numbers allowed only via clarifications, invented
JD fields, header blocks before the salutation, non-universal salutations,
dropped dates, US spellings, changed currency, forced Britishisms, inflated fit
scores and invented evidence).

It also covers the client-prompt and assessment-driven cross-section
capabilities: runtime prompt parsing (word range, salutation alternatives,
headings, sign-off), placeholder resolution and clarification fallback,
`assess-job-fit` taxonomy for modern AI/platform terms, the authoritative
Requirement Map handoff (Terraform `PARTIAL` via Infrastructure as Code; AI-SDLC
named as missing), `ASSESSMENT NEEDED` blocking when the assessment is absent or
unparsable, exact assessment quotes in the Resume × JD matrix, `DIRECT` /
`ADJACENT` / `GAP` statuses derived from `MET` / `PARTIAL` / `GAP`, prompt
claims audit, no hardcoded prompt text (source-level assertion), a second
different prompt producing a different contract, and prompt-mode review failures
(unresolved placeholder, wrong word range, missing heading, wrong salutation,
invented metric, gap or adjacent-only tool claimed as direct, invented
tool/technology, invented contact, unsupported prompt claim copied).

The regression block at the end of the suite covers the specific failure modes
fixed in 1.1.0–6.0.0: unit and occurrence changes, education-year inflation,
single open date ranges, inverted `[MET]` claims, escaped evidence quotes,
assessment-gap coverage, clarification gating, SSRF/redirect guards,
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
| 2026-12-16 | `extract-job-description` 1.3.0 · `assess-job-fit` 1.4.0 | `extract-job-description` now treats the page as a complete scrape: every visible line is retained verbatim in `PAGE CONTENT (verbatim)`, search-results pages are labelled with `PAGE TYPE` and all job cards are kept, and the generated missing-information section is removed. Tools are scoped to the focused job (other cards and saved-search keywords excluded). `assess-job-fit` reads raw `PAGE CONTENT` dumps: neutral headings such as `About the job` no longer stop the requirement scan, page metadata and other listings are skipped, emoji bullets are cleaned, and bonus points route to nice-to-have. Search-results extraction review checks page retention and listing coverage. |
| 2026-12-16 | `assess-job-fit` 1.3.0 · `write-cover-letter` 6.0.0 | Fixed workflow `extract-job-description → assess-job-fit → write-cover-letter`. `assess-job-fit` recognises modern AI/platform terms (AI-SDLC, MLOps/LLMOps, RAG/retrieval, agentic AI, AI/data governance, infrastructure as code, reliability, architecture, platform engineering/strategy, technical leadership, cross-team enablement, testing/evaluation). `write-cover-letter` client-prompt mode now requires the `assess-job-fit` output as `assessment` and derives the Resume × JD cross-section from its authoritative Requirement Map and evidence quotes; missing or unparsable assessment returns `ASSESSMENT NEEDED`; removed the redundant `cross-section-resume-jd` skill and the `crossSection` parameter (7 parameters). Default mode unchanged. |
| 2026-12-16 | `cross-section-resume-jd` 1.0.0 · `write-cover-letter` 5.0.0 | New Resume × JD cross-section skill: deterministic evidence matrix with exact resume quotes, `DIRECT` / `ADJACENT` / `GAP` / `UNVERIFIED` statuses, JD priority mapping, client-prompt contract parsing, placeholder resolution, prompt claims audit and do-not-claim list. `write-cover-letter` gains client-prompt mode (`prompt` + optional `crossSection`): runtime prompt controls format, structure, tone, salutation, headings and word range, never facts; explicit cross-section in every brief; prompt-specific review; default mode preserved. Superseded later the same day by the assessment-driven pipeline. |
| 2026-12-14 | `assess-job-fit` 1.2.0 · `edit-british-english` 1.3.0 · `extract-job-description` 1.2.0 · `write-cover-letter` 3.2.0 | Initial public check-in. Verb-first skill rename; evidence and date fixes, unit/currency-aware number checks, review-map inversion checks, SSRF and fetch hardening, multi-posting JSON-LD selection, profile URL handling, assessment-gap blocking, document and test suite refresh. |

See [CHANGELOG.md](CHANGELOG.md) for the detailed list.

## License

MIT. See [LICENSE](LICENSE).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: keep each skill self-contained,
add a regression test for every behaviour change, run `npm test`, and update the
skill version and README.
