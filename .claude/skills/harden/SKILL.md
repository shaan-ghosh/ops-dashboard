---
name: harden
description: Harden request handling for a ticket by running the auditor, fixer and verifier agents in order. Takes a ticket path, e.g. /harden docs/tickets/TODO-232.md.
argument-hint: <ticket path>
---

# Harden

Run the three project agents (`.claude/agents/`) in strict order against the ticket
given as the argument. Each step needs the previous step's output, so never run
them in parallel.

## Preconditions

- The argument is a path to an existing ticket file. If it is missing or the file
  does not exist, stop and ask.
- You are at the repository root.
- Read `CLAUDE.md` and the ticket first. If CLAUDE.md says the behaviour is
  intentionally left alone for this ticket, the user invoking `/harden` counts as
  being prompted; say so in one line and continue.

## Steps

1. **auditor**: pass the ticket path. Wait for it to finish. It reports one row per
   entry point, a table, and the tests that document the current behaviour.
2. **fixer**: pass the ticket path and the auditor's findings in full (entry points,
   current bad-input behaviour, tests that will need changing). Production code only.
3. **verifier**: pass the ticket path and the fixer's change report in full (files,
   new behaviour, status codes, error messages, tests that must be rewritten).
   Before briefing it, read the baselines from
   `.claude/skills/release-check/SKILL.md` and give those exact numbers. Never use
   remembered or guessed counts.
4. Run `/release-check` yourself and report its result.

## Constraints

- Wait for each agent's completion notification before starting the next one.
- The verifier rewrites tests that documented the old behaviour. It never deletes
  them, and never edits production code.
- If an agent reports a failure or a conflicting number, stop and report it; do not
  paper over it.
- Do not commit or open a PR.

## Output

After each agent finishes, give its summary in under 10 lines. At the end, add:

- the `/release-check` block
- anything not done (for example a manual restart-and-`curl` check the ticket asks for)
- any project doc that is now out of date (for example a CLAUDE.md line about the ticket)
