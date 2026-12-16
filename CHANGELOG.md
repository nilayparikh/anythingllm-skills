# Changelog

All notable changes to these skills are recorded here. Versions are per skill
because AnythingLLM installs each skill folder independently.

## `extract-job-description` 1.3.0 · `assess-job-fit` 1.4.0 - 2026-12-16

### Changed - `extract-job-description` 1.3.0

- The extractor is now a complete page scrape instead of a filtered JD. Every
  visible page line is retained verbatim in `PAGE CONTENT (verbatim)`,
  including other job cards on search-results pages, applicant counts,
  recruiter metadata and company notes. Structured heading sections for the
  focused job are still added above it as a reading aid when the page states
  them; when it does not, only `PAGE CONTENT` and `TOOLS MENTIONED` are emitted
  (no merged role summary).
- Removed the generated `MISSING INFORMATION` section. The skill no longer
  judges what is missing; unstated header fields are marked `Not stated` and
  the page text reaches the next prompt unchanged.
- Added `PAGE TYPE` (`Single job page` or
  `Multiple job listings / search results (N card signals)`) and job-card
  detection. `TOOLS MENTIONED` is scoped to the focused job so other search
  cards and the user's saved-search keywords are not indexed as job tools.
- Extraction review replaces "Missing fields" and "Missing fields completeness"
  with "Page content" and "Listing coverage"; "Core sections" accepts complete
  `PAGE CONTENT`. `PAGE CONTENT` is capped at 2,000 lines and the notes say so
  when capped.
- `NEXT STEP` points to `assess-job-fit` and then `write-cover-letter`.

### Changed - `assess-job-fit` 1.4.0

- Reads raw `PAGE CONTENT (verbatim)` dumps from `extract-job-description`.
  Structured requirement sections still take priority; when none exist
  (prose-only ads, scraped search-results pages), the page dump is scanned in
  free-text mode.
- Neutral headings such as `About the job` no longer stop the requirement scan
  inside a page dump; terminal headings (`BENEFITS`, `OTHER JOBS LISTED`,
  `SEARCH CONTEXT`, `MISSING INFORMATION`) still do. Page metadata lines
  (`PAGE TAG:`, `APPLICANTS:`, `JOB POSTER:`) and other job listings are
  ignored. Leading emoji bullets are cleaned, and `Bonus points`-style lines
  route to nice-to-have even inside a must-have list.
- Added `non-negotiable` and colloquial list intros (`The kind of person I'm
  after`) as requirement signals, and a stricter free-text cue set for page
  dumps so prose such as "I'm working with a UK data company" is not treated as
  a requirement.

## `assess-job-fit` 1.3.0 · `write-cover-letter` 6.0.0 — 2026-12-16

### Changed — fixed pipeline

- The workflow is now `extract-job-description → assess-job-fit →
  write-cover-letter`: always run `assess-job-fit` first and pass its full
  output to `write-cover-letter` as `assessment`.
- `write-cover-letter` client-prompt mode requires `assessment` and treats its
  `# Requirement Map` as the single authoritative requirement map. Missing,
  short or unparsable assessments return
  `COVER LETTER SKILL - ASSESSMENT NEEDED` with the exact `assess-job-fit →
  write-cover-letter` call instructions; nothing is generated or reviewed.
- The Resume × JD cross-section in client-prompt mode is now derived from the
  assessment: `MET → DIRECT`, `PARTIAL → ADJACENT`, `GAP → GAP`,
  `UNVERIFIED → UNVERIFIED`, with the exact `Evidence:` quotes and `Note:`
  details (adjacent evidence with sibling, missing terms, year notes). The
  cross-section header names `assess-job-fit` as its source; the full assessment
  is embedded verbatim as the authoritative reference.
- The prompt-mode requirement extractor and local reclassification are removed
  from `write-cover-letter`; the skill now owns only what `assess-job-fit` does
  not produce: prompt contract parsing, placeholder resolution, contact footer
  resolution, JD priorities mapped to resume evidence, prompt claims audit and
  prompt-specific review. Review recomputes the assessment-derived map and
  requires `assessment`.
- Removed the redundant `cross-section-resume-jd` skill (folder and all
  references) and the `crossSection` parameter from `write-cover-letter`.
  Parameter count is now 7: `resume`, `jobDescription`, `prompt`, `assessment`,
  `draft`, `clarifications`, `candidateName`.
- Default (no-prompt) mode is unchanged; `assessment` remains optional there.

### Added — `assess-job-fit` 1.3.0

- Extended the skill taxonomy with modern AI/platform terms: AI-SDLC,
  MLOps/LLMOps, RAG/retrieval, agentic AI, AI governance, data governance,
  infrastructure as code, reliability, architecture, platform engineering,
  platform strategy, technical leadership, cross-team enablement and
  testing/evaluation. Terraform now classifies as `PARTIAL` via the
  Infrastructure as Code sibling, and a missing term inside a mixed requirement
  (such as AI-SDLC) is named explicitly.

### Changed — repository

