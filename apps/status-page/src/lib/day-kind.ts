/** A day's mark: `empty` is a day before there was anything to publish. */
export type DayKind = "clear" | "degraded" | "outage" | "maintenance" | "empty";

const RANK: Record<DayKind, number> = {
  empty: 0,
  clear: 1,
  maintenance: 2,
  degraded: 3,
  outage: 4,
};

/** A day keeps the worst state published for it. */
export function worstDayKind(kinds: DayKind[]): DayKind {
  return kinds.reduce<DayKind>(
    (worst, kind) => (RANK[kind] > RANK[worst] ? kind : worst),
    "empty",
  );
}
