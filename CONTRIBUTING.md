# Contributing

Thanks for improving these skills. They are deliberately small and
dependency-free so that any one skill folder can be copied into AnythingLLM on
its own.

## Ground rules

1. **Keep each skill self-contained.** A skill folder contains exactly
   `handler.js`, `plugin.json` and `README.md`. Do not add a shared
   `common.js`, a package dependency or a build step; AnythingLLM imports a
   skill by copying that folder alone.
2. **Return a string from every path.** The handler must never throw out of
   `runtime.handler`. Wrap the body in `try/catch` and return a readable error.
3. **Do not invent facts.** A missing resume line, JD field, number, date or
   currency is a gap or `Not stated`, never a guess.
4. **Every skill has a review mode.** If you add a generation path, add a
   deterministic `draft` review path and a regression test.
5. **No telemetry and no hidden network calls.** Only
   `extract-job-description` may fetch, and only the URL supplied by the user.

## Change checklist

- [ ] Update `handler.js`.
- [ ] Update the skill's `README.md`.
- [ ] Bump `version` in the skill's `plugin.json` (semver minor for behaviour,
      patch for docs only).
- [ ] Add or update a regression test in `tests/skills.test.js`.
- [ ] Run `npm test` (or `node tests/skills.test.js`) and confirm all five
      skills pass.
- [ ] Run `npm run check` to syntax-check every handler.
- [ ] Update the root `README.md` and `CHANGELOG.md` when behaviour changes.

## Skill contract

- Folder name must equal `hubId` in `plugin.json`.
- `plugin.json` uses `schema: "skill-1.0.0"`, `active: true`,
  `imported: true`, and `entrypoint { file: "handler.js", params }`.
- Every declared parameter needs a `description` and a `type`.
- Examples must parse as JSON and may only use declared parameters.
- `setup_args` is `{}` unless the skill genuinely needs persistent values.
- `handler.js` exports `runtime.handler` and reads arguments as a single object.

## Style

- Two-space indentation; double quotes in JavaScript; semicolons.
- Prefer small named functions over long inline blocks.
- Bound every regex that scans user text (use `{0,N}` or a line-based scan) and
  cap long inputs before parsing.
- Escape user values before echoing them into a prompt envelope.
- Keep user-facing messages plain and actionable; start them with the skill
  name and a status such as `INPUT NEEDED`, `FETCH NEEDED`, `SOURCE NEEDED` or
  `ERROR`.

## Tests

The suite uses only Node built-ins:

```powershell
npm test
```

It mocks the AnythingLLM runtime and `fetch()`, so it never touches the network.
Add a case for every bug fix. A test should fail on the old code and pass on the
new code; avoid assertions that only check that a string exists when the
behaviour matters.

## Commits

Use a short imperative subject, for example:

```text
edit-british-english: catch unit and occurrence changes
extract-job-description: reject private redirect targets
```

Keep the first commit focused; the repository is ready for a remote and a
GitHub Actions test run.
