# Write Cover Letter — AnythingLLM Agent Skill

Writes and reviews a cover letter from a resume, job description and
`assess-job-fit` output in **two modes**:

| Mode | When | Controls format |
|---|---|---|
| **Default** | no `prompt` | Built-in 420–560 word letter starting with `Dear Hiring Team,`; clarification gate first; `assessment` optional |
| **Client prompt** | `prompt` supplied | The runtime client prompt controls length, salutation, headings, template blocks, sign-off, contact footer and tone; the resume + JD + **required** `assessment` control every fact |

The prompt is runtime input. No client prompt, template, candidate name or target
role is hardcoded in the handler. In client-prompt mode the `assess-job-fit`
output is the single source of truth for the Resume × JD cross-section: always
run `assess-job-fit` first and pass its full output as `assessment`.

## Output — a real .docx, not markdown

The default deliverable is a Word document. The agent drafts the letter
silently, self-checks it, then calls AnythingLLM's `create-docx-file` document
tool. The chat reply is only the file name and download confirmation — the full
letter is not pasted as a markdown block. Plain text is returned when the user
or the client prompt explicitly asks for an email body, plain text, JSON or
markdown.

Enable **Document Generation** in **Settings → Agent Skills** before generating;
it requires AnythingLLM v1.12.0 or newer. AnythingLLM may ask you to approve
the `create-docx-file` call — approve it to generate the download card. If the
tool is unavailable, the skill tells you to enable it instead of dumping
markdown. A manual Google Sans specification is included for hand-built files.

---

## Mode 1 — Client prompt mode (`prompt` supplied)

Pass the `assess-job-fit` output as `assessment` and the client's prompt/template
as `prompt`:

```json
{
  "resume": "<full resume>",
  "jobDescription": "<full JD>",
  "assessment": "<full assess-job-fit output>",
  "prompt": "<client prompt / template>",
  "clarifications": "<optional candidate facts>"
}
```

`assessment` is required. If it is missing, too short or has no parsable
`# Requirement Map` with numbered `[MET]` / `[PARTIAL]` / `[GAP]` /
`[UNVERIFIED]` rows, the skill returns
`COVER LETTER SKILL - ASSESSMENT NEEDED` with the exact `assess-job-fit →
write-cover-letter` call instructions and generates nothing. The same applies to
review mode (`draft` + `prompt` without `assessment`).

The skill returns a **client-prompt brief** immediately (no clarification gate)
that contains:

1. **The client prompt verbatim** inside a `PROMPT START` / `PROMPT END`
   envelope, marked authoritative for format, structure, tone, length and
   template — never for facts.
2. **A parsed prompt contract**:
   - word range, e.g. `target ~260–340 words` → `260-340 words`;
   - salutation, resolving bracket alternatives such as
     `[Hiring Manager Name / Engineering Leadership Team]` to
     `Dear Engineering Leadership Team,` (and falling back to
     `Dear Hiring Team,` if only a name placeholder exists);
   - sign-off line, e.g. `Kind regards,`;
   - required headings from `**...**` or `### ...` lines, in order;
   - candidate name from the prompt, resume or `candidateName`;
   - contact footer values resolved from the resume (phone, email, portfolio,
     GitHub); missing optional fields are omitted, never invented;
   - unresolved placeholders listed explicitly instead of guessed.
3. **Precedence & grounding rules**: the built-in default rules (420–560 words,
   `Dear Hiring Team,` only, five fixed moves, mandatory gap section) do **not**
   apply in client-prompt mode.
4. **An explicit Resume × JD cross-section** (see below).
5. **Prompt placeholder resolution** and **prompt claims audit**:
   - `[...]` blocks are classified as `RESOLVED` (value + source),
     `INSTRUCTION` (writer composes from the cross-section),
     `OPTIONAL MISSING` (omit) or `NEEDS CLARIFICATION`;
   - bracket-free first-person sentences in the prompt that make verifiable
     claims (years, work type, tools, delivery verbs, numbers) are audited
     against resume/clarification keywords and marked `SUPPORTED` or
     `NOT EVIDENCED`; unsupported claims must not be repeated as fact.
6. **Hard rules, final self-check and a prompt-mode DOCX spec** (or a plain-text
   contract when the prompt asks for one).

