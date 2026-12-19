// Compare view (#1195, Lyra's Callback Card concept 2026-12-19): an opt-in layout; Current stays the default.
//
// Lyra's rules, enforced here so the renderer cannot break them:
//   1. the bound Headline value stays the headline: each side shows its own rate, never a derived one;
//   2. the "count of cohort" copy and the gap's count clause appear only when the report supplies BOTH Metric 1
//      (count) and Metric 2 (cohort) and they form a valid fraction (0 <= count <= cohort, cohort > 0);
//      nothing is inferred from the rate;
//   3. the gap is shown once, between the first and the last panel in display order (Sort Order), and only when
//      both of those panels carry a finite headline value.
// When the two cohorts differ, the gap carries both cohort sizes with the same prominence as the count clause
// ("make differing cohort sizes just as visible"), and no "N more" count is claimed.
import { CallbackPanel } from "./dataParser";

export type ViewMode = "current" | "compare";

/** Saved value -> view. Anything but "compare" (including a report saved before the setting existed) is Current. */
export function viewOf(saved: unknown): ViewMode {
    return saved === "compare" ? "compare" : "current";
}

export interface CountCopy { count: number; cohort: number; }

export interface CompareSide { panel: CallbackPanel; countCopy: CountCopy | null; }

export interface CompareGap {
    from: CallbackPanel;
    to: CallbackPanel;
    /** to.rate - from.rate, in the headline's own units. */
    difference: number;
    /** The headline format is a percentage, so the difference reads in percentage points. */
    percentagePoints: boolean;
    /** to.count - from.count, only when both sides have count copy over the SAME cohort. */
    countDifference: number | null;
    /** Both sides have count copy and their cohorts differ: [from cohort, to cohort]. */
    cohorts: [number, number] | null;
}

export interface CompareModel { sides: CompareSide[]; gap: CompareGap | null; }

const finite = (v: number | null): v is number => v !== null && Number.isFinite(v);

export function countCopyOf(p: CallbackPanel): CountCopy | null {
    if (!finite(p.callbackCount) || !finite(p.totalCount)) return null;
    if (p.totalCount <= 0 || p.callbackCount < 0 || p.callbackCount > p.totalCount) return null;
    return { count: p.callbackCount, cohort: p.totalCount };
}

/** A Power BI percent format scales by 100 ("0.0%", "#,0.00 %"); a literal or escaped percent sign does not. */
export function isPercentFormat(format: string | null): boolean {
    if (!format) return false;
    const unquoted = format.replace(/"[^"]*"|'[^']*'|\\./g, "");
    return unquoted.includes("%");
}

/** headlineFormat: the format string the headline is drawn with (pane override, else the measure's). */
export function buildCompare(panels: CallbackPanel[], headlineFormat: (p: CallbackPanel) => string | null): CompareModel {
    const sides = panels.map(panel => ({ panel, countCopy: countCopyOf(panel) }));
    let gap: CompareGap | null = null;
    if (sides.length >= 2) {
        const a = sides[0], b = sides[sides.length - 1];
        if (finite(a.panel.rate) && finite(b.panel.rate)) {
            const sameCohort = a.countCopy && b.countCopy && a.countCopy.cohort === b.countCopy.cohort;
            gap = {
                from: a.panel,
                to: b.panel,
                difference: b.panel.rate - a.panel.rate,
                percentagePoints: isPercentFormat(headlineFormat(a.panel)),
                countDifference: sameCohort ? b.countCopy!.count - a.countCopy!.count : null,
                cohorts: a.countCopy && b.countCopy && !sameCohort ? [a.countCopy.cohort, b.countCopy.cohort] : null,
            };
        }
    }
    return { sides, gap };
}
