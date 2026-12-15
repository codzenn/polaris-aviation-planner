# DECISIONS

## a. How does my code choose between competing duties?

The choice lives in `chooseBest` in `src/planner.ts`, with the ranking itself in
the small helper `isBetter`.

It does not guess. It builds one timetable per snapshot, keeps only the duties
that are legal against that timetable, and then **enumerates every combination
of at most two duties** — the empty set, every single duty, and every pair. Any
combination that reuses a leg is thrown out. Each surviving combination is
scored on the same tuple:

1. most legs covered,
2. then fewest crews used,
3. then least total waiting time inside the chosen duties,
4. then the smallest duty ids, so the output is stable run to run.

`isBetter` compares those fields in that order and keeps the winner.

Why it finds the best combination: with at most two crews and at most twelve
duties there are only `1 + 12 + (12*11/2) = 79` combinations, so checking them
all is cheap and exhaustive. Because the search is exhaustive rather than
greedy, it cannot miss the optimum under the stated limits — this is not a
heuristic. The one honest caveat is that the brute force is tied to "two crews".
If the crew count were large, `79` would explode and this function is the first
place I would change (e.g. to a DP over the covered-leg set).

## b. A small example of my own where changing one flight time changes the best plan

Three legs and two duties:

| Leg | From | To | Depart | Arrive |
|-----|------|----|--------|--------|
| L1 | A | B | 0 | 20 |
| L2 | B | C | 60 | 80 |
| L3 | B | D | 36 | 56 |

- `P1 = [L1, L2]`
- `P2 = [L1, L3]`

Both duties contain L1, so they **overlap and cannot both be chosen**. Each
covers exactly two legs and uses one crew, so coverage and crew count are tied —
the decision falls to the third rule, least total waiting time.

- `P1` waits `60 - 20 = 40` minutes.
- `P2` waits `36 - 20 = 16` minutes.

**Before:** `P2` waits less, so it wins → **selected `P2`**, uncovered `L2`.

**The change:** one update moves L3 to `depart 65, arrive 85`. `P2` is still
legal (its single turnaround is `65 - 20 = 45 ≥ 15`, and its span is
`85 ≤ 90`), so nothing is rejected — only the arithmetic changes.

- `P2` now waits `65 - 20 = 45` minutes, more than P1's 40.

**After:** the least-waiting rule now favours P1 → **selected `P1`**, uncovered `L3`.

The rule that forces the switch is the least total waiting time tie-break, once
coverage and crew count are equal. This is the change encoded in the test
`written-answer example: changing L3's times flips the chosen duty`.

## c. One design choice considered, and the test that would catch a mistake

**Chosen:** exhaustive enumeration of all singles and pairs of legal duties,
scoring each on the full rule tuple.

**Set aside:** a greedy approach that sorts duties longest-first and takes the
longest legal duty that does not clash, then repeats. It is simpler to read and
it is what many people reach for first, but "longest duty first" is provably
losable: a three-leg duty can consume the legs that two two-leg duties needed,
so greedy secures three legs where the optimum is four. Since coverage is the
first thing the assignment grades, I paid the small extra cost of enumerating
all combinations instead.

**Test that catches a mistake in my approach:** `longest duty first loses
coverage: greedy is not optimal`. Its fixture has a three-leg duty `P1` plus two
two-leg duties `P2` and `P3` that together cover all four legs. The test asserts
that `P1` is *not* selected and that all four legs end up covered. If my
implementation drifted toward greedy, `P1` would be selected and the first
assertion fails; if the exhaustive loop ever forgot to test pairs, only singles
would be considered, `P2`/`P3` could not be combined, and the coverage
assertion fails. Either mistake is caught by that one test.

A second guard worth naming is the boundary trio (`exactly 90 min span ...`,
`a 91 min span is illegal`, `a 14 min turnaround is illegal`), which pins the
off-by-one behaviour of `isDutyLegal` at the exact limits the assignment calls
out.
