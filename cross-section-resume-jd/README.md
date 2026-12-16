# Cross-Section Resume JD — AnythingLLM Agent Skill

Cross-sections **candidate context** (the resume) with **role context** (the job
description) and an optional **client-supplied prompt**, then returns a
deterministic evidence matrix that a cover-letter prompt can use without
inventing anything.

The prompt is runtime input. Nothing about a particular prompt, template,
candidate or target role is hardcoded in the handler.

## Why this skill exists

A cover-letter prompt can ask for a specific structure, word range, salutation,
headings and placeholder blocks. That is a **format contract**, not evidence.
This skill separates the two:

| Source | Controls |
|---|---|
| Resume | Candidate facts, evidence quotes, metrics, tools, contact details |
| Job description | Role, company, employment type, work mode, location, requirements, priorities |
| Client prompt | Length, salutation, headings, template blocks, sign-off, tone, placeholders |
| Clarifications | Candidate-supplied extras (location, work mode, gap plans, contacts) |

The result is a cross-section table where every JD requirement is matched to an
exact resume quote with a status:

- **DIRECT** — exact capability appears in the resume.
- **ADJACENT** — only a sibling capability in the same family is evidenced; the
  tool/scope difference is named and never hidden.
- **GAP** — no resume evidence; the requirement goes on the do-not-claim list.
- **UNVERIFIED** — eligibility, language or a soft claim the resume cannot prove.

## Files

| File | Purpose |
|---|---|
| `plugin.json` | AnythingLLM manifest (`skill-1.0.0`), parameters and examples |
| `handler.js` | Self-contained cross-section generator and deterministic reviewer |
| `README.md` | This document |

No shared files, no dependencies, no build step.

## Parameters (5)

| Param | Required | Description |
|---|---|---|
| `resume` | yes | Full resume/CV text — the candidate context and the only source of evidence quotes. |
| `jobDescription` | yes | Full job description, raw or from `extract-job-description` — the role context. |
| `prompt` | no | Client-supplied letter prompt/template. Parsed for length, salutation, headings, sign-off and placeholders; static candidate claims are audited. |
| `clarifications` | no | Candidate-supplied facts used to resolve placeholders and support prompt claims. |
| `draft` | no | Existing cross-section → review mode. |

No setup arguments. The handler also accepts `clientPrompt`, `userPrompt`,
`customPrompt`, `instructions` or `template` as aliases for `prompt`.

## Output

```text
RESUME × JD CROSS-SECTION — <Role> at <Company>
Coverage: N direct | N adjacent | N gap | N unverified

# Context Snapshot
# Client Prompt Contract              (when prompt is supplied)
# Requirement Cross-Section (JD requirement × resume evidence)
| # | JD requirement (role context) | Resume evidence (candidate context) | Status | How to use in the letter |
# JD Priorities × Resume Evidence
# Prompt Placeholder Resolution        (when prompt is supplied)
# Prompt Claims Audit                  (when prompt is supplied)
# Do-Not-Claim List
# Strongest Evidence to Lead With
# Handoff
```

### Context snapshot

Parses identity and role context from either raw JD text or
`extract-job-description` output (`ROLE`, `COMPANY`, `LOCATION`, `WORK MODE`,
`EMPLOYMENT TYPE`, `SENIORITY`). Candidate context comes from the resume
headline/location and merged experience intervals (education years do not
inflate the total).

### Requirement cross-section

Each row contains the JD requirement, one or two exact resume quotes (or
`— no resume evidence`), the status, and a bridge instruction:

- **DIRECT** → use the exact scope or metric;
- **ADJACENT** → lead with the direct parts, name the adjacent capability, do
  not claim the missing tool;
- **GAP** → do not claim; omit or use only a clarified plan.

