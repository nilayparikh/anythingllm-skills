# Security policy

## Supported versions

The latest version of each skill is supported. Older copies installed in
AnythingLLM are not patched in place; copy the new `handler.js` and `README.md`
into the installed skill folder.

| Skill | Supported |
|---|---|
| assess-job-fit | 1.2.x |
| cross-section-resume-jd | 1.0.x |
| edit-british-english | 1.3.x |
| extract-job-description | 1.2.x |
| write-cover-letter | 5.0.x |

## Reporting a vulnerability

Please do not open a public issue for a security problem. Use the repository's
private security advisory feature (GitHub → **Security** → **Advisories** →
**Report a vulnerability**) or contact the maintainers through the repository
profile. Include:

- the skill and version;
- the input that triggers the issue;
- the observed behaviour and the expected behaviour;
- whether the issue requires a malicious job page, a malicious draft or only a
  local configuration.

You will get an acknowledgement as soon as possible. Please allow time for a fix
before public disclosure.

## Scope

- `extract-job-description` fetches an HTTP(S) URL. The handler refuses
  loopback, RFC 1918, link-local, CGNAT, multicast/reserved IPs and obvious
  internal hostnames, rejects URL credentials, and re-validates every redirect
  hop. Response bodies are capped at 8 MB.
- The guard is hostname-based. A public hostname that resolves to a private IP
  (DNS rebinding) is a residual risk. Run the skill in an environment with
  network egress filtering when that matters.
- Pasted page text, resumes, JDs, client prompts, drafts and assessment text
  are untrusted input. Delimiter lines (`RESUME`, `JOB DESCRIPTION`, `PROMPT`,
  `CROSS-SECTION`, `ASSESSMENT`, `CLARIFICATIONS`, `DRAFT`) are neutralised and
  review output is bounded, but no prompt-injection defence is absolute; keep
  the agent's tool permissions scoped. A client prompt controls format, not
  facts: claims not supported by the resume or clarifications are flagged.
- The skills do not collect telemetry, write files or send resume/JD content
  anywhere except the job-page fetch. AnythingLLM itself may log agent activity
  according to your settings.
- Do not include real resumes, contact details, API keys or private job URLs in
  bug reports, fixtures or test data. The checked-in tests use synthetic data.

## Out of scope

- AnythingLLM platform vulnerabilities; report those to the AnythingLLM
  project.
- The quality of an LLM-generated letter or assessment when the user has
  disabled the review step.
- A user deliberately pasting a private URL as `pageText` (no fetch is made in
  that path).
