# Extract Job Description — AnythingLLM Agent Skill

Fetches a job page — or accepts the page text you paste — and returns a
**complete plain-text dump of the page** for application workflows. The output
is designed to be passed straight into `assess-job-fit` and then
`write-cover-letter`.

The rule is simple: **scrape everything the page shows into chat context, and
invent nothing**. Every visible page line is retained verbatim under
`PAGE CONTENT (verbatim)`, including other job cards on a search-results page,
applicant counts, company notes and recruiter metadata. The skill does not
generate a "missing information" section and does not judge what is missing:
unstated header fields are simply marked `Not stated` and the raw page text is
there for the next prompt to use. Requirements keep the page's exact wording;
the skill never paraphrases, upgrades a title, guesses a salary or converts a
currency.

## What it produces

Inside a pair of plain-text markers:

```
--- JD START ---
ROLE: Senior Staff AI Engineer
COMPANY: Talent Agency
LOCATION: United Kingdom
WORK MODE: Remote
EMPLOYMENT TYPE: Full-time
SENIORITY: Not stated
SALARY: £120,000 - £150,000 + equity
POSTED: 3 weeks ago
CLOSES: Not stated
SOURCE: https://example.com/jobs/search-results/?currentJobId=123
PAGE TYPE: Multiple job listings / search results (34 card signals)

KEY RESPONSIBILITIES
- ...

MUST-HAVE REQUIREMENTS
- ...

NICE-TO-HAVE REQUIREMENTS
- ...

TOOLS MENTIONED
- Java
- AWS

PAGE CONTENT (verbatim)
- SOURCE
- Page title: Jobs | Example
- URL: https://example.com/jobs/search-results/?currentJobId=123
- ...every visible line on the page, including other job cards...
- Senior Engineer | Other Co | London (Hybrid) | 120K GBP/yr | Easy Apply | Posted 1 week ago
--- JD END ---
```

Everything between the markers is the JD. The short header above the block and
the `EXTRACTION NOTES` below it are for the agent, not for the cover letter.

| Part | What it contains |
|---|---|
| Header fields | Role, employer, location, remote/hybrid/on-site, employment type, seniority, salary, posted date, closing date, source, and `PAGE TYPE`. |
| Role summary | The page's own summary or opening paragraph (structured pages only). |
| Responsibilities | Duties, `what you'll do`, `the role`, `day to day`. |
| Must-have requirements | `requirements`, `what we're looking for`, `qualifications`, `who you are`, `essential`. |
| Nice-to-have requirements | `preferred`, `desirable`, `bonus`, `nice to have`. |
| Skills and technologies | A dedicated `tech stack`, `tools` or `skills` section, verbatim. |
| Tools mentioned | A derived index of named technologies found in the focused job page (Kubernetes, Terraform, Python, SQL, Kafka, Azure…). Labels are a reading aid, not page wording. On search-results pages, other cards and your own saved-search keywords are excluded. |
| Benefits and package | `what we offer`, `benefits`, `package`, `perks`. |
| Hiring process | `interview process`, `next steps`, `how to apply`. |
| About the company / team | `about us`, `who we are`, `about the team`. |
| Page content (verbatim) | Every visible page line, in page order, including other listings, applicant counts, company notes and metadata. Nothing is summarised or dropped. |
| Page type | `Single job page` or `Multiple job listings / search results (N card signals)`. |

`PAGE TYPE` uses job-card signals (flags such as `Easy Apply`, `Verified job`,
applicants, relative posting ages, or pipe-delimited listing rows) to label
search-results pages. It is a reading aid; the full page text is always
retained.

## Extraction order

1. **JobPosting JSON-LD.** If the page publishes schema.org `JobPosting` data,
   its `title`, `hiringOrganization`, `jobLocation`, `jobLocationType`,
   `employmentType`, `datePosted`, `validThrough`, `baseSalary` and
   `description` are read first. This is the most reliable source and is common
   on Greenhouse, Lever, Workday and company career sites.