Comma- or `and`-separated requirement lists are split into individual rows when
both sides are recognised skills: `Terraform and FinOps` becomes a Terraform
row and a FinOps row. If a requirement still mixes direct, adjacent and missing
terms, the row is **ADJACENT** and the bridge names each part. Every gap term
and every only-adjacent tool (for example Terraform with only
`Infrastructure as Code` evidence) goes on the do-not-claim list.

### Prompt contract

The client prompt is parsed generically, not matched against a stored template:

- word range (`260–340 words`, `under 300 words`, `around 300 words`, etc.);
- salutation line, resolving bracket alternatives such as
  `[Hiring Manager Name / Engineering Leadership Team]` to a generic team
  fallback when no name is available;
- sign-off line;
- Markdown headings (`**...**`, `### ...`) in order;
- `[...]` placeholders classified as `RESOLVED`, `INSTRUCTION`,
  `OPTIONAL MISSING` or `NEEDS CLARIFICATION`;
- contact footer values extracted from the resume and never invented.

### Prompt claims audit

Bracket-free static sentences in the prompt that make first-person, verifiable
claims (years, work type, delivery verbs, tools, numbers) are checked against
resume and clarification keywords. Each is marked `SUPPORTED` or
`NOT EVIDENCED`; unsupported claims must not be repeated as fact. Motivational
sentences with no verifiable claim and template sentences containing `[...]`
are not treated as factual claims.

### Do-not-claim list and strongest evidence

Every gap term and every missing part of an adjacent requirement is listed
explicitly. The strongest DIRECT / ADJACENT rows are ranked by metrics, action
verbs and number of matched terms.

## Review mode

Pass a completed cross-section in `draft` with the same sources:

```text
CROSS-SECTION REVIEW — APPROVED | CHANGES NEEDED (n)
```

Checks:

| Check | What it verifies |
|---|---|
| Header | Starts with `RESUME × JD CROSS-SECTION` |
| Requirement matrix | Table exists with status-labelled rows |
| Requirement coverage | Every computed requirement has a matching row |
| Evidence fidelity | Every quoted resume line in the matrix/priority/strongest sections is a real resume substring |
| Status honesty | No requirement is upgraded above its computed status (GAP → ADJACENT → DIRECT) |
| Required sections | Do-not-claim and strongest-evidence sections exist |
| Prompt sections | Prompt contract, placeholder resolution and claims audit exist when a prompt was supplied |
| Unresolved placeholders | Placeholders that cannot be resolved are marked `NEEDS CLARIFICATION`, never invented |
| Prompt claims audit | Claims marked `NOT EVIDENCED` are flagged, not marked supported |
| Prompt contract | Word range and resolved salutation are carried into the contract |

## Handoff to `write-cover-letter`

Pass the whole cross-section block as `crossSection`, the client prompt as
`prompt`, and the original `resume` and `jobDescription`:

```json
{
  "resume": "<resume>",
  "jobDescription": "<jd>",
  "prompt": "<client prompt/template>",
  "crossSection": "<cross-section-resume-jd output>"
}
```

`write-cover-letter` also computes the same cross-section itself when
`crossSection` is omitted.

## Install

```powershell
$dest = "$env:APPDATA\anythingllm-desktop\storage\plugins\agent-skills"
$target = Join-Path $dest "cross-section-resume-jd"
if (Test-Path $target) { Remove-Item -Recurse -Force $target }
Copy-Item -Recurse -Force .\cross-section-resume-jd $target
```

Reload AnythingLLM → **Settings → Agent Skills** → enable **Cross-Section Resume
JD**.

## Usage

Standalone:

```text
@agent use cross-section-resume-jd with my resume, this JD and this prompt.
Resume: <paste resume>
Job description: <paste JD>
Prompt: <paste client prompt/template>
```

Review a cross-section:

```text
@agent use cross-section-resume-jd to review this cross-section.
Draft: <paste cross-section>
Resume: <paste resume>
Job description: <paste JD>
Prompt: <paste client prompt/template>
```

Then pass the result to `write-cover-letter` as `crossSection`.

## Local test

```powershell
node ..\tests\skills.test.js
```