### The Resume × JD cross-section

Every client-prompt brief includes a deterministic mapping of **role context**
(JD) against **candidate context** (resume), derived from the authoritative
`assess-job-fit` requirement map with its exact evidence quotes:

```text
RESUME × JD CROSS-SECTION — <Role> at <Company>
Source: assess-job-fit requirement map — verdict: <verdict>; statuses are authoritative
Coverage: N direct | N adjacent | N gap | N unverified

# Context Snapshot
# Client Prompt Contract
# Requirement Cross-Section (assess-job-fit status × resume evidence)
| # | JD requirement (role context) | Resume evidence (candidate context) | Status | How to use in the letter |
# JD Priorities × Resume Evidence
# Prompt Placeholder Resolution
# Prompt Claims Audit
# Do-Not-Claim List
# Strongest Evidence to Lead With
```

| Assessment status | Cross-section status | Meaning | How the letter must use it |
|---|---|---|---|
| `MET` | `DIRECT` | Exact capability appears in the resume | Use the exact scope/metric |
| `PARTIAL` | `ADJACENT` | Only a sibling capability is evidenced | Lead with the direct part; name the tool/scope difference; never imply exact use |
| `GAP` | `GAP` | No resume evidence | Do not claim; omit or use only a clarified plan |
| `UNVERIFIED` | `UNVERIFIED` | Eligibility, language or soft claim not provable from the resume | Confirm before claiming |

Requirement rows, statuses and evidence quotes come only from the assessment's
`# Requirement Map`. The skill parses the `Note:` lines for adjacent evidence
(`adjacent evidence only for X (adjacent: Y)`), missing terms (`no evidence for
X`) and year notes, and does not reclassify a requirement locally — changing a
row in the assessment changes the cross-section. Every gap, unverified and
only-adjacent term goes on the do-not-claim list. JD priorities are mapped
separately against resume evidence for role-understanding sections. The full
assessment is also embedded verbatim between `--- ASSESSMENT START ---` and
`--- ASSESSMENT END ---` as the authoritative reference.

### Prompt-mode review (`draft` + `prompt` + `assessment`)

Call the skill again with `prompt`, `assessment` and `draft` to review a finished
letter. `assessment` is required and the review recomputes the same
assessment-derived cross-section. It uses the prompt's contract, not the default
template:

| Check | What it verifies |
|---|---|
| Word count | inside the prompt's word range (e.g. 260–340), not 420–560 |
| Opening & salutation | first non-empty line equals the resolved salutation; no unrequested header |
| Sign-off | matches the prompt's sign-off |
| Signature | matches the candidate name |
| Prompt headings | every parsed heading appears verbatim, in order |
| No placeholder brackets | no `[...]` placeholders remain |
| Contact footer | resolved contact details present; no invented phone/email/URL |
| Prompt claims | no `NOT EVIDENCED` prompt claim is repeated as fact |
| Cross-section alignment | at least one DIRECT evidence term from the assessment-derived cross-section is reflected |
| Gap honesty | no GAP/UNVERIFIED or adjacent-only term from the assessment is claimed as direct experience |
| Tool grounding | every named tool/technology and uppercase acronym appears in the resume, JD or clarifications (common abbreviations excepted) |
| Clichés / hype | none |
| Company-directed speculation | none |
| Apologetic language | none |
| Zero-fabrication (numbers) | every number traces to resume, clarifications or resolved contact details |
| Structure / readability | complete body blocks; average sentence length ≤ 28 words (warning) |

`NOT EVIDENCED` claims are detected with five-word shingles; copied claims fail.

---

## Mode 2 — Default mode (no `prompt`)

Writes and reviews a one-page, **420–560 word** cover letter from a resume, job
description and optional `assess-job-fit` output.

It does not guess. Wherever the resume, job description or fit assessment leave
a gap — missing evidence for a requirement, a partial match, the plan to close a
gap, or a missing company, role or sign-off name — the skill asks the user
targeted clarification questions first. Only after the answers are supplied does
it build the letter.

The finished letter starts **directly with `Dear Hiring Team,`**. There is no
name, contact block, address block, headline or date header. It ends with
`Sincerely,` and the candidate's full name.

