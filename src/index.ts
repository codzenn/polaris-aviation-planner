import * as fs from "fs";
import { AssignmentInput } from "./types";
import { buildSnapshots, solve } from "./planner";
import { validatePlan } from "./validator";

function main(): void {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: node dist/src/index.js <input.json>");
    process.exit(1);
  }

  const input = JSON.parse(fs.readFileSync(file, "utf8")) as AssignmentInput;

  const { plans } = solve(input);
  const snapshots = buildSnapshots(input);

  // Validate each result against its own snapshot before returning it.
  for (let i = 0; i < plans.length; i++) {
    const result = validatePlan(plans[i], snapshots[i].legs, input.proposals);
    if (!result.valid) {
      console.error(`Validation failed for snapshot "${plans[i].snapshot}":`);
      for (const error of result.errors) console.error(`  - ${error}`);
      process.exit(2);
    }
  }

  console.log(JSON.stringify({ plans }, null, 2));
}

main();
