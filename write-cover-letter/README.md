# Write Cover Letter — AnythingLLM Agent Skill

Writes and reviews a one-page, **420–560 word** cover letter from a resume, job
description and optional `assess-job-fit` output.

Designed for a long career: a 20+ year CV carries more history than any one role
needs. The letter says so first, then gives a **selective account of the
experience that maps to this role's scope** — not a second CV.

## Output — a real .docx, not markdown

The default deliverable is a Word document. The agent drafts the letter
silently, self-checks it, then calls AnythingLLM's `create-docx-file` document
tool. The chat reply is only the file name and download confirmation — the full
letter is not pasted as a markdown block. Plain text is returned only when you
explicitly ask for an email body.

Enable **Document Generation** in **Settings → Agent Skills** before generating;
it requires AnythingLLM v1.12.0 or newer. AnythingLLM may ask you to approve
the `create-docx-file` call — approve it to generate the download card. If the
tool is unavailable, the skill tells you to enable it instead of dumping
markdown. A manual Google Sans specification is included for hand-built files.

The letter has five moves, in this order:

1. **Career frame** — why a long CV is being presented selectively.
2. **Role understanding** — what the job is asking, in the candidate's own words.
3. **Direct matches** — requirements with clear resume proof.
4. **Partial matches** — the toolset differs, but the principle transfers.
5. **Gaps and plan** — where the evidence is thinnest, and the concrete plan to
   close it.

The two hard rules that remain:

- **Zero fabrication** — every number in the letter must exist in the resume.
- **Zero company-directed speculation** — no "I would bring…", no
  first-30/60/90-day promises, no invented claims about the company's problems,
  projects or strategy.

An honest personal development plan is allowed in the gap section. An apology is
not.

## The five moves

### 1. Career frame (first paragraph)

When the resume shows 15+ years, the opening must explain the selection:

> My CV spans 21 years and carries more history than any one role needs; this
> letter is deliberately selective, focusing on the platform, delivery and cost
> work that maps most directly to your scope.

Make it a strength. Do not use `bloated`, `bloat`, `too long` or
`overqualified`. If the resume shows fewer than 15 years, this frame is optional
and a normal opening is used.

### 2. Role understanding (second paragraph)

Say what the role is asking for in your own words: the mandate, the scope and
what success looks like. Do not copy JD sentences. Do not invent company
problems, projects or strategy.

> As I read it, this role is asking for someone to own platform strategy and the
> observability roadmap for a multi-tenant estate, while keeping delivery safe
> and infrastructure spend under control.

### 3. Direct matches

Three or four bold bullets: `- **JD requirement:** proven resume fact with a
metric or named scope`. Only facts that are actually in the resume.

### 4. Partial matches

One to three bold bullets. Name the requirement, the adjacent tool or
experience, and the shared principle:

> **Terraform and FinOps:** FinOps is direct evidence — the 38% infrastructure
> reduction was a cost programme. Terraform is the tool difference: my cloud
> platform work has been on Azure and AKS rather than Terraform, so the
> declarative, reviewable change model is familiar but the tool itself is not.

Do not imply the exact tool was used. Do not hide the difference behind a vague
"equivalent".

### 5. Gaps and plan

One or two bold bullets, or a short paragraph. Name the requirement where direct
evidence is thinnest — even if it is a nice-to-have — then give a concrete
current plan:

> **Terraform at production depth:** this is the thinnest part of my toolset. I
> am currently completing the HashiCorp Terraform Associate certification and
> rebuilding a lab platform in Terraform, with the same declarative, reviewable
> approach I use for platform change, so I can close the gap rather than
> describe it.

The gap section is mandatory. `No gaps`, `All requirements met` and `100% match`
fail review. If the thinnest area is a nice-to-have, say so and give the plan.

## Header — contact block, two-line address, salutation

The letter opens with the same three-line contact block used by the CV skill,
then a two-line plain address block, then the salutation:

```
Jane Smith
jane@example.com | +1 555 010 0000
linkedin.com/in/janesmith | github.com/janedoe

Hiring Team, Globex
Senior Platform Architect — Remote, UK

Dear Hiring Team,
```

Address rules:

- **Line 1 — recipient and company.** If the JD names a function:
  `the CTO and hiring team, Clearer.io`. Otherwise `Hiring Team, <Company>`.
  If the company is not named: `Hiring Team`.