2. **Page metadata.** `og:title`, `og:site_name`, `<title>` and `<h1>` fill gaps
   in the role and company.
3. **Visible page text.** `<script>`, `<style>`, `<head>`, navigation, headers,
   footers, cookie banners, `Apply`/`Save`/`Share` chrome and job-board boilerplate
   are removed. **Every remaining line is kept verbatim in `PAGE CONTENT`.**
   Lines that match their own headings are additionally grouped into the
   structured sections above as a reading aid.
4. **Explicit fields.** `Location:`, `Salary:`, `Job type:`, `Posted:`,
   `Closing date:` and similar labelled lines become header fields; their
   values still reach the next prompt through the header.
5. **Nothing else.** No domain-name guess, no "probably remote", no salary
   estimate, no seniority upgrade, no invented employer, no generated
   missing-information list.

If the page has no standard responsibilities/requirements headings (for example
a prose-only ad or a scraped search-results page), the skill returns the
complete page under `PAGE CONTENT (verbatim)` with no possibly-misleading
structured summary. `assess-job-fit` reads that page dump directly. Lines beyond
2,000 are capped, and the extraction notes say so when that happens.

## Two modes

### Extract — no `draft`

Supply a `url`, a `pageText`, or both:

```
@agent use extract-job-description on https://example.com/jobs/senior-platform-architect
```

```
@agent use extract-job-description on this pasted job page.

<paste the full visible page text or HTML>
```

If you attached the job page in chat, pass the attachment's visible text or HTML
as `pageText`; if you have the link, pass `url`. Both paths produce the same
fixed-shape block.

The handler tries `fetch()` with a 15-second timeout and a normal browser user
agent. If the page returns a login wall, a JavaScript-only shell, a CAPTCHA or a
block page, it returns:

```
JOB DESCRIPTION SKILL - FETCH NEEDED: ...
```

and tells you to open the page in a browser, copy the visible page text and call
again with `pageText`. It never fills the gap with a guess.

### Review — `draft` present

```
@agent use extract-job-description to review this structured JD against the page.

Draft:
<paste the structured JD>

Page:
<paste the page text or HTML>
```

If the draft contains a `SOURCE:` URL, the skill can fetch that URL when no
`pageText` or `url` is supplied.

| Check | What it proves |
|---|---|
| Role | `ROLE` is present and matches the page's title wording. A promotion (`Engineer` → `Staff Engineer`) or a downgrade/shortening (`Senior Platform Architect` → `Platform Architect`) fails. |
| Company | `COMPANY` is the page's employer, not a guess or a job board. |
| Location | `LOCATION` appears in the page, or is a stated work mode. |
| Source | `SOURCE` is the page actually scraped. |
| Core sections | Complete `PAGE CONTENT` is retained, or responsibilities + must-haves are present. |
| Page content | `PAGE CONTENT (verbatim)` (or a legacy full-JD section) exists and has lines. |
| Listing coverage | On a search-results page, every job-card signal counted in `PAGE TYPE` is still present. |
| Content fidelity | Every structured line appears in the source. Exact punctuation/line-break clean-up passes; paraphrasing or invented lines fail. |
| Numbers and dates | Every number, unit and year appears in the source; no rounded metrics. |
| Dates | Posted/closing dates trace to the source, in the same wording or ISO value. |
| Currency | No currency symbol or code that the source does not use. |
| Missing fields accuracy | A field marked `Not stated` is not actually present in the source; a mismatch fails. |
| Tools accuracy | Every `TOOLS MENTIONED` label traces to the page. |

Returns `JOB DESCRIPTION REVIEW — APPROVED` or
`JOB DESCRIPTION REVIEW — CHANGES NEEDED (n)`, an ordered fix list, and the
draft under review.

## Use with `assess-job-fit` and `write-cover-letter`

```
@agent use extract-job-description on https://example.com/jobs/123
```

Then copy only the block between `--- JD START ---` and `--- JD END ---`:

