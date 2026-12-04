export const ADAPTIVE_CAPABILITIES = {
  N: "Number structure",
  Q: "Quantitative modeling",
  C: "Constraints and deduction",
  E: "Systematic counting and cases",
  B: "Bounds, guarantees, extremum, and impossibility",
  P: "Repeated change, position, and periodic state",
  G: "Spatial measurement and structure",
} as const;

export type AdaptiveCapability = keyof typeof ADAPTIVE_CAPABILITIES;

export type AdaptiveContentEntry = Readonly<{
  primary: AdaptiveCapability;
  secondary?: AdaptiveCapability;
  method: string;
}>;

// These are training interpretations of the catalog, keyed by stable content ID.
export const ADAPTIVE_CONTENT = {
  "coinciding-seats": {
    primary: "N",
    secondary: "E",
    method:
      "Find the common-multiple interval and count its terms through the last seat.",
  },
  "guaranteed-sock-pair": {
    primary: "B",
    method:
      "Cap a draw without a pair at one intact sock per color plus all damaged socks, and exhibit a draw attaining that cap.",
  },
  "table-impossible-sums": {
    primary: "B",
    secondary: "C",
    method:
      "Use equality in both column lower bounds, force four fives into three columns, and construct the other offered sums.",
  },
  "brothers-ages-products": {
    primary: "B",
    secondary: "N",
    method:
      "Use the minimum product of distinct ages to fix the youngest, then test factor pairs after a year.",
  },
  "parrots-guaranteed-colors": {
    primary: "B",
    secondary: "Q",
    method:
      "Bound the two complementary color groups, account for the twice-counted green group, and exhibit an attaining allocation.",
  },
  "pages-without-digit-one": {
    primary: "E",
    secondary: "N",
    method:
      "Count disjoint place-value blocks and accumulate the ranks to the requested position.",
  },
  "granddaughters-first": {
    primary: "C",
    method:
      "Eliminate impossible first arrivals using precedence and the explicit exclusion.",
  },
  "cutout-area-ratio": {
    primary: "G",
    secondary: "Q",
    method: "Square the side-length scale and subtract the removed area.",
  },
  "domino-placements": {
    primary: "E",
    secondary: "G",
    method:
      "Split placements by orientation, count starts within each row or column, and solve the combined count.",
  },
  "truck-car-same-arrival": {
    primary: "Q",
    method:
      "Compare travel over the same time interval and use the gain per interval to close the head start.",
  },
  "knights-all-or-none": {
    primary: "C",
    method:
      "Split on the truth of the shared proposition and infer the role of every speaker.",
  },
  "boastful-fisherman-streak": {
    primary: "B",
    secondary: "C",
    method:
      "Chain strict inequalities at two lags to rule out the longer streak, and exhibit a streak attaining the bound.",
  },
  "largest-valid-eight-digit": {
    primary: "N",
    secondary: "B",
    method:
      "Choose the lexicographically greatest feasible digits using divisibility by 20 and distinctness within consecutive triples, then verify the completed number.",
  },
  "three-numbers-digit-sums": {
    primary: "C",
    secondary: "N",
    method:
      "Use digit-length and digit-membership constraints to determine which numbers contribute to each sum.",
  },
  "mountain-plain-flights": {
    primary: "Q",
    method:
      "Count route endpoints by region, with two for an internal route and one for a mixed route.",
  },
  "exact-coin-payments": {
    primary: "E",
    method:
      "Split by the number of highest-denomination coins and enumerate the lower denomination before filling the unique remainder.",
  },
  "odd-neighbor-sugar-cubes": {
    primary: "G",
    secondary: "E",
    method:
      "Classify cube positions by exposed faces, then count the classes with odd face-neighbor counts.",
  },
  "last-student-friends": {
    primary: "C",
    secondary: "P",
    method:
      "Peel off universal and isolated triples, tracking the degree shift until one student remains.",
  },
  "lineup-six-hooligans": {
    primary: "C",
    secondary: "P",
    method:
      "Propagate forced liar and truth-teller roles outward from the known central position.",
  },
  "two-true-journalists": {
    primary: "C",
    secondary: "E",
    method:
      "Split the options by interval membership and parity, then check the exact number of true claims.",
  },
  "neighbor-comparison-codes": {
    primary: "C",
    method:
      "Translate comparison codes to inequalities, reject conflicting neighbors, and construct witnesses for the feasible options.",
  },
  "five-piles-stones": {
    primary: "Q",
    method:
      "Express all piles using one base quantity and solve from the stated difference.",
  },
  "untouched-matchstick-figures": {
    primary: "B",
    method:
      "Give opposing strategies that attain the same bound, charging forced new figures to earlier moves.",
  },
  "mountain-numbers-over-77777": {
    primary: "E",
    secondary: "N",
    method:
      "Force the leading digits from the threshold and strict rise, then choose two distinct trailing digits for the strict descent, allowing repeats across the two sides.",
  },
  "nonadjacent-row-seating": {
    primary: "B",
    method:
      "Bound each row by disjoint adjacent pairs and any leftover seat, then attain the sum of the row bounds.",
  },
  "eighteen-piece-pie-cuts": {
    primary: "G",
    secondary: "N",
    method:
      "Model edge-to-edge cuts as a grid, enumerate the factor pairs for the piece count, and minimize the cuts.",
  },
  "multiples-prefix-count": {
    primary: "N",
    secondary: "E",
    method:
      "Invert each exact multiple count to an interval of endpoints and intersect the intervals.",
  },
  "rabbit-carrot-shortfall": {
    primary: "Q",
    method:
      "Scale both rates to the same population and subtract the two totals.",
  },
  "grade-average-fives": {
    primary: "Q",
    secondary: "P",
    method:
      "Measure the deficit against four points per grade and track the fixed reduction per new grade.",
  },
  "magic-forest-coin-difference": {
    primary: "Q",
    method:
      "Use one coin per tree as a baseline, balancing empty and three-coin trees before counting the remaining surplus.",
  },
  "four-houses-distance-cases": {
    primary: "E",
    secondary: "G",
    method:
      "Use line reversal to reduce possible point orders, solve each viable signed-distance case, and check feasibility.",
  },
  "ivanov-older-brother-count": {
    primary: "C",
    secondary: "B",
    method:
      "Use the oldest boy as a pivot, bound the number of true statements, and exhibit the feasible age orders.",
  },
  "cube-red-face-sums": {
    primary: "G",
    secondary: "Q",
    method:
      "Exclude opposite red faces using the distinct sums and count each face twice across the red neighborhoods.",
  },
  "chocolate-promotion-price": {
    primary: "Q",
    method:
      "Separate the promotional and regular subtotals, then divide the regular subtotal by its item count.",
  },
  "school-lesson-teacher-count": {
    primary: "Q",
    method:
      "Convert pupil attendances to lessons and then lessons to teachers using their daily load.",
  },
  "soldier-figures-guarantee": {
    primary: "B",
    secondary: "Q",
    method:
      "Remove three swordsmen in the worst case, combine the integer bounds, and verify both conditions.",
  },
  "apple-harvest-assignments": {
    primary: "C",
    secondary: "N",
    method:
      "Combine order, exclusive allocation, and divisibility by three to force each assignment.",
  },
  "liar-council-maximum": {
    primary: "B",
    secondary: "C",
    method:
      "Negate the liar claims, bound the minimum lead consistent with all claims, and construct the extremal population.",
  },
  "central-coin-column": {
    primary: "Q",
    secondary: "G",
    method:
      "Account for multiplicities in four overlapping corner squares to recover the center and the middle-column total.",
  },
  "five-fridays-calendar": {
    primary: "P",
    secondary: "E",
    method:
      "Use the weekly interval and the month length to exhaust possible first Fridays, then locate the target date.",
  },
  "circular-table-seat-count": {
    primary: "G",
    secondary: "P",
    method:
      "Translate equal chords to opposite equal cyclic offsets and solve the table size.",
  },
  "balanced-six-groups": {
    primary: "C",
    secondary: "E",
    method:
      "Force the two unspecified group sizes to the alternatives and rule out the mixed case.",
  },
  "winter-day-number": {
    primary: "P",
    method:
      "Accumulate the lengths of complete months and convert the winter day number to a February date.",
  },
  "false-box-labels": {
    primary: "C",
    method:
      "Negate each label and use exclusivity to place the remaining item.",
  },
  "pirate-coin-redistribution": {
    primary: "Q",
    method:
      "Use the conserved total and one known quarter share to determine the equalized amount.",
  },
  "crow-wire-positions": {
    primary: "C",
    secondary: "E",
    method:
      "Bound distances on the finite line, enumerate positions for each ratio, and intersect the candidates.",
  },
  "maximum-grid-neighbor-sum": {
    primary: "B",
    secondary: "G",
    method:
      "Weight each grid number by neighbor degree, bound the middle-column contribution, and construct an optimal path.",
  },
  "six-position-colorings": {
    primary: "E",
    method:
      "Place the two distinguished colors in order and fill the remaining positions.",
  },
  "rectangle-knight-count": {
    primary: "G",
    secondary: "Q",
    method:
      "Compare nested rectangular populations to recover the two grid dimensions.",
  },
  "bicycle-lock-code": {
    primary: "C",
    method:
      "Track digit membership and exact position separately and apply the clue intersections.",
  },
  "five-lamp-pattern": {
    primary: "P",
    method:
      "Cancel the overlap of consecutive equal-count windows to derive the period.",
  },
  "cut-paper-triangle-count": {
    primary: "G",
    secondary: "E",
    method:
      "Count the cuttable squares and multiply by the four pieces formed by intersecting diagonals.",
  },
  "reversed-number-tens-digit": {
    primary: "N",
    method:
      "Use borrowing or the place-value difference to find the tens digit of the reversal difference.",
  },
  "colored-clay-piece-count": {
    primary: "P",
    secondary: "Q",
    method:
      "Track each color through the two changes before summing the pieces.",
  },
  "square-border-tile-count": {
    primary: "G",
    method:
      "Correct the twice-counted corners when recovering the side length from the border.",
  },
  "constant-scale-error": {
    primary: "Q",
    method:
      "Cancel true masses across separate and joint readings to isolate the fixed bias.",
  },
  "rabbit-middle-cage": {
    primary: "C",
    secondary: "Q",
    method:
      "Subtract the nested neighborhoods and use positivity to determine which neighbor counts are possible.",
  },
  "alternating-queue-swaps": {
    primary: "P",
    secondary: "E",
    method:
      "Count initially reversed boy–girl pairs, one per swap, to show order independence.",
  },
  "corridor-single-layer": {
    primary: "G",
    method:
      "Represent each painted part as an interval and total the portions covered exactly once.",
  },
  "diamond-emerald-balance": {
    primary: "Q",
    method:
      "Cancel one emerald on both sides and divide the remaining equality into three equal shares.",
  },
  "original-two-frames": {
    primary: "G",
    secondary: "E",
    method:
      "Count exactly-one coverage by rows or subtract the overlap twice from the sum of the two frame sizes.",
  },
  "original-notched-sheet": {
    primary: "G",
    method:
      "Subtract disjoint rectangular cutouts or partition the remaining sheet into bands.",
  },
  "original-path-via-k": {
    primary: "E",
    secondary: "G",
    method:
      "Encode monotone paths as step orders, split at the required vertex, and multiply the start and constrained finish counts.",
  },
  "original-linked-code": {
    primary: "Q",
    secondary: "C",
    method:
      "Express the linked digits in the ratio 1:2:3, determine the shared unit, and verify the constraints.",
  },
  "original-signal-flags": {
    primary: "E",
    method:
      "Split by the white flag’s position, enumerate alternating runs, and use reflection for symmetric cases.",
  },
  "original-two-color-pairs": {
    primary: "B",
    secondary: "Q",
    method:
      "Cap a failing draw at one repeated color at full capacity and one token of each other color, then construct the failing draw.",
  },
  "original-box-totals": {
    primary: "Q",
    method:
      "Count every box twice across pair totals and subtract the complementary pair from the total.",
  },
  "original-fourteen-cards": {
    primary: "E",
    secondary: "B",
    method:
      "Order the triple, bound the minimum card, and enumerate complementary pairs in disjoint cases.",
  },
  "original-bead-badges": {
    primary: "B",
    secondary: "Q",
    method:
      "Use a total-cost upper bound, rule out equality with the blue cap, and exhibit both feasible witnesses.",
  },
  "treasure-around-table": {
    primary: "C",
    secondary: "E",
    method:
      "Force a truthful neighboring pair, eliminate inconsistent roles, and exhibit a feasible arrangement.",
  },
  "marked-rectangle-cell": {
    primary: "C",
    secondary: "G",
    method: "Use prime area to force strips and exclude marked cells.",
  },
  "street-crossing-coverage": {
    primary: "C",
    secondary: "B",
    method:
      "Use the three disjoint streets to exhaust the posts, then test their intersections.",
  },
  "square-columns-perimeter": {
    primary: "G",
    secondary: "Q",
    method:
      "Use the smallest side unit and the area of a four-by-seven arrangement to recover the scale and perimeter.",
  },
  "raised-cell-tilings": {
    primary: "G",
    secondary: "C",
    method:
      "Force tetrominoes at the protrusion, analyze the remainder, and give explicit covers.",
  },
  "two-outlines-rectangle-area": {
    primary: "G",
    secondary: "Q",
    method:
      "Subtract twice the shared edges and solve the resulting boundary equations.",
  },
  "three-candy-box-balances": {
    primary: "Q",
    method: "Measure each type’s deficit against a common baseline.",
  },
  "fruit-weight-order": {
    primary: "C",
    secondary: "Q",
    method: "Combine transitive weight comparisons with the known joint mass.",
  },
  "dance-attendance": {
    primary: "Q",
    method:
      "Restore the excluded student and express the difference as one equal group.",
  },
  "hidden-double-topping": {
    primary: "B",
    secondary: "C",
    method:
      "Cover each feasible hidden cell and give a witness at every candidate position.",
  },
  "family-age-order": {
    primary: "C",
    method: "Use the strict age chain and mutual exclusion to force the order.",
  },
  "cube-opposite-sums": {
    primary: "E",
    secondary: "C",
    method:
      "Force the five-and-six pair, anchor the smallest entry, and enumerate its possible partners.",
  },
  "four-animal-shares": {
    primary: "Q",
    method: "Subtract cumulative increments to expose equal shares.",
  },
  "cap-swap-cycle": {
    primary: "P",
    method:
      "Compose the morning and evening swaps and reduce the repeat count modulo three.",
  },
  "robot-two-distances": {
    primary: "G",
    secondary: "E",
    method:
      "Use coordinate differences, enumerate the first distance shell, and filter by the second distance.",
  },
  "four-numbers-ten-threes": {
    primary: "N",
    secondary: "E",
    method: "Count exact digit occurrences, including the changes at a carry.",
  },
  "knights-divisor-count": {
    primary: "N",
    secondary: "C",
    method:
      "Translate the truth assignments into divisor conditions and solve the fixed point for their count.",
  },
  "stepped-outline-perimeter": {
    primary: "G",
    method:
      "Combine total rise and fall with the monotone horizontal projection.",
  },
  "quest-teammate-matching": {
    primary: "C",
    method:
      "Process the constrained oldest girls first and apply one-to-one partner exclusions.",
  },
  "tower-visible-bricks": {
    primary: "G",
    secondary: "Q",
    method:
      "Add perpendicular views to get an orientation-independent contribution per floor.",
  },
  "equal-triangle-digit-products": {
    primary: "N",
    secondary: "B",
    method:
      "Rule out zero, cancel shared positive factors, bound products to allowed digits, and exhaust the swaps.",
  },
  "filled-cookie-weight-ratio": {
    primary: "Q",
    method:
      "Convert the mass ratio into a count ratio using individual weights.",
  },
  "houses-at-equal-intervals": {
    primary: "C",
    secondary: "E",
    method:
      "Use the distance ratio to bound positions, then apply reflection and eliminate collisions and impossible endpoints.",
  },
  "alternating-pool-tile-layers": {
    primary: "P",
    secondary: "G",
    method:
      "Derive the odd-sized L-shaped layers and pair consecutive layers of opposite colors.",
  },
  "football-line-elimination": {
    primary: "P",
    method:
      "Simulate simultaneous local-minimum removals and recompute neighbors after each round.",
  },
  "gym-outfit-colors": {
    primary: "C",
    method: "Propagate fixed binary colors along difference constraints.",
  },
  "gel-pen-price-ratio": {
    primary: "Q",
    method: "Compose price ratios for equal-size purchases.",
  },
  "restore-grid-row-sums": {
    primary: "C",
    method:
      "Propagate uniquely missing values in the row and column totals and check the number inventory.",
  },
  "seven-line-number-puzzle": {
    primary: "C",
    secondary: "B",
    method:
      "Use the maximum triple to force the three largest entries, rule out six by positivity, then propagate.",
  },
  "five-lines-missing-number": {
    primary: "N",
    secondary: "B",
    method:
      "Count each entry twice across equal line sums, use divisibility to narrow omissions, then rule out one and construct the other.",
  },
  "square-cutout-perimeter": {
    primary: "G",
    method:
      "Track replaced boundary segments, preserving corner length and adding twice the depth of the side notch.",
  },
  "bridged-grid-square-count": {
    primary: "E",
    secondary: "G",
    method:
      "Enumerate square placements by adjacent row pairs and count valid adjacent columns within each.",
  },
  "nested-corner-tilings": {
    primary: "E",
    secondary: "G",
    method:
      "Force the outer corner and recurse using independent choices and a bijection.",
  },
} as const satisfies Readonly<Record<string, AdaptiveContentEntry>>;