- **Line 2 — role and location.** The exact role title from the JD, plus
  ` — <location>` only when the JD states it.
- Always two separate lines. There is no `To:` / `Re:` / `Subject:` / `Attn:`
  label, and the two lines are never merged.
- The opening sentence also names the role and company.

Salutation rules:

- Default: `Dear Hiring Team,`.
- If the JD names a function: `Dear CTO and hiring team,` or
  `Dear Head of Engineering and hiring team,`.
- If the JD names the hiring manager: their name. Never invent one.
- Never use "To whom it may concern", "Dear Sir/Madam", "Dear Sir or Madam", or
  an invented name.

The contact block is fixed at three lines:

| Line | Values |
|---|---|
| 1 | Name |
| 2 | Email \| Mobile |
| 3 | LinkedIn \| GitHub |

Missing values are omitted, never invented. URLs are normalized
(`https://www.linkedin.com/in/jane/` → `linkedin.com/in/jane`). The lines are
never merged, and no blog, portfolio or extra URL is added.

## Requirement map and the fit-assessment handoff

Before writing, the skill maps every JD requirement into three silent groups:

- **MATCH** — direct resume evidence. Goes in the direct-match bullets.
- **PARTIAL** — no direct tool match, but a credible adjacent tool, discipline or
  scope exists. Goes in the partial-match bullets, with the difference named.
- **GAP** — no evidence. Goes in the gap section, with a concrete plan.

If a combined requirement contains one proven part and one missing tool — for
example FinOps proven, Terraform missing — split it: use the proven part as a
partial match and name the missing tool as the gap.

Pass the completed `assess-job-fit` output as `assessment` and its statuses are
treated as authoritative:

- `MET` → direct match;
- `PARTIAL` → partial match;
- `GAP` / `UNVERIFIED` → gap, unless the resume contains direct evidence the
  assessment missed.

Review mode compares the letter with the assessment and warns when a material
partial match or gap is not reflected. The final letter and the fit assessment
should tell the same story.

## Language variety — opt-in EN-GB

The letter matches the resume's English variety. If the resume is mixed or
neutral, it uses US English. The skill never converts to British English on its
own and never calls `edit-british-english`.

For a UK application, run the opt-in pass **last**, after the letter is final:

```
@agent use edit-british-english (documentType: "cover-letter") on this letter.
<paste the final letter>
```

`edit-british-english` changes spelling, vocabulary, dates and sign-off only; it
leaves the letter's facts, numbers and structure unchanged.

## Two modes

### Generate (no `draft`)

1. Validates resume + JD (placeholders → `COVER LETTER SKILL - INPUT NEEDED`).
2. Builds the contact block, the two-line address block and the salutation.
3. Maps requirements to MATCH / PARTIAL / GAP, using the assessment when supplied.
4. Lists the resume numbers that may be cited — the only numbers permitted.
5. Returns a brief: the five moves, word budgets, coverage rules, guardrails
   and the DOCX output contract.
6. The agent LLM writes the letter, self-checks it, then calls
   `create-docx-file` and returns only the file name and download confirmation.
   It may call the skill again with `draft` to validate the text first.

### Review (`draft` present)

| Check | What it proves |
|---|---|
| Word count | inside 420–560 |
| Clichés | no `keen interest`, `passionate`, `self-starter`, `great fit`… |
| Career framing | a 15+ year resume opens with the selective-account frame |
| Role understanding | the opening paraphrases what the role is asking |
| Direct matches | at least 3 bold direct-match bullets before the partial/gap sections |
| Partial matches | at least one adjacent/transferable match, or an explicit "none" |
| Gaps and plan | a gap is named and paired with a concrete current plan |
| Match bullets | 4–9 bold bullets across direct, partial and gap groups |
| Apologetic language | no "although I haven't…", "fast learner", "willing to learn", "give me a chance" |
| Gap phrasing | "closest equivalent" / "not a direct match" is a warning, not a failure |
| Company-directed speculation | no future promises, 30-60-90 plans, invented company problems or advice |
| Assessment alignment | material `PARTIAL` and `GAP` requirements from the assessment are reflected; unaddressed when an assessment is supplied is a `FAIL` |
| Salutation | present, and not "To whom it may concern" / "Dear Sir/Madam" |
| Sign-off | a standard closing plus the correct full name |
| Structure | 3–8 prose paragraphs around the bullets |
| No To/Re header | no memo-style `To:` / `Re:` / `Subject:` / `Attn:` label |
| Address lines | exactly two plain lines (recipient/company, role/location), no merge and no placeholder recipient |
| Contact block | supplied values on the correct three lines, no merged line or extra URL |
| Zero fabrication | every number, unit and currency traces to the resume; review without a resume fails |
| Readability | average ≤26 words per sentence across prose (warning only) |