### Clarification gate — no guesswork

The first generation call (no `clarifications`) returns
`COVER LETTER SKILL - CLARIFICATION NEEDED` with numbered questions instead of a
brief or a letter. The agent must put those questions to the user, wait for the
answers, and call the skill again with the same inputs plus `clarifications`.

Questions are generated for:

- **Gaps** — requirements with no resume evidence, from the supplied assessment
  (`[GAP]` / `[UNVERIFIED]`) or a lightweight JD-vs-resume scan.
- **Partial matches** — adjacent evidence only; asks whether the missing part
  was used directly and what plan applies.
- **Missing details** — company name, exact role title or sign-off name.
- **Thinnest area and plan** — when no gap is detected, so the gap section is
  never invented.

Every gap/partial question tells the user to write **"no plan"** if they have no
current plan. A placeholder answer such as `<paste answers here>` is rejected
with `CLARIFICATION NEEDED` again. Answers in `clarifications` are authoritative
candidate-supplied facts, and numbers in them are allowed by the
zero-fabrication check.

### The five moves

1. **Career frame** — why a 15+ year CV is presented selectively.
2. **Role understanding** — what the job is asking, in the candidate's own words.
3. **Direct matches** — 3–4 bold bullets with proven resume evidence.
4. **Partial matches** — 1–3 bold bullets: the toolset differs, the principle transfers.
5. **Gaps and plan** — the thinnest area, plus only the plan the candidate
   confirmed in clarifications (or the gap named plainly for "no plan").

Two hard rules:

- **Zero fabrication** — every number and fact must exist in the resume or the
  candidate's clarifications. No gap plan is invented.
- **Zero company-directed speculation** — no "I would bring…", no
  first-30/60/90-day promises, no invented company problems, projects or
  strategy.

### Default opening and sign-off — no letterhead

```text
Dear Hiring Team,

...

Sincerely,
Jane Smith
```

No candidate name, contact block, address block, headline, date or
`To:`/`Re:`/`Subject:`/`Attn:` line before the salutation. The only place the
candidate's name appears is the sign-off (and DOCX file name/author metadata).

### Default review (`draft` without `prompt`)

Checks word count (420–560), clichés, career framing, role understanding,
direct/partial/gap coverage, gap plan, bullet count, apologetic language, gap
phrasing, company-directed speculation, assessment alignment, opening,
salutation (`Dear Hiring Team,`), sign-off, structure, zero-fabrication numbers
and readability. Returns `COVER LETTER REVIEW — APPROVED` or
`CHANGES NEEDED (n)` with an ordered fix list.

---

## Parameters (7)

| Param | Required | Description |
|---|---|---|
| `resume` | yes (generate) | Full resume/CV text — primary fact source; also used by review. |
| `jobDescription` | yes (generate) | Full JD text. Optional when reviewing. |
| `prompt` | no | Client-supplied letter prompt/template. Present → client-prompt mode and requires `assessment`. Also accepts `clientPrompt`, `userPrompt`, `customPrompt`, `instructions`, `template` or `letterPrompt` as handler aliases. |
| `assessment` | **yes in client-prompt mode** | Completed `assess-job-fit` output. In client-prompt mode its `# Requirement Map` (`[MET]` / `[PARTIAL]` / `[GAP]` / `[UNVERIFIED]` rows with `Evidence:` quotes) is the single source of truth for the cross-section and review; missing or unparsable input returns `ASSESSMENT NEEDED`. Optional in default mode, where its map drives clarification questions and review. |
| `draft` | no | Existing letter → review mode instead of generation. |
| `clarifications` | no | Answers to clarification questions (default mode) or candidate-supplied facts (prompt mode: location, work mode, gap plans, contacts). |
| `candidateName` | no | Full name for sign-off, DOCX file name and author metadata. Client-prompt mode falls back to the prompt/resume name, then `CANDIDATE_NAME`. |

Setup argument: `CANDIDATE_NAME` (used as a fallback in prompt mode and as the
saved default in default mode).

## Language variety — opt-in EN-GB

The letter matches the resume's English variety unless the client prompt asks
for another. If mixed or neutral, US English is used. The skill never calls
`edit-british-english` automatically; run that pass explicitly when you want
EN-GB.