export type AdaptiveContentProblemId = keyof typeof ADAPTIVE_CONTENT;

export type AdaptiveContentRelationship = Readonly<{
  from: AdaptiveContentProblemId;
  to: AdaptiveContentProblemId;
  kind: "reinforcement" | "transfer";
  rationale: string;
}>;

export const ADAPTIVE_CONTENT_RELATIONSHIPS = [
  {
    from: "coinciding-seats",
    to: "multiples-prefix-count",
    kind: "reinforcement",
    rationale:
      "Reinforce counting multiples by reversing the question to recover the endpoint of a list.",
  },
  {
    from: "table-impossible-sums",
    to: "brothers-ages-products",
    kind: "reinforcement",
    rationale:
      "Use the lower bound on a sum or product to rule out a candidate before testing feasible cases.",
  },
  {
    from: "crow-wire-positions",
    to: "houses-at-equal-intervals",
    kind: "reinforcement",
    rationale:
      "Reinforce using a distance ratio to restrict the positions on a finite line.",
  },
  {
    from: "corridor-single-layer",
    to: "original-two-frames",
    kind: "reinforcement",
    rationale:
      "Carry exactly-one coverage from intervals to rectangular cell regions.",
  },
  {
    from: "diamond-emerald-balance",
    to: "original-box-totals",
    kind: "reinforcement",
    rationale:
      "Cancel a shared quantity, following the alternative solution for the pair-total problem.",
  },
  {
    from: "original-fourteen-cards",
    to: "cube-opposite-sums",
    kind: "reinforcement",
    rationale:
      "Anchor a disjoint enumeration using one forced value or choice, then check compatible partners.",
  },
  {
    from: "guaranteed-sock-pair",
    to: "parrots-guaranteed-colors",
    kind: "transfer",
    rationale:
      "Use a bound on failure to analyze two overlapping complementary color groups and construct an attaining allocation.",
  },
  {
    from: "brothers-ages-products",
    to: "eighteen-piece-pie-cuts",
    kind: "transfer",
    rationale:
      "Use factor pairs to optimize a geometric construction after enumerating product possibilities in the age problem.",
  },
  {
    from: "truck-car-same-arrival",
    to: "grade-average-fives",
    kind: "transfer",
    rationale:
      "Transfer fixed reductions of a gap from relative travel to a score deficit measured against a growing target.",
  },
  {
    from: "mountain-plain-flights",
    to: "cube-red-face-sums",
    kind: "transfer",
    rationale:
      "Transfer counting by incidence from route endpoints to neighboring faces.",
  },
  {
    from: "five-fridays-calendar",
    to: "five-lamp-pattern",
    kind: "transfer",
    rationale:
      "Move from using a known period to deriving a period by comparing consecutive windows.",
  },
  {
    from: "false-box-labels",
    to: "liar-council-maximum",
    kind: "transfer",
    rationale:
      "Use the negations of false claims to derive an integer bound and show attainment.",
  },
  {
    from: "six-position-colorings",
    to: "original-path-via-k",
    kind: "transfer",
    rationale:
      "Transfer the product rule from distinguished colors to uniquely decomposed and freely combinable route segments.",
  },
  {
    from: "five-lamp-pattern",
    to: "cap-swap-cycle",
    kind: "transfer",
    rationale:
      "Derive a repeat structure from composed swaps and use a remainder to find the later state.",
  },
  {
    from: "original-two-frames",
    to: "bridged-grid-square-count",
    kind: "transfer",
    rationale:
      "Transfer disjoint row cases from counting cells with exclusive coverage to counting placements by row pair.",
  },
  {
    from: "original-box-totals",
    to: "five-lines-missing-number",
    kind: "transfer",
    rationale:
      "Transfer double counting from pair totals to lines with uniform incidence, then use divisibility.",
  },
  {
    from: "two-outlines-rectangle-area",
    to: "square-cutout-perimeter",
    kind: "transfer",
    rationale:
      "Transfer perimeter bookkeeping from shared edges in joined figures to segments removed and replaced by cutouts.",
  },
] as const satisfies readonly AdaptiveContentRelationship[];

// The corrected lock clue is verified only for observations carried by core plan v2.
export function isAdaptiveObservationEligible(
  problemId: string,
  corePlanVersion: unknown,
): boolean {
  return problemId !== "bicycle-lock-code" || corePlanVersion === 2;
}