Returns `COVER LETTER REVIEW — APPROVED` or
`COVER LETTER REVIEW — CHANGES NEEDED (n)` plus an ordered fix list and the
draft. Warnings do not block approval; a missing resume is a `FAIL`, not a
warning, because the zero-fabrication check cannot run. Phone numbers and
profile links are stripped before number comparison, so they never produce
false fabrication flags.

## Typical flow

```
extract-job-description → assess-job-fit → write-cover-letter → edit-british-english
```

1. **Extract** the attached job page (or paste its visible text as `pageText`) and
   keep only the block between `--- JD START ---` and `--- JD END ---`.
2. **Assess** the clean JD against the resume. Keep the assessment output.
3. **Write** the cover letter with the resume, the clean JD and the assessment.
   The agent creates `Firstname-Lastname-Cover-Letter-<Company>.docx` through
   Document Generation. Review the letter text with `draft` until approved.
4. **Edit British English** only if you want EN-GB, as the final pass.

If you polish the CV separately, keep it and the letter in the same English
variety before the final language pass.

## Parameters (9)

| Param | Required | Description |
|---|---|---|
| `resume` | yes (generate) | Full resume/CV text — the only fact source; also used by review. |
| `jobDescription` | yes (generate) | Full JD text. Optional when reviewing. |
| `draft` | no | Existing letter → review mode instead of generation. |
| `assessment` | no | Completed `assess-job-fit` output. Its MATCH/PARTIAL/GAP map is authoritative and checked for alignment. |
| `candidateName` | no | Contact block + signature; falls back to `CANDIDATE_NAME`. |
| `candidateEmail` | no | Contact block; falls back to `CANDIDATE_EMAIL`. |
| `candidatePhone` | no | Contact block; falls back to `CANDIDATE_PHONE`. |
| `linkedinUrl` | no | Normalized to `linkedin.com/in/<id>`; falls back to `LINKEDIN_URL`. |
| `githubUrl` | no | Normalized to `github.com/<user>`; falls back to `GITHUB_URL`. |

Length, header shape, the five-move structure and the gap-plan rule are fixed, so
there is nothing to tune per application.

## DOCX output — built-in tool first, manual Google Sans second

The default path uses AnythingLLM's built-in Document Generation skill
(`create-docx-file`). The brief asks the agent to call it with:

| Argument | Value |
|---|---|
| `filename` | `Firstname-Lastname-Cover-Letter-<Company>.docx` |
| `title` | `Cover Letter — <Role> at <Company>` |
| `author` | Candidate's full name |
| `content` | Finished letter; bold only on bullet lead-ins |
| `theme` | `neutral` |
| `margins` | `narrow` |
| `includeTitlePage` | `false` |

The tool returns a real `.docx` download card. It uses its own font (Calibri),
standard margin presets and a small running footer; it does not expose Google
Sans or exact 0.7in margins.

When exact formatting matters, use the manual spec instead:

- Page size and margins identical to the CV (A4/US Letter; 0.6–0.7in top and
  bottom, 0.7in sides).
- Google Sans everywhere: body 11pt, contact block 9.5–10pt, name 16–18pt
  Medium.
- Three-line contact block, blank line, two-line address block, blank line,
  then the salutation. No `To:` / `Re:` lines.
- Single spacing (1.08–1.15), 6–8pt after paragraphs, ragged right.
- Bold only the lead-in of the direct-match, partial-match and gap bullets, not
  whole sentences.
- No section headings such as MATCHES, GAPS or PARTIAL. The sequence is carried
  by paragraphs and bullets.
- No letterhead graphics, tables, text boxes, columns, images, headers or
  footers.
