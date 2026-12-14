# Changelog

All notable changes to these skills are recorded here. Versions are per skill
because AnythingLLM installs each skill folder independently.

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
