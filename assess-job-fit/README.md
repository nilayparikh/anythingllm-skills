# Assess Job Fit

An AnythingLLM custom agent skill that evaluates a resume against a job
description. It extracts the posting's requirements, maps each one to exact
resume evidence, and returns a conservative fit assessment with a score,
verdict, strengths, gaps, red flags and an application strategy.

The skill never invents experience. If the resume does not evidence a
requirement, the requirement is a gap — not a "maybe", not a "fast learner",
and not a reason to rewrite the candidate's history.

## Files

| File | Purpose |
|---|---|
| `plugin.json` | AnythingLLM manifest (`skill-1.0.0`), parameters and examples |
| `handler.js` | Self-contained generator and deterministic reviewer |
| `README.md` | This document |

No shared files, no build step, no npm packages.

## Parameters

| Param | Required | Description |
|---|---|---|
| `resume` | yes | Full resume/CV text. The only source of candidate facts and evidence. |
| `jobDescription` | yes | Full job description text. Also the source for review mode. |
| `draft` | no | A completed assessment to review. Present → review mode. |

No setup arguments. Chain it after `extract-job-description` when starting from a
URL, and before `write-cover-letter` when you want to know whether the
application is worth the effort.

## Handoff to `write-cover-letter`

The fixed pipeline is `extract-job-description → assess-job-fit →
write-cover-letter`. Pass the completed assessment as `assessment` to
`write-cover-letter`:

- in client-prompt mode `assessment` is **required** and authoritative: the
  `# Requirement Map` rows and `Evidence:` quotes become the letter's
  Resume × JD cross-section (`MET → DIRECT`, `PARTIAL → ADJACENT`, `GAP → GAP`,
  `UNVERIFIED → UNVERIFIED`), and a missing or unparsable assessment returns
  `ASSESSMENT NEEDED` instead of drafting;
- in default mode `MET` becomes a direct-match bullet, `PARTIAL` becomes a
  partial-match bullet with the tool difference and shared principle named, and
  `GAP` / `UNVERIFIED` becomes a gap with a concrete plan.

The letter's review mode compares its MATCH / PARTIAL / GAP sections with this
assessment and warns when a material requirement is not reflected. The two
outputs therefore tell the same story.

## Output

```
JOB FIT ASSESSMENT — <Role> at <Company>
Verdict: <STRONG MATCH|VIABLE|STRETCH|NOT YET> (<score>/100) — <apply|tailor|stretch|hold>
Confidence: <HIGH|MEDIUM|LOW> — N requirements extracted

# Summary
# Score Breakdown
# Requirement Map
  ## Must-have
  1. [MET|PARTIAL|GAP|UNVERIFIED] <requirement text>
     Evidence: "<exact resume line>"
     Note: <why, including adjacent evidence or a missing term>
  ## Nice-to-have
# Strengths to Lead With
# Gaps and Risks
# Red Flags in the Job Description
# Application Strategy
# Missing Information
# Method
```

Every `Evidence:` quote is copied from the resume. Review mode checks that each
quote is a real substring of the supplied resume, so paraphrasing inside
quotation marks is caught.

## Scoring

The score is deterministic and evidence-based, not a probability of being
hired. Each requirement earns:

| Status | Meaning | Credit |
|---|---|---|
| `MET` | A direct term or exact claim appears in the resume | 1.0 |
| `PARTIAL` | Only adjacent evidence (same tool family, transferable scope) | 0.5 |
| `UNVERIFIED` | Eligibility, language or a soft skill the resume does not state | 0.25 |
| `GAP` | No evidence | 0 |

Weights:

- must-have coverage: 70% when the posting also lists nice-to-haves, otherwise 85%;
- nice-to-have coverage: 15% when present;
- seniority: 10%;
- domain: 5%.

Caps keep the result honest:

- must-have coverage below 50% caps the score at 55;
- a must-have asking for 3+ more years than the resume shows caps it at 50;
- a missing must-have degree, work-authorization or clearance gate caps it at
  55; an unverified eligibility gate caps it at 65;
- a posting with no extractable requirements falls back to keyword overlap and
  caps at 60 with `Confidence: LOW`.

Verdict bands:

| Score | Verdict | Default recommendation |
|---|---|---|
| 75–100 | `STRONG MATCH` | Apply; tailor lightly |
| 60–74 | `VIABLE` | Apply after tailoring the framing, not the facts |
| 45–59 | `STRETCH` | Apply only with evidence outside the resume |
| 0–44 | `NOT YET` | Hold; target a closer role or build the evidence |

An overqualified resume can still score `STRONG MATCH`; the assessment adds a
separate overqualification risk and recommendation rather than hiding it.

## Requirement extraction

The skill reads headings such as `Requirements`, `Must have`, `Qualifications`,
`What you'll need`, `Preferred`, `Nice to have`, `Bonus` and `Desirable`, plus
inline `Requirements: ...` lists. It stops at responsibilities, benefits, about
the company, salary and similar sections.

Structured `extract-job-description` output is handled directly: the
`ROLE:`/`COMPANY:` header is ignored, `MUST-HAVE REQUIREMENTS` and
`NICE-TO-HAVE REQUIREMENTS` are read as requirement sections, comma-separated
requirement lines are split into separate requirements, and `TOOLS MENTIONED`,
`MISSING INFORMATION`, `BENEFITS AND PACKAGE`, `HIRING PROCESS` and
`ABOUT THE COMPANY` are treated as non-requirement sections. That keeps tools
and missing-field notes out of the score.

