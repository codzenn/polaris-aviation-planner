import { test } from "node:test";
import { strict as assert } from "node:assert";
import * as fs from "fs";
import * as path from "path";

import { isDutyLegal, legsById } from "../src/duty";
import { buildSnapshots, solve } from "../src/planner";
import { validatePlan } from "../src/validator";
import { AssignmentInput, Plan } from "../src/types";

/** The supplied worked example, read from the repository root. */
function exampleInput(): AssignmentInput {
  const file = path.resolve(__dirname, "..", "..", "Example input.json");
  return JSON.parse(fs.readFileSync(file, "utf8")) as AssignmentInput;
}

// ---------------------------------------------------------------------------
// Exact boundary
// ---------------------------------------------------------------------------

test("boundary: exactly 90 min span with exactly 15 min turnarounds is legal", () => {
  const byId = legsById([
    { id: "A1", origin: "A", destination: "B", depart: 0, arrive: 20 },
    { id: "A2", origin: "B", destination: "C", depart: 35, arrive: 55 },
    { id: "A3", origin: "C", destination: "D", depart: 70, arrive: 90 },
  ]);
  assert.equal(isDutyLegal(["A1", "A2", "A3"], byId), true);
});

test("boundary: a 91 min span is illegal", () => {
  const byId = legsById([
    { id: "B1", origin: "A", destination: "B", depart: 0, arrive: 20 },
    { id: "B2", origin: "B", destination: "C", depart: 35, arrive: 55 },
    { id: "B3", origin: "C", destination: "D", depart: 70, arrive: 91 },
  ]);
  assert.equal(isDutyLegal(["B1", "B2", "B3"], byId), false);
});

test("boundary: a 14 min turnaround is illegal", () => {
  const byId = legsById([
    { id: "C1", origin: "A", destination: "B", depart: 0, arrive: 20 },
    { id: "C2", origin: "B", destination: "C", depart: 34, arrive: 54 },
  ]);
  assert.equal(isDutyLegal(["C1", "C2"], byId), false);
});

// ---------------------------------------------------------------------------
// Longest duty first loses coverage
// ---------------------------------------------------------------------------

test("longest duty first loses coverage: greedy is not optimal", () => {
  const input: AssignmentInput = {
    legs: [
      { id: "L1", origin: "A", destination: "B", depart: 0, arrive: 20 },
      { id: "L2", origin: "B", destination: "C", depart: 35, arrive: 55 },
      { id: "L3", origin: "C", destination: "D", depart: 70, arrive: 85 },
      { id: "L4", origin: "D", destination: "E", depart: 100, arrive: 120 },
    ],
    proposals: {
      P1: ["L1", "L2", "L3"], // the 3-leg duty a greedy "longest first" would take
      P2: ["L1", "L2"], // 2 legs
      P3: ["L3", "L4"], // 2 legs
    },
    updates: [],
  };

  const plan = solve(input).plans[0];

  assert.equal(plan.selected.includes("P1"), false, "the greedy 3-leg duty must be dropped");
  assert.deepEqual(plan.selected.slice().sort(), ["P2", "P3"]);
  assert.equal(plan.uncovered.length, 0);
  assert.equal(plan.status, "COMPLETE");
});

// ---------------------------------------------------------------------------
// Worked example (the changed-time example)
// ---------------------------------------------------------------------------

test("worked example: base covers everything, delay-L3 drops to PARTIAL", () => {
  const input = exampleInput();
  const { plans } = solve(input);
  assert.equal(plans.length, 1 + input.updates.length);

  assert.equal(plans[0].snapshot, "base");
  assert.deepEqual(plans[0].selected.slice().sort(), ["P1", "P4"]);
  assert.deepEqual(plans[0].uncovered, []);
  assert.equal(plans[0].status, "COMPLETE");

  assert.equal(plans[1].snapshot, "delay-L3");
  assert.deepEqual(plans[1].selected.slice().sort(), ["P2", "P4"]);
  assert.deepEqual(plans[1].uncovered, ["L3"]);
  assert.equal(plans[1].status, "PARTIAL");
});

// ---------------------------------------------------------------------------
// Written-answer example: a time change flips the least-waiting tie-break
// ---------------------------------------------------------------------------

test("written-answer example: changing L3's times flips the chosen duty", () => {
  const input: AssignmentInput = {
    legs: [
      { id: "L1", origin: "A", destination: "B", depart: 0, arrive: 20 },
      { id: "L2", origin: "B", destination: "C", depart: 60, arrive: 80 },
      { id: "L3", origin: "B", destination: "D", depart: 36, arrive: 56 },
    ],
    proposals: {
      P1: ["L1", "L2"], // waits 40 minutes
      P2: ["L1", "L3"], // waits 16 minutes, then 45 minutes after the change
    },
    updates: [{ name: "delay-L3", leg: "L3", depart: 65, arrive: 85 }],
  };

  const { plans } = solve(input);

  // Before: P2 waits less, so it wins the coverage/crew tie-break.
  assert.deepEqual(plans[0].selected, ["P2"]);
  assert.deepEqual(plans[0].uncovered, ["L2"]);

  // After: P2 now waits more than P1, so the least-waiting rule picks P1.
  assert.deepEqual(plans[1].selected, ["P1"]);
  assert.deepEqual(plans[1].uncovered, ["L3"]);
});

// ---------------------------------------------------------------------------
// A plan that becomes invalid after an update
// ---------------------------------------------------------------------------

test("a base plan becomes invalid once L3 is delayed", () => {
  const input = exampleInput();
  const snapshots = buildSnapshots(input);
  const basePlan = solve(input).plans[0];

  assert.equal(validatePlan(basePlan, snapshots[0].legs, input.proposals).valid, true);

  // P1 spanned exactly 90 minutes; the delay pushes it over the limit.
  const stale = validatePlan(basePlan, snapshots[1].legs, input.proposals);
  assert.equal(stale.valid, false);
  assert.ok(stale.errors.some((error) => error.includes("P1")));
});

// ---------------------------------------------------------------------------
// The validator catches reporting and feasibility mistakes
// ---------------------------------------------------------------------------

test("validator rejects too many crews and shared legs", () => {
  const input = exampleInput();
  const legs = buildSnapshots(input)[0].legs;

  const bad: Plan = {
    snapshot: "base",
    selected: ["P1", "P2", "P3", "P4"],
    uncovered: [],
    status: "COMPLETE",
  };

  const result = validatePlan(bad, legs, input.proposals);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes("crews")));
  assert.ok(result.errors.some((error) => error.includes("more than one duty")));
});

test("validator rejects a wrong uncovered list and status", () => {
  const input = exampleInput();
  const legs = buildSnapshots(input)[0].legs;

  const plan: Plan = { snapshot: "base", selected: ["P1", "P4"], uncovered: ["L3"], status: "PARTIAL" };

  const result = validatePlan(plan, legs, input.proposals);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes("uncovered")));
  assert.ok(result.errors.some((error) => error.includes("status")));
});

// ---------------------------------------------------------------------------
// Every returned plan validates against its own snapshot
// ---------------------------------------------------------------------------

test("every returned plan validates against its snapshot", () => {
  const input = exampleInput();
  const { plans } = solve(input);
  const snapshots = buildSnapshots(input);

  plans.forEach((plan, i) => {
    const result = validatePlan(plan, snapshots[i].legs, input.proposals);
    assert.equal(result.valid, true, `snapshot ${plan.snapshot}: ${result.errors.join("; ")}`);
  });
});
