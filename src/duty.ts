import { Leg } from "./types";

/** Minimum minutes between arrival of one leg and departure of the next. */
export const MIN_TURNAROUND = 15;
/** Maximum minutes from first departure to final arrival of a duty. */
export const MAX_DUTY_SPAN = 90;

/** Index the legs of a timetable by their id. */
export function legsById(legs: Leg[]): Map<string, Leg> {
  return new Map(legs.map((leg) => [leg.id, leg]));
}

/**
 * Is this duty legal against the given timetable?
 *
 * A duty is a sequence of 1-3 legs flown by one crew. It is legal when:
 *   - every leg id is known,
 *   - consecutive legs meet at the same station with at least 15 minutes
 *     between arrival and the next departure,
 *   - the span from first departure to final arrival (waits included) is at
 *     most 90 minutes. This also applies to a single leg.
 */
export function isDutyLegal(dutyLegIds: string[], byId: Map<string, Leg>): boolean {
  if (dutyLegIds.length < 1 || dutyLegIds.length > 3) return false;

  const duty: Leg[] = [];
  for (const id of dutyLegIds) {
    const leg = byId.get(id);
    if (!leg) return false;
    duty.push(leg);
  }

  for (let i = 1; i < duty.length; i++) {
    if (duty[i].origin !== duty[i - 1].destination) return false;
    if (duty[i].depart - duty[i - 1].arrive < MIN_TURNAROUND) return false;
  }

  const span = duty[duty.length - 1].arrive - duty[0].depart;
  return span <= MAX_DUTY_SPAN;
}

/** Total waiting time between consecutive legs of a duty (0 for a single leg). */
export function dutyWait(dutyLegIds: string[], byId: Map<string, Leg>): number {
  let wait = 0;
  for (let i = 1; i < dutyLegIds.length; i++) {
    wait += byId.get(dutyLegIds[i])!.depart - byId.get(dutyLegIds[i - 1])!.arrive;
  }
  return wait;
}