- Root README, skill READMEs, `package.json`, `SECURITY.md`, `CONTRIBUTING.md`
  and tests updated for four skills. Test fixtures remain synthetic.

## `cross-section-resume-jd` 1.0.0 · `write-cover-letter` 5.0.0 — 2026-12-16

### Added — `cross-section-resume-jd`

- New self-contained skill that cross-sections candidate context (resume) with
  role context (job description) and an optional client prompt.
- Deterministic requirement matrix mapping each JD requirement to exact resume
  quotes with `DIRECT` / `ADJACENT` / `GAP` / `UNVERIFIED` statuses and a
  bridge instruction for the letter.
- Comma- or `and`-separated requirement lists split into individual rows when
  both sides are recognised skills; mixed rows remain `ADJACENT` with direct,
  adjacent and missing parts named. Gap terms and only-adjacent tools both go on
  the do-not-claim list.
- JD priority / responsibility cross-section for role-understanding paragraphs.
- Runtime client-prompt contract parsing: word range, salutation alternatives,
  sign-off, headings in order, candidate name and contact footer resolved from
  the resume. Nothing about a prompt is hardcoded.
- Placeholder resolution: every `[...]` block classified as `RESOLVED`,
  `INSTRUCTION`, `OPTIONAL MISSING` or `NEEDS CLARIFICATION`; unresolved values
  are never guessed.
- Prompt claims audit: verifiable first-person prompt sentences checked against
  resume/clarification keywords and marked `SUPPORTED` or `NOT EVIDENCED`.
- Review mode (`draft` + same sources): exact quote fidelity, requirement
  coverage, status honesty (no GAP → DIRECT upgrades), required sections,
  prompt sections, unresolved placeholders, claims audit and contract carry-over.

### Added — `write-cover-letter` 5.0.0

- New `prompt` parameter for runtime client instructions/templates and new
  `crossSection` parameter for handoff from `cross-section-resume-jd`.
- Client-prompt mode: the client prompt controls format, structure, tone,
  salutation, headings, template blocks, contact footer and word range; the
  resume, JD and clarifications control every fact. Default rules (420-560
  words, `Dear Hiring Team,` only, five fixed moves, mandatory gap section) do
  not apply in this mode and the clarification gate is bypassed.
- Prompt-specific brief includes the verbatim prompt envelope, parsed prompt
  contract, precedence rules, an explicit visible Resume × JD cross-section
  (computed internally when `crossSection` is omitted), placeholder resolution,
  unsupported-claim instructions, hard rules, self-check and a prompt-mode DOCX
  spec (skipped when the prompt explicitly asks for plain text/email/JSON).
- Prompt-specific review (`draft` + `prompt`): prompt word range, resolved
  salutation, sign-off, signature, required headings in order, no residual
  `[...]` placeholders, resolved contact footer, no invented contact details,
  unsupported prompt claim misuse (five-word shingles), cross-section alignment,
  gap/adjacent honesty, tool grounding (no tool or acronym absent from resume,
  JD and clarifications), clichés, company-directed speculation, apologetic
  language, zero-fabrication numbers, structure and readability.
- Source-level regression tests assert no client prompt text, candidate name,
  location, heading or sample word range is hardcoded in either handler; a
  second, different prompt produces a different contract with no leakage.

### Changed — repository

- Root README, skill READMEs, `package.json` check script, `SECURITY.md` and
  tests updated for five skills. Test fixtures remain synthetic.

## `write-cover-letter` 4.0.0 — 2026-12-14

### Added

- Clarification gate before drafting: a generation call without `clarifications`
  now returns `COVER LETTER SKILL - CLARIFICATION NEEDED` with numbered
  questions for the user instead of a brief. Questions cover gaps
  (`[GAP]`/`[UNVERIFIED]` from the assessment, or a lightweight JD-vs-resume
  scan when no assessment is supplied), partial matches, the concrete plan to
  close each gap, missing company/role/sign-off name, and — when no gap is
  detected — the thinnest area and plan.
- New `clarifications` parameter. Its answers are authoritative
  candidate-supplied facts in the brief, are listed under a dedicated
  `CLARIFICATIONS` envelope, and are accepted by the zero-fabrication review
  check alongside resume numbers.
- Explicit "no plan" handling: when the clarifications say there is no current
  plan, review accepts a gap named without a plan instead of forcing an
  invented one.
- `assess-job-fit`-style term taxonomy and JD requirement scan in the handler
  for deterministic gap/partial questions without an assessment.

### Changed

- The letter now starts directly with `Dear Hiring Team,`. The contact block,
  two-line address block, headline, date and named/function salutations are
  removed from the brief, the DOCX spec and the review; the opening check fails
  any header before the salutation and any salutation other than
  `Dear Hiring Team,`.
- Gap plans are never invented. The brief uses only the plan supplied in
  `clarifications`; unanswered questions are not filled in with guesses.
- Sign-off uses `candidateName`, the `CANDIDATE_NAME` setup fallback or the
  name supplied in clarifications; if none is available it is asked as a
  clarification question.
- Removed the now-unused `candidateEmail`, `candidatePhone`, `linkedinUrl` and
  `githubUrl` parameters and their setup args. Parameter count is now 6.
