import { Leg, Plan, ValidationResult } from "./types";
import { isDutyLegal, legsById } from "./duty";
import { MAX_CREWS } from "./planner";

/**
 * Check a proposed plan against its current timetable.
 *
 * Callable on its own, independent of the planner. It checks feasibility and
 * reporting only - a legal plan passes even if a better one exists.
 *
 * It verifies:
 *   - the snapshot label is present,
 *   - every selected duty id is known and not repeated,
 *   - the crew limit is respected,
 *   - no leg is used by more than one duty,
 *   - every selected duty is legal against this timetable,
 *   - the uncovered list is exactly the omitted legs, each once,
 *   - the status matches the uncovered list.
 */
export function validatePlan(
  plan: Plan,
  legs: Leg[],
  proposals: Record<string, string[]>,
  maxCrews: number = MAX_CREWS,
): ValidationResult {
  const errors: string[] = [];
  const byId = legsById(legs);

  if (typeof plan.snapshot !== "string" || plan.snapshot.length === 0) {
    errors.push("snapshot label must be a non-empty string");
  }

  if (!Array.isArray(plan.selected)) {
    errors.push("selected must be an array");
  }
  const selected = Array.isArray(plan.selected) ? plan.selected : [];

  if (selected.length > maxCrews) {
    errors.push(`selected uses ${selected.length} duties, more than ${maxCrews} crews`);
  }

  const seenDuty = new Set<string>();
  const covered = new Set<string>();
  for (const id of selected) {
    if (!Object.prototype.hasOwnProperty.call(proposals, id)) {
      errors.push(`unknown duty id: ${id}`);
      continue;
    }
    if (seenDuty.has(id)) errors.push(`duplicate duty id: ${id}`);
    seenDuty.add(id);

    if (!isDutyLegal(proposals[id], byId)) {
      errors.push(`illegal duty against this timetable: ${id}`);
    }
    for (const legId of proposals[id]) {
      if (covered.has(legId)) errors.push(`leg used by more than one duty: ${legId}`);
      covered.add(legId);
    }
  }

  const allLegIds = legs.map((leg) => leg.id);
  const expectedUncovered = allLegIds.filter((id) => !covered.has(id));

  if (!Array.isArray(plan.uncovered)) {
    errors.push("uncovered must be an array");
  }
  const uncovered = Array.isArray(plan.uncovered) ? plan.uncovered : [];
  const uncoveredSet = new Set(uncovered);
  if (uncoveredSet.size !== uncovered.length) {
    errors.push("uncovered lists a leg more than once");
  }

  for (const id of expectedUncovered) {
    if (!uncoveredSet.has(id)) errors.push(`uncovered is missing leg: ${id}`);
  }
  for (const id of uncovered) {
    if (!covered.has(id) && !allLegIds.includes(id)) {
      errors.push(`uncovered contains an unknown leg: ${id}`);
    } else if (covered.has(id)) {
      errors.push(`uncovered contains a covered leg: ${id}`);
    }
  }

  const expectedStatus = expectedUncovered.length === 0 ? "COMPLETE" : "PARTIAL";
  if (plan.status !== expectedStatus) {
    errors.push(`status should be ${expectedStatus} but is ${plan.status}`);
  }

  return { valid: errors.length === 0, errors };
}