```
@agent use assess-job-fit on this JD and my resume.
Resume: <paste resume>
Job description:
<paste the JD block>
```

Pass the assessment output to the letter skill:

```
@agent use write-cover-letter for this role. Resume: <paste resume>.

Job description:
<paste the JD block>

Fit assessment:
<paste the assess-job-fit output>
```

The JD's exact role title, company and location feed the two-line address block;
the must-haves and nice-to-haves feed the MATCH / PARTIAL / GAP map. On
search-results pages, `assess-job-fit` scans the focused job inside
`PAGE CONTENT`, ignores page metadata and other listings, and keeps every
extracted requirement traceable to the raw page text.

## Parameters (3)

| Param | Required | Description |
|---|---|---|
| `url` | one of `url` / `pageText` | Job page URL. Fetched with a 15-second timeout. |
| `pageText` | one of `url` / `pageText` | Full visible page text or raw HTML. Use when the URL is blocked or JavaScript-rendered. |
| `draft` | no | A structured JD to review against `pageText` or `url`; switches to review mode. |

There is no `format`, `language` or `seniority` setting. The output shape is
fixed so downstream skills and prompts can rely on it.

## Install

```powershell
$dest = "$env:APPDATA\anythingllm-desktop\storage\plugins\agent-skills"
$target = Join-Path $dest "extract-job-description"
if (Test-Path $target) { Remove-Item -Recurse -Force $target }
Copy-Item -Recurse -Force .\extract-job-description $target
```

On updates, copy only `handler.js` and `README.md`; AnythingLLM stores saved
setup values inside the installed `plugin.json`. This skill has no setup
arguments.

Reload AnythingLLM → **Settings → Agent Skills** → enable **Extract Job
Description**. `/exit` any open `@agent` chat so the new handler hot-loads.

## Files

| File | Purpose |
|---|---|
| `plugin.json` | Manifest. `hubId` **must** equal the folder name (`extract-job-description`). |
| `handler.js` | Entrypoint: `runtime.handler(args)`, always returns a string. |
| `README.md` | This file. Not loaded by AnythingLLM. |

No `common.js`, no dependencies, no build step.

## Troubleshooting

- **`INPUT NEEDED`** — no URL or page text was supplied, or the text is still a
  placeholder such as `<paste page text here>`.
- **`FETCH NEEDED`** — the site blocked the request, timed out, returned a
  login/JavaScript shell, returned too little job text, or was larger than 8 MB.
  Open the page in a browser, copy the visible page text and call again with
  `pageText`.
- **`INPUT NEEDED` (private address)** — the skill refuses loopback, RFC 1918,
  link-local, CGNAT and internal hostnames on every redirect hop. Use a public
  URL or paste the page text.
- **`SOURCE NEEDED`** — review mode has a draft but no page to check it against.
  Supply `url` or `pageText`; the draft is not approved without a source.
- **Company is `Not stated`** — the page did not name the employer in its
  metadata, title or visible text. Keep it flagged and verify manually; do not
  infer it from the domain.
- **Review flags a line as reworded** — restore the exact sentence from the page.
  The review tolerates punctuation and line-break clean-up, not paraphrasing.
- **Review flags a number or date** — copy the exact value from the page. Never
  round, rescale, convert a currency or invent a closing date.
- **Review flags listing coverage** — the draft dropped row(s) from
  `PAGE CONTENT` on a search-results page. Restore the full page dump.
- **PDF job descriptions** — the handler fetches HTML/text, not PDFs. Open the
  PDF, copy the text and pass it as `pageText`.
- **Non-English page** — content is preserved in the page's language. The skill
  does not translate or convert spelling.

## Local test

```powershell
node ..\tests\skills.test.js
```

The suite mocks the AnythingLLM runtime and `fetch()`, and checks JSON-LD
extraction, plain-text extraction, section grouping, field extraction, exact
wording, complete page retention, search-results detection and listing
coverage, fetch guards, review approval and the fabricated-content failure path
(invented role/company, lines, numbers, dates, currency and tools).