- `plugin.json`, `README.md` and tests updated for the clarification flow and
  the new opening/sign-off format.

## Initial public check-in — 2026-12-14

### Added

- Four self-contained AnythingLLM agent skills:
  - `extract-job-description` 1.2.0
  - `assess-job-fit` 1.2.0
  - `write-cover-letter` 3.2.0
  - `edit-british-english` 1.3.0
- Verb-first skill names: `extract-job-description` (formerly Scrape Job
  Description) and `edit-british-english` (formerly British English). The other
  two names were already action-oriented and are unchanged.
- Deterministic review mode for every skill.
- A dependency-free local test suite (`tests/skills.test.js`) with regression
  coverage for the failure modes fixed below.
- Repository scaffolding: MIT license, contributing guide, security policy,
  editor/git attributes, test script and GitHub Actions workflow.

### Fixed — `edit-british-english`

- Number preservation now keys on value, unit, currency and occurrence. Catches
  `2m → 2bn`, `2,400,000 → 2,500,000`, deleted or changed years, `40% → 40`,
  glued currency codes (`GBP5000 → GBP9000`) and duplicated/missing figures.
- Currency comparison now includes symbols, ISO codes, words and counts.
- Salutations accept comma-less forms; `Sincerely yours` and more closings are
  recognised; sign-off detection is limited to the document tail.
- `24/7` is treated as UK-neutral; `garbage collection` and similar technical
  phrases are protected.
- Capitalised US spellings are a `WARN` for proper-noun review; lowercase and
  all-caps hits remain hard failures.
- Generated `-ize/-ization/-izer/-yze` variants close dictionary gaps.
- Code fences (unclosed, nested, 4-backtick), `www.` URLs and POSIX paths are
  masked; an unclosed fence cannot leak code into the prose checks.
- A plan/schedule `program` is a hard failure; software `program` is kept.
- Markdown links are no longer mistaken for placeholders; object/blank drafts
  return `INPUT NEEDED`; pasted delimiter lines are neutralised.

### Fixed — `write-cover-letter`

- `yearsExperience` uses the end year; ended ranges no longer inflate a career.
- Zero-fabrication includes units, currency words/codes and years; large bare
  numbers are checked; computed career years are allowed; contact details are
  masked. A review without a resume fails.
- Profile URLs are percent-encoded, GitHub organisation pages are rejected and
  bare handles are accepted.
- Assessment parsing accepts bullet/table maps; alignment requires the
  distinctive requirement terms and blocks approval when a supplied gap is
  unaddressed.
- Direct-match bullets are no longer reclassified by words in their body.
- Gap plans require a first-person plan; `no gap between` is not a no-gap claim;
  a trailing `P.S.` no longer becomes the signature.
- Address placeholders fail; structure word budgets fit 420–560 words; the
  banned-phrase list matches the review.

### Fixed — `assess-job-fit`

- Resume years come from the experience section only, with merged intervals;
  education/certification years do not inflate the total and a single open range
  counts to today.
- Required years uses the main threshold; sufficient years upgrades a pure years
  requirement; compound clauses no longer use the smallest number.
- Eligibility recognises `authorized/eligible to work` and `right to work`; an
  employer named `Visa Inc` no longer satisfies work authorisation; a master's
  or PhD satisfies a bachelor's requirement.
- Unknown seniority is `Not stated` / `UNVERIFIED`, not `Intern`.
- Missing must-have degree, work-authorisation or clearance gates cap the score
  at 55; unverified eligibility caps at 65.
- Review compares claimed statuses with the computed map; unmapped lines and
  inverted `[MET]` claims fail. Duplicate verdicts fail. Identity matching is
  case-insensitive. Evidence quotes are escaped and still verified.
- Funding amounts are not salaries; HTML headings are stripped; must-haves
  survive the 30-requirement cap.

### Fixed — `extract-job-description`

- SSRF guard: loopback, RFC 1918, link-local, CGNAT, multicast/reserved IPs and
  internal hostnames are refused; URL credentials are rejected; every redirect
  hop is revalidated.
- Fetch bodies are capped at 8 MB; status and content type are checked before
  reading; pasted text is capped at 2 MB.
- Real HTML with `class="job-description"` is accepted; form-wrapped pages are
  no longer erased; meta content with apostrophes is parsed correctly.
- Multiple JSON-LD `JobPosting` blocks are scored against the visible title;
  ambiguous pages fall back to visible text.
- City/job-board/company parsing, prose locations, negated remote, `Package:` vs
  salary, ISO date normalisation, 2-character bullets and legal/EEO sections are
  fixed.
- Review correctness checks now block: reworded lines, missing-field
  inaccuracies, shifted dates, truncated role titles and currency swaps.
  Missing-field completeness is verified; unknown all-caps subheadings do not
  reset sections; non-English pastes are not fetch failures; prose words such as
  “Ready to Go”, “RAG status” and “Excel at” are not tools.
- Manifest example fixed and `setup_args` added; README severities and test path
  corrected.
