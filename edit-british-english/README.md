# Edit British English — AnythingLLM Agent Skill

An **explicit, opt-in** language pass for business writing. It converts text to
British English and leaves the meaning, structure, claims and numbers exactly as
they were. It never runs automatically and no other skill calls it on its own.
Inspired by
[jezweb/claude-skills — uk-business-english](https://github.com/jezweb/claude-skills/blob/main/plugins/writing/skills/uk-business-english/SKILL.md),
packaged as a self-contained AnythingLLM skill.

The target voice is a competent British professional: polite, measured, direct.
Not a caricature, not an American startup, and not someone who just discovered
the word "whilst".

## What it changes

| Area | Examples |
|---|---|
| Spelling (EN-GB) | organise, colour, centre, defence, travelling, catalogue, grey, analyse |
| Vocabulary | `CV` not `resume` (noun); `mobile` not `cell phone`; `postcode` not `zip code`; `holiday` not `vacation`; `get in touch` not `reach out` |
| Dates | `15 January 2026`, never `January 15, 2026` |
| Sign-offs | `Yours sincerely,` (named reader), `Yours faithfully,` (unnamed), `Kind regards,` (email) |
| Tone | Understated; deletes `awesome`, `amazing`, `game-changing`, `super excited` |
| Forced Britishisms | Removes `whilst` overuse, `cheerio`, `blimey`, `old chap`, `I dare say` |

## What it protects

- **Every number** — amounts, percentages, durations, headcounts and dates are
  preserved exactly; no currency conversion (a British pass on a `$` figure
  keeps the `$`).
- **Proper nouns** — brands, products, people, job titles and institutions.
- **Code and technical text** — code spans and fences, URLs, emails, file paths,
  commands and API names. A CSS `color` or a software `program` is not prose.
- **Structure** — heading order, bullet order, tables, links and overall length.
- **Meaning** — no claims, examples or details are added or removed.

## Context traps, flagged not guessed

Some words are correct in one British sense and wrong in another, so the skill
never blind-replaces them:

| Word | Rule |
|---|---|
| program / programme | `programme` for a plan; `program` for software |
| licence / license | noun `licence`; verb `license` |
| practice / practise | noun `practice`; verb `practise` |
| cheque / check | payment is `cheque`; verify is `check` |
| metre / meter | unit is `metre`; device is `meter` |
| enquiry / inquiry | general question is `enquiry`; formal investigation is `inquiry` |
| dialogue / dialog | conversation is `dialogue`; software dialog box stays `dialog` |
| tyre / tire | wheel is `tyre`; fatigue is `tire` |
| biscuit / cookie | food is `biscuit`; web cookie stays `cookie` |
| attorney / solicitor | US `attorney` ≈ UK `solicitor` or `barrister`; use the correct role, never a blind swap |

The brief lists these as "verify in context"; review mode marks them `WARN`,
not `FAIL`, because only the author knows the intended sense. The exception is a
plan/schedule `program` (for example `training program`): that is a hard `FAIL`
because the intended sense is clear.

## Two modes

### Generate (no `draft`)

Validates the text, scans it for US spellings, vocabulary, date formats,
salutations, sign-offs, idioms and forced Britishisms, then returns a brief.
The agent LLM outputs:

- **Part A — British English text** — the full converted text, structure intact.
- **Part B — Changes** — a compact `Before | After | Why` table, max 10 rows.
  `No changes needed.` when the text is already British.

`documentType` (`email`, `cv`, `cover-letter`, `general`) only adjusts
sign-off and date guidance. It never changes the content rules.

### Review (`draft` present)

Deterministic checks of a converted draft against the original:

| Check | What it proves |
|---|---|
| US spellings | none remain in prose (code and URLs excluded; capitalised hits are a `WARN` for a proper-noun check) |
| US vocabulary | none remain |
| Context-dependent words | listed for a human decision |
| Date format | no `Month Day, Year` remains |
| Quote style | double-quoted prose is flagged for single quotes |
| Numbers preserved | nothing added, lost or changed — including units, currency and repeated figures |
| Currency unchanged | the original symbol/code survives, with the same count |
| American business idioms | `leverage`, `deep dive`, `bandwidth` flagged |
| Salutation | `To Whom It May Concern` fails; `Dear Sir/Madam` warns |
| Sign-off | US `Sincerely` fails outside email and warns in email; a sign-off in a CV fails; `Best`/`Warm regards` warn |
| Forced Britishisms | none added |
| Tone | hyperbole and superlatives flagged |

Returns `BRITISH ENGLISH REVIEW — APPROVED` or
`BRITISH ENGLISH REVIEW — CHANGES NEEDED (n)` plus an ordered fix list and the
draft.

## Files

| File | Purpose |
|---|---|
| `plugin.json` | Manifest. `hubId` **must** equal the folder name (`edit-british-english`). |
| `handler.js` | Entrypoint: `runtime.handler(args)`, always returns a string. |
| `README.md` | This file. Not loaded by AnythingLLM. |

No `common.js`, no dependencies, no build step.

## Install

```powershell
$dest = "$env:APPDATA\anythingllm-desktop\storage\plugins\agent-skills"
$target = Join-Path $dest "edit-british-english"
if (Test-Path $target) { Remove-Item -Recurse -Force $target }
Copy-Item -Recurse -Force .\edit-british-english $target
```

Reload AnythingLLM → **Settings → Agent Skills** → enable **Edit British English**.

## Usage

Convert:

```
@agent use edit-british-english to convert this client email to British English.
Keep every fact and number unchanged.

<paste email>
```

Review:

```
@agent use edit-british-english to review this converted cover letter.
Original: <paste original>
Draft: <paste converted letter>
```

### Parameters (3)

| Param | Required | Description |
|---|---|---|
| `text` | yes | The text to convert; also the source for review. |
| `draft` | no | A converted draft. Present → review mode. |
| `documentType` | no | `email`, `cv`, `cover-letter` or `general`. Guidance only. |

No tone, region, dialect-strength or spelling-style knobs. The output is
consistently EN-GB.

## Scope

This skill is deliberately limited to language. It does not rewrite arguments,
shorten documents, tailor a CV to a job or write a cover letter. Pair it with
`write-cover-letter` when the content itself needs work.

## Troubleshooting

- **`INPUT NEEDED`** — `text` is empty or still a placeholder like `<paste text here>`.
- **Review flags a US spelling inside code** — masking covers fenced blocks and
  inline code. If a term sits in plain prose but is a product name, keep it and
  treat the flag as a false positive.
- **Review flags `Sincerely`** — in British letters use `Yours sincerely,` when
  the reader is named and `Yours faithfully,` when not. For email, use
  `Kind regards,`.
- **Skill not listed** — confirm `plugins\agent-skills\edit-british-english\plugin.json`
  exists, `hubId` matches, `active`/`imported` are true, then reload.

## Local test

```powershell
node ..\tests\skills.test.js
```
