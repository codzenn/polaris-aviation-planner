# Polaris Aviation - Plan a day with two crews

A small TypeScript/Node command-line planner for the take-home assignment.

Given a day's **legs** (flights), a set of proposed **duties** (1–3 legs each)
and a list of **updates** (time changes), it:

1. checks each duty against the current timetable,
2. picks the best combination for **two crews**,
3. replans after each update (changes accumulate),
4. validates every result with a separately callable validator before printing it.

## Requirements

- Node.js 18 or newer (uses the built-in `node:test` runner).

## Install

```bash
npm install
```

## Run the planner on a JSON file

```bash
npm run planner -- "Example input.json"
```

This prints the result JSON to stdout. The command validates each plan first and
exits with a non-zero code if a plan is invalid. You can also call the compiled
entry point directly:

```bash
node dist/src/index.js "Example input.json"
```

## Run the tests

```bash
npm test
```

`npm test` compiles with `tsc` and then runs the `node:test` suite. The suite
covers an exact 90/15-minute boundary, a case where choosing the longest duty
first loses coverage, a plan that becomes invalid after an update, the
changed-time worked example, and the validator's own checks.

## Output

One entry for `base`, then one per update in input order:

```json
{"plans": [
  {"snapshot": "base", "selected": ["P1","P4"], "uncovered": [], "status": "COMPLETE"},
  {"snapshot": "delay-L3", "selected": ["P2","P4"], "uncovered": ["L3"], "status": "PARTIAL"}
]}
```

## Rules implemented

- **Duty legality** — consecutive legs must meet at the same station with at
  least 15 minutes between arrival and the next departure; the span from first
  departure to final arrival (waits included) must be at most 90 minutes. This
  also applies to a single leg.
- **Best combination** — a leg can appear only once. Prefer the most legs
  covered, then fewer crews, then the least total waiting time inside duties.
  Remaining ties are broken by duty id so the output is deterministic.
- **Replanning** — updates are applied in order and accumulate; a duty that was
  legal can become unusable.
- **Validator** — checks the snapshot label, duty ids, the crew limit, shared
  legs, duty legality, the uncovered list and the status. It checks feasibility
  and reporting only; a legal plan passes even if a better one exists.

## Project layout

```
src/
  types.ts      data shapes
  duty.ts       duty legality and waiting time
  planner.ts    snapshots, best-combination search, solve()
  validator.ts  validatePlan()
  index.ts      command-line entry point
test/
  planner.test.ts
```

## Notes

- Inputs are tiny (≤10 legs, ≤12 duties, ≤5 updates), so the planner brute-forces
  every single duty and every pair of duties. It cannot miss the best combination.