- File name: `Firstname-Lastname-Cover-Letter-<Company>.docx`.
- The letter must look like a sibling of the CV: same font, margins, contact
  block and name treatment.

Google Sans is a Google Workspace font, not a free download. Build the file in
Google Docs and export **File → Download → Microsoft Word (.docx)**, or install
the font locally and enable **File → Options → Save → Embed fonts in the file**.
Without the font, Word substitutes it and the layout shifts.

## Files

| File | Purpose |
|---|---|
| `plugin.json` | Manifest. `hubId` **must** equal the folder name (`write-cover-letter`). |
| `handler.js` | Entrypoint: `runtime.handler(args)`, always returns a string. |
| `README.md` | This file. Not loaded by AnythingLLM. |

No `common.js`, no dependencies, no build step.

## Install

```powershell
$dest = "$env:APPDATA\anythingllm-desktop\storage\plugins\agent-skills"
$target = Join-Path $dest "write-cover-letter"
if (Test-Path $target) { Remove-Item -Recurse -Force $target }
Copy-Item -Recurse -Force .\write-cover-letter $target
```

On updates, copy only `handler.js` and `README.md`; AnythingLLM stores your
saved setup values inside the installed `plugin.json`.

Reload AnythingLLM → **Settings → Agent Skills** → enable **Write Cover
Letter** and **Document Generation**. Set the five contact values once in the
Write Cover Letter setup arguments.

## Usage

Generate:

```
@agent use extract-job-description on this attached job page: <paste visible page text or URL>

@agent use assess-job-fit on the extracted JD and my resume.
Resume: <paste full resume>
Job description: <paste the JD block>

@agent use write-cover-letter for this role, using the fit assessment.
Resume: <paste full resume>
Job description: <paste the JD block>
Fit assessment: <paste the assess-job-fit output>
```

The agent drafts the letter, creates
`Firstname-Lastname-Cover-Letter-<Company>.docx` through Document Generation,
and replies with the file name and download card. It should not paste the full
letter as markdown. If it does, reply: `Create the DOCX now; do not paste the
letter.`

Validate before sending:

```
@agent use write-cover-letter to review this draft against the resume, JD and fit assessment.

Draft:
<paste the letter>
```

Running it without an assessment is supported. The skill falls back to its own
silent MATCH / PARTIAL / GAP map from the JD and resume.

## Troubleshooting

- **`INPUT NEEDED`** — resume or JD is empty or still a placeholder.
- **Agent returns a markdown letter instead of a `.docx`** — confirm
  **Document Generation** is enabled in **Settings → Agent Skills**. The brief
  now instructs the agent to call `create-docx-file` and not paste the letter.
  If the model still dumps markdown, reply: `Create the DOCX now; do not paste
  the letter.`
- **`create-docx-file` is unavailable** — enable **Document Generation** in
  **Settings → Agent Skills**, reload, and run the skill again. The skill tells
  the agent not to fall back to a markdown block.
- **DOCX formatting differs from the CV** — the built-in tool uses Calibri,
  standard margins and a small footer. Use the manual Google Sans spec in this
  README when exact formatting matters.
- **Review flags "career framing"** — the resume shows 15+ years but the opening
  does not explain the selection. Add the selective-account sentence.
- **Review flags "role understanding"** — add a 2–3 sentence paraphrase of the
  role's mandate and success criteria; do not copy JD sentences.
- **Review flags "partial matches"** — add 1–3 bullets naming the tool
  difference and the shared principle.
- **Review flags "gaps and plan"** — name the thinnest requirement and add a
  concrete current plan. Do not write "no gaps".
- **Review flags "apologetic language"** — delete "although I haven't…",
  "fast learner", "willing to learn" or "give me a chance". Keep the gap, drop
  the apology.
- **Review flags a number** — copy the exact figure from the resume; do not
  round, rescale or convert currencies.
- **Review flags the salutation** — use `Dear Hiring Team,` or
  `Dear <Function> and hiring team,`. Remove "To whom it may concern".
- **Review flags the header** — delete the `To:` / `Re:` label, not the address.
  Keep two plain lines: recipient/company, then role/location.
- **Skill not listed** — confirm `plugins\agent-skills\write-cover-letter\plugin.json`
  exists, `hubId` matches, `active`/`imported` are true, then reload.

## Local test

```powershell
node ..\tests\skills.test.js
```
