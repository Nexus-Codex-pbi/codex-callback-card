import powerbi from "powerbi-visuals-api";
import { limitRows } from "./rowLimit";
import DataView = powerbi.DataView;

export interface CallbackPanel {
    window: string;
    rate: number | null;
    rateFormat: string | null;
    callbackCount: number | null;
    callbackCountFormat: string | null;
    totalCount: number | null;
    totalCountFormat: string | null;
    lostCount: number | null;
    lostCountFormat: string | null;
    lostRevenue: number | null;
    lostRevenueFormat: string | null;
    sortOrder: number | null;
    /** Original category-row index (BEFORE the sortOrder sort below), so the
     *  visual builds each panel's selection ID against the right category row
     *  for cross-filtering — the sort must not desync selection from display. */
    categoryIndex: number;
}

export interface CallbackData {
    panels: CallbackPanel[];
    /** 1180.2.4 Many Rows: panels received before the draw limit (panels.length when not limited). */
    receivedPanels: number;
}

export function parseDataView(dv: DataView): CallbackData | null {
    if (!dv?.categorical?.categories?.[0]?.values?.length) return null;

    const cats = dv.categorical.categories[0].values;
    const vals = dv.categorical.values || [];

    // Map role names to value column indices
    const roleMap: Record<string, number> = {};
    for (let i = 0; i < vals.length; i++) {
        const roleName = vals[i].source.roles
            ? Object.keys(vals[i].source.roles)[0]
            : "";
        roleMap[roleName] = i;
    }

    const panels: CallbackPanel[] = [];

    for (let r = 0; r < cats.length; r++) {
        const getVal = (role: string): number | null => {
            if (roleMap[role] === undefined) return null;
            const raw = vals[roleMap[role]].values[r];
            if (typeof raw !== "number" && typeof raw !== "string") return null;
            if (typeof raw === "string" && raw.trim() === "") return null;
            const n = Number(raw);
            return Number.isFinite(n) ? n : null;
        };

        const getFormat = (role: string): string | null => {
            if (roleMap[role] === undefined) return null;
            return vals[roleMap[role]].source.format || null;
        };

        panels.push({
            window: String(cats[r] ?? ""),
            rate: getVal("rate"),
            rateFormat: getFormat("rate"),
            callbackCount: getVal("callbackCount"),
            callbackCountFormat: getFormat("callbackCount"),
            totalCount: getVal("totalCount"),
            totalCountFormat: getFormat("totalCount"),
            lostCount: getVal("lostCount"),
            lostCountFormat: getFormat("lostCount"),
            lostRevenue: getVal("lostRevenue"),
            lostRevenueFormat: getFormat("lostRevenue"),
            sortOrder: getVal("sortOrder"),
            categoryIndex: r,
        });
    }

    // Sort by sortOrder ascending if any panel has a sort order value
    const hasSortOrder = panels.some(p => p.sortOrder !== null);
    if (hasSortOrder) {
        // NEXUS cycle-02 additional gap 1: BOTH one-sided null branches
        // returned 1, so the comparator claimed "a after b" no matter which
        // side was blank. That is not a consistent ordering, and Array.sort
        // is only defined for consistent comparators — the rendered order for
        // a blank Sort Order therefore depended on the INPUT order of the
        // rows (Alpha/Beta/Gamma gave Alpha/Gamma/Beta; Gamma/Alpha/Beta gave
        // Gamma/Alpha/Beta). A numeric rank sorts BEFORE a blank one: -1.
        // Ties and all-null sets return 0 and keep their relative order
        // (Array.prototype.sort is stable per spec), so equal ranks stay in
        // the data's own order rather than being re-keyed by position.
        panels.sort((a, b) => {
            if (a.sortOrder === null && b.sortOrder === null) return 0;
            if (a.sortOrder === null) return 1;
            if (b.sortOrder === null) return -1;
            return a.sortOrder - b.sortOrder;
        });
    }

    // 1180.2.4 Many Rows (src/rowLimit.ts): only the first ROW_RENDER_LIMIT panels in display order are drawn.
    const limited = limitRows(panels);
    return { panels: limited.rows, receivedPanels: limited.total };
}
