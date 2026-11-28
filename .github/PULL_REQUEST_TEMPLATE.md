## What changed?

<!-- Summarize the user-visible or developer-workflow change. -->

## Validation

- [ ] `npm run check`
- [ ] `npm test`
- [ ] Relevant integration or smoke checks
- [ ] Documentation updated when behavior or safety boundaries changed

## Safety review

- [ ] No device token, runtime state, backup, or personal data is included.
- [ ] Virtual paths, request limits, authentication, and protected files remain enforced.
- [ ] No arbitrary host shell, unrestricted Android filesystem access, browser-side secret, or automatic plugin execution was added.

## Notes for reviewers

<!-- Mention migration, compatibility, rollout, or follow-up work. -->
