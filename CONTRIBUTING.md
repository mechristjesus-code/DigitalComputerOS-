# Contributing

## Start quickly

Use GitHub Codespaces with the repository dev container, or use Node.js 20+ locally:

```sh
npm install --ignore-scripts --no-audit --no-fund
npm run check
npm test
npm start
```

The dashboard binds to `127.0.0.1:3000` by default. Keep runtime data under the ignored `data/` directory. The simulator does not control the host shell or arbitrary Android files.

## Pull requests

Keep changes focused. Add tests for new behavior and update the relevant documentation. Run `npm run check` and `npm test` before opening a pull request. Dependabot and Copilot-generated changes still require human review; this repository does not automatically merge dependency or agent pull requests.

Never include a device token, session token, live state file, private backup, runtime log, or personal data in an issue, pull request, artifact, or screenshot.
