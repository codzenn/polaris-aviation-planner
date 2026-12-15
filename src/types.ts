/** A leg is one flight from an origin station to a destination station. */
export interface Leg {
  id: string;
  origin: string;
  destination: string;
  /** Minutes from midnight. */
  depart: number;
  /** Minutes from midnight. */
  arrive: number;
}

/** A single timetable change: replaces a leg's departure and arrival times. */
export interface Update {
  name: string;
  leg: string;
  depart: number;
  arrive: number;
}

/** Everything the program reads. */
export interface AssignmentInput {
  legs: Leg[];
  /** Duty id -> ordered list of 1-3 leg ids. */
  proposals: Record<string, string[]>;
  updates: Update[];
}

export type PlanStatus = "COMPLETE" | "PARTIAL";

/** One entry of the output. */
export interface Plan {
  snapshot: string;
  selected: string[];
  uncovered: string[];
  status: PlanStatus;
}

export interface PlanOutput {
  plans: Plan[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}