## Typical flows

Default pipeline:

```text
extract-job-description → assess-job-fit → write-cover-letter (questions → answers → letter) → edit-british-english
```

Client-prompt pipeline:

```text
extract-job-description → assess-job-fit → write-cover-letter { resume, jobDescription, assessment, prompt }
   ├─ requires assessment; returns ASSESSMENT NEEDED if it is missing or unparsable
   ├─ parses the prompt contract (length, salutation, headings, placeholders, footer)
   ├─ derives Resume × JD cross-section from the assessment Requirement Map
   │  (MET → DIRECT, PARTIAL → ADJACENT, GAP → GAP, UNVERIFIED → UNVERIFIED)
   ├─ resolves placeholders + audits static prompt claims
   └─ returns the prompt brief → agent calls create-docx-file
```

Review the finished letter with the same `{ resume, jobDescription, assessment, prompt }`
plus `draft`.

## Install

```powershell
$dest = "$env:APPDATA\anythingllm-desktop\storage\plugins\agent-skills"
$target = Join-Path $dest "write-cover-letter"
if (Test-Path $target) { Remove-Item -Recurse -Force $target }
Copy-Item -Recurse -Force .\write-cover-letter $target
```

On updates, copy only `handler.js` and `README.md`; AnythingLLM stores saved
setup values inside the installed `plugin.json`.

Reload AnythingLLM → **Settings → Agent Skills** → enable **Write Cover
Letter** and **Document Generation**. Optionally set `CANDIDATE_NAME`.

## Usage

Client-prompt mode (run `assess-job-fit` first):

```text
@agent use write-cover-letter with this assessment and client prompt.
Resume: <paste resume>
Job description: <paste JD>
Assessment: <paste full assess-job-fit output>
Prompt: <paste the full client prompt/template>
```

Review a client-prompt draft:

```text
@agent use write-cover-letter to review this draft against the same prompt, resume, JD and assessment.
Draft: <paste letter>
Resume: <paste resume>
Job description: <paste JD>
Assessment: <paste full assess-job-fit output>
Prompt: <paste client prompt/template>
```

Default mode:

```text
@agent use write-cover-letter for this role, using the fit assessment.
Resume: <paste full resume>
Job description: <paste JD block>
Fit assessment: <paste assess-job-fit output>
```

Then answer the clarification questions and call again with `clarifications`.

## Files

| File | Purpose |
|---|---|
| `plugin.json` | Manifest. `hubId` **must** equal the folder name (`write-cover-letter`). |
| `handler.js` | Entrypoint: `runtime.handler(args)`, always returns a string. |
| `README.md` | This document. |

No `common.js`, no dependencies, no build step.

## Troubleshooting

- **`INPUT NEEDED`** — resume, JD, draft or prompt is empty or still a placeholder.
- **`ASSESSMENT NEEDED`** — client-prompt mode requires the full `assess-job-fit` output in `assessment` (with its `# Requirement Map`); run `assess-job-fit` on the same resume and JD, then call again. Nothing is generated or reviewed.
- **`CLARIFICATION NEEDED`** — default mode only; answer the questions and call again with `clarifications`.
- **Client prompt returned the default brief** — check the `prompt` parameter is present and at least 20 characters, not a placeholder.
- **Review flags `No placeholder brackets`** — fill or omit every `[...]` block; never leave template brackets in the letter.
- **Review flags `Prompt claims`** — rewrite or remove the unsupported static prompt sentence; use supported evidence from the cross-section.
- **Review flags `Cross-section alignment`** — name a DIRECT capability from the cross-section and support it with the quoted evidence.
- **Review flags `Gap honesty`** — remove the direct claim for the GAP/UNVERIFIED or adjacent-only term from the assessment; use only adjacent evidence or omit it.
- **Review flags `Contact footer`** — use the resolved footer lines from the prompt contract; do not invent contact details.
- **DOCX formatting differs from the CV** — the built-in tool uses Calibri and its own margins; use the manual spec in the brief for exact formatting.
- **Skill not listed** — confirm `plugins\agent-skills\write-cover-letter\plugin.json` exists, `hubId` matches, `active`/`imported` are true, then reload.

## Local test

```powershell
node ..\tests\skills.test.js
```
