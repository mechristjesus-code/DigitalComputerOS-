# OpenClaw pairing challenge lifecycle

## Status

This change adds a local pairing-challenge lifecycle only. It does not implement
OpenClaw's native pairing protocol, deliver codes, establish a transport
session, or persist trusted devices.

## Controls

- Challenge secret uses 192 bits of cryptographic randomness.
- Challenge expires after 2 minutes by default; allowed lifetime is 15 seconds
  to 5 minutes.
- Maximum 5 attempts by default; configurable ceiling is 10.
- Challenge binds to the owner ID and a validated device ID.
- Successful verification consumes the challenge; subsequent use is rejected.
- Failed attempts are counted; exhausted and expired challenges are removed.
- In-memory reference store is bounded to 256 pending challenges.
- Comparison uses constant-time digest comparison.

## Trust boundary

The caller must obtain the owner object from trusted server-side session
authorization. Never trust a client-supplied `role` or `ownerId`.

The reference store is process-local and is not suitable for multi-process or
production use. A durable implementation must provide atomic attempt updates,
expiry checks, and one-time consumption. The challenge code must be delivered
through a separately authenticated owner-controlled channel; do not log it.

A successful result reports `authenticated: false`, `paired: false`, and
`executionAuthorized: false`. It is only proof that a code matched one
challenge. It does not authorize OpenClaw actions.

## Tests

Run `node --test test/openclaw-pairing-challenge.test.mjs` or the full
repository test suite.