Raw `PAGE CONTENT (verbatim)` dumps from `extract-job-description` are also read
directly. When structured requirement sections exist, the page dump is skipped
to avoid duplicates. When they do not (prose-only ads and scraped search-results
pages), the skill scans the page dump in free-text mode: neutral headings such
as `About the job` do not end the scan, page metadata lines (`PAGE TAG:`,
`APPLICANTS:`, `JOB POSTER:` and similar) are ignored, leading emoji bullets are
cleaned, and terminal headings (`BENEFITS`, `OTHER JOBS LISTED`,
`SEARCH CONTEXT`, `MISSING INFORMATION`) stop the scan so other listings and
your own saved-search keywords never become requirements. Requirement cues
(`non-negotiable`, `experience`, `background`, `skills`, …) and bonus cues
(`Bonus points`, `Preferred`, …) decide which free-text lines qualify.

When the posting has no usable headings, lines with requirement cues (`must`,
`experience`, `proficiency`, `knowledge of`, `years`, `degree`, `ability to`)
are used and confidence is lowered.

Each requirement is matched in this order:

1. work authorization / clearance → `MET` if the resume states it, otherwise `UNVERIFIED`;
2. English-language level → `UNVERIFIED` unless the resume states it;
3. degree level → a master's or PhD satisfies a bachelor's requirement; a missing degree is a hard gate;
4. known skill and tool terms → direct match, or adjacent group evidence for `PARTIAL`;
5. generic keyword overlap → `MET` at 60%+, `PARTIAL` at 30%+, otherwise `GAP`;
6. stated years → upgrades a pure years requirement when the resume shows enough, and downgrades or fails one when it shows fewer. A compound clause (`10+ years, including 2 with Kubernetes`) is governed by the main threshold.

The known-term taxonomy covers modern AI and platform vocabulary as well as
standard tools: AI-SDLC, MLOps/LLMOps, RAG/retrieval, agentic AI, AI and data
governance, infrastructure as code, reliability, architecture, platform
engineering and strategy, technical leadership, cross-team enablement, and
testing/evaluation. Sibling groups classify transferable evidence as `PARTIAL`
(for example, Terraform is `PARTIAL` when the resume evidences infrastructure as
code), and a missing term inside a mixed requirement is named explicitly in the
`Note:` line (for example, `no evidence for AI-SDLC`).

Soft requirements (communication, stakeholder management, problem solving) that
cannot be proved from a resume line are `UNVERIFIED`, not fake `MET`s.

## Red flags

The posting is scanned for signals such as:

- rockstar/ninja language;
- work-hard/play-hard culture and 24/7 or on-call pressure;
- missing salary bands and commission-only/equity-only pay;
- unlimited leave ambiguity, urgent hiring and contract-to-hire status;
- work authorization, security clearance and degree gates;
- age-coded or native-speaker language;
- vague culture-fit language.

Each flag carries a severity (`HIGH`, `MEDIUM`, `LOW`, `INFO`), a reason and a
question to ask the employer. When nothing matches, the section says
`None detected in the posting text.`

## Application strategy

The strategy is built from the evidence, not from optimism:

- **Lead with** the strongest MET and PARTIAL requirements.
- **Resume edits** are limited to true gaps the candidate may actually have;
  the skill never suggests inventing a tool or metric.
- **Cover letter talking points** quote proven evidence.
- **Questions to ask** come from the red flags and missing fields.
- **Do not** names the gaps that must not be claimed and bans "fast learner",
  "willing to learn" and apology framing.

## Review mode

Pass a completed assessment in `draft` plus the same `resume` and
`jobDescription`. The skill returns:

```
JOB FIT ASSESSMENT REVIEW — APPROVED
```

or

```
JOB FIT ASSESSMENT REVIEW — CHANGES NEEDED (n)
```

Checks:

- the title names the exact role and company from the posting;
- exactly one `Verdict: <label> (<score>/100)` line, with the label matching the score band;
- the score is within 10 points of the deterministic evidence score;
- all six sections are present;
- at least three requirements are mapped with statuses;
- every `Evidence:` quote appears in the resume;
- gaps are disclosed, not replaced by "no gaps" or "100% match";
- every detected red flag is carried over;
- the assessment has enough depth to be actionable.

A fix list follows any failure, then the draft is echoed between
`--- DRAFT START ---` / `--- DRAFT END ---`.

## Language

The assessment follows the language of the resume and posting. It does not run a
British English pass and does not convert spelling or date conventions on its
own. Use `edit-british-english` explicitly if you want EN-GB output.

## Install

Copy the folder into the AnythingLLM skills directory, keeping the folder name
equal to the `hubId`:

```powershell
$dest = "$env:APPDATA\anythingllm-desktop\storage\plugins\agent-skills"
$target = Join-Path $dest "assess-job-fit"
if (Test-Path $target) { Remove-Item -Recurse -Force $target }
Copy-Item -Recurse -Force ".\assess-job-fit" $target
```

Then reload AnythingLLM → **Settings → Agent Skills** → enable **Assess Job Fit**.
`/exit` any open `@agent` chat so the handler hot-loads.

## Test

From the repository root:

```powershell
node ..\tests\skills.test.js
```
