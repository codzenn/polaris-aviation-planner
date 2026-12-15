import { AssignmentInput, Leg, Plan, PlanOutput } from "./types";
import { dutyWait, isDutyLegal, legsById } from "./duty";

/** Two crews: each may start anywhere and take at most one duty. */
export const MAX_CREWS = 2;

/**
 * Build one timetable per snapshot: "base" first, then one per update.
 * Updates accumulate, so each snapshot is derived from the previous one.
 */
export function buildSnapshots(input: AssignmentInput): { name: string; legs: Leg[] }[] {
  const snapshots = [{ name: "base", legs: input.legs.map((leg) => ({ ...leg })) }];

  for (const update of input.updates) {
    const next = snapshots[snapshots.length - 1].legs.map((leg) => ({ ...leg }));
    const target = next.find((leg) => leg.id === update.leg);
    if (target) {
      target.depart = update.depart;
      target.arrive = update.arrive;
    }
    snapshots.push({ name: update.name, legs: next });
  }

  return snapshots;
}

interface Candidate {
  selected: string[];
  covered: string[];
  wait: number;
}

/**
 * Pick the best combination of at most MAX_CREWS duties for one snapshot.
 *
 * Preference order:
 *   1. cover the most legs,
 *   2. then use fewer crews,
 *   3. then the least total waiting time inside duties,
 *   4. then the smallest duty ids, so the output is deterministic.
 *
 * With at most 12 duties this enumerates every single and every pair, so it
 * simply cannot miss the best combination.
 */
function chooseBest(legs: Leg[], proposals: Record<string, string[]>, snapshot: string): Plan {
  const byId = legsById(legs);
  const legalDuties = Object.keys(proposals).filter((id) => isDutyLegal(proposals[id], byId));

  let best: Candidate = { selected: [], covered: [], wait: 0 };

  const consider = (combo: string[]): void => {
    const used = new Set<string>();
    let wait = 0;

    for (const id of combo) {
      for (const legId of proposals[id]) {
        if (used.has(legId)) return; // a leg can appear only once
        used.add(legId);
      }
      wait += dutyWait(proposals[id], byId);
    }

    const candidate: Candidate = { selected: combo.slice(), covered: [...used], wait };
    if (isBetter(candidate, best)) best = candidate;
  };

  consider([]);
  for (let i = 0; i < legalDuties.length; i++) {
    consider([legalDuties[i]]);
    for (let j = i + 1; j < legalDuties.length; j++) {
      consider([legalDuties[i], legalDuties[j]]);
    }
  }

  const coveredSet = new Set(best.covered);
  const uncovered = legs.filter((leg) => !coveredSet.has(leg.id)).map((leg) => leg.id);

  return {
    snapshot,
    selected: best.selected,
    uncovered,
    status: uncovered.length === 0 ? "COMPLETE" : "PARTIAL",
  };
}

function isBetter(candidate: Candidate, best: Candidate): boolean {
  if (candidate.covered.length !== best.covered.length) {
    return candidate.covered.length > best.covered.length;
  }
  if (candidate.selected.length !== best.selected.length) {
    return candidate.selected.length < best.selected.length;
  }
  if (candidate.wait !== best.wait) return candidate.wait < best.wait;
  return tieKey(candidate.selected) < tieKey(best.selected);
}

function tieKey(ids: string[]): string {
  return [...ids].sort().join(",");
}

/** Produce the initial plan, then the best plan after each update. */
export function solve(input: AssignmentInput): PlanOutput {
  const plans = buildSnapshots(input).map((snap) => chooseBest(snap.legs, input.proposals, snap.name));
  return { plans };
}
