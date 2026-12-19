// Compare view (#1195) — Lyra's rules, checked on the model (src/compareModel.ts) and on the SHIPPED package in jsdom.
//
//   node tests/compare-view.cjs <package.pbiviz>
//
// MUTATE=<n> applies one deliberate break to compareModel.ts before the unit cases (sensitivity proof: each must
// FAIL at least one case). Exit 1 on any FAIL, 2 on a load error.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), ts = require("typescript");
const { execFileSync } = require("child_process");
const JSDOM = require(process.env.JSDOM_PATH || path.resolve(__dirname, "..", "..", "..", "scripts", "node_modules", "jsdom")).JSDOM;
const pkg = process.argv[2];
if (!pkg) { console.error("usage: compare-view.cjs <package.pbiviz>"); process.exit(2); }

const MUTATIONS = {
    1: ["p.callbackCount > p.totalCount) return null;", "false) return null;"],                 // count above cohort accepted
    2: ["const sameCohort = a.countCopy && b.countCopy && a.countCopy.cohort === b.countCopy.cohort;", "const sameCohort = true;"],
    3: ["return saved === \"compare\" ? \"compare\" : \"current\";", "return saved === \"current\" ? \"current\" : \"compare\";"],
    4: ["if (sides.length >= 2) {", "if (sides.length >= 1) {"],
};
let src = fs.readFileSync(path.resolve(__dirname, "../src/compareModel.ts"), "utf8");
if (process.env.MUTATE) { const [a, b] = MUTATIONS[process.env.MUTATE]; if (!src.includes(a)) { console.log("ERROR mutation anchor missing"); process.exit(2); } src = src.replace(a, b); console.log(`MUTATE ${process.env.MUTATE}`); }
let m;
try {
    const code = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
    const module = { exports: {} };
    vm.runInContext(code, vm.createContext({ module, exports: module.exports, require: () => ({}) }));
    m = module.exports;
} catch (e) { console.log(`ERROR load model: ${e.message}`); process.exit(2); }

const P = (window, rate, count, cohort, fmt = "0.0%") => ({ window, rate, rateFormat: fmt, callbackCount: count, callbackCountFormat: "#,0",
    totalCount: cohort, totalCountFormat: "#,0", lostCount: null, lostCountFormat: null, lostRevenue: null, lostRevenueFormat: null, sortOrder: null, categoryIndex: 0 });
const fmtOf = p => p.rateFormat;
const close = (a, b) => Math.abs(a - b) < 1e-9;

const unit = [
    ["viewOf: blank, current and unknown are Current; only 'compare' is Compare", () =>
        m.viewOf(undefined) === "current" && m.viewOf("current") === "current" && m.viewOf("x") === "current" && m.viewOf("compare") === "compare"],
    ["count copy needs Metric 1 AND Metric 2", () => m.countCopyOf(P("a", .1, 32, null)) === null && m.countCopyOf(P("a", .1, null, 180)) === null],
    ["count copy refuses count > cohort, cohort 0, negative count", () =>
        m.countCopyOf(P("a", .1, 181, 180)) === null && m.countCopyOf(P("a", .1, 0, 0)) === null && m.countCopyOf(P("a", .1, -1, 180)) === null],
    ["count copy for a valid fraction", () => { const c = m.countCopyOf(P("a", .1, 32, 180)); return c && c.count === 32 && c.cohort === 180; }],
    ["Lyra's example: +7.2 pp, 13 more, same cohort", () => {
        const g = m.buildCompare([P("7", .178, 32, 180), P("14", .25, 45, 180)], fmtOf).gap;
        return g && close(g.difference, .072) && g.percentagePoints && g.countDifference === 13 && g.cohorts === null; }],
    ["different cohorts: no count claim, both cohorts carried", () => {
        const g = m.buildCompare([P("7", .178, 32, 180), P("14", .25, 50, 200)], fmtOf).gap;
        return g && g.countDifference === null && g.cohorts && g.cohorts[0] === 180 && g.cohorts[1] === 200; }],
    ["one side without counts: gap stays, no count claim, no cohorts", () => {
        const g = m.buildCompare([P("7", .178, null, null), P("14", .25, 45, 180)], fmtOf).gap;
        return g && g.countDifference === null && g.cohorts === null; }],
    ["a missing headline on either end: no gap", () =>
        m.buildCompare([P("7", null, 32, 180), P("14", .25, 45, 180)], fmtOf).gap === null &&
        m.buildCompare([P("7", .1, 32, 180), P("14", NaN, 45, 180)], fmtOf).gap === null],
    ["one panel: no gap", () => m.buildCompare([P("7", .178, 32, 180)], fmtOf).gap === null],
    ["three panels: ONE gap, first to last", () => {
        const r = m.buildCompare([P("7", .1, 18, 180), P("14", .2, 36, 180), P("30", .3, 54, 180)], fmtOf);
        return r.sides.length === 3 && r.gap && r.gap.from.window === "7" && r.gap.to.window === "30" && close(r.gap.difference, .2); }],
    ["percent detection: 0.0% and '#,0.00 %' yes; plain, quoted and escaped % no", () =>
        m.isPercentFormat("0.0%") && m.isPercentFormat("#,0.00 %") && !m.isPercentFormat("#,0") && !m.isPercentFormat('0.0"%"') &&
        !m.isPercentFormat("0.0\\%") && !m.isPercentFormat(null)],
    ["non-percent headline: difference in its own units", () => {
        const g = m.buildCompare([P("a", 12, null, null, "#,0"), P("b", 30, null, null, "#,0")], fmtOf).gap; return g && !g.percentagePoints && g.difference === 18; }],
];

// ---- DOM, on the shipped package ----
function readPackage(p) {
    const inner = execFileSync("unzip", ["-Z1", p]).toString().split("\n").find(f => f.startsWith("resources/") && f.endsWith(".pbiviz.json"));
    return JSON.parse(execFileSync("unzip", ["-p", p, inner], { maxBuffer: 64 << 20 }).toString());
}
const res = readPackage(pkg);
function load() {
    const dom = new JSDOM("<!doctype html><body><div id='v'></div></body>", { pretendToBeVisual: true });
    const { window } = dom; const { document } = window;
    window.requestAnimationFrame = cb => setTimeout(cb, 0); window.cancelAnimationFrame = clearTimeout;
    window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() { }, removeEventListener() { }, addListener() { }, removeListener() { } }));
    window.ResizeObserver = window.ResizeObserver || class { observe() { } unobserve() { } disconnect() { } };
    window.powerbi = { visuals: { plugins: {} } };
    const sel = { showContextMenu() { return Promise.resolve(); }, registerOnSelectCallback() { }, select: () => Promise.resolve([]), clear: () => Promise.resolve(), getSelectionIds: () => [], hasSelection: () => false };
    const idb = { withCategory() { return idb; }, withMeasure() { return idb; }, createSelectionId: () => ({ getKey: () => "k", getSelector: () => ({}), equals: () => false, includes: () => false, hasIdentity: () => true }) };
    const strings = (res.stringResources || {})["en-US"] || {};
    const host = {
        eventService: { renderingStarted() { }, renderingFinished() { }, renderingFailed(o, e) { console.log(`  renderingFailed: ${e}`); } },
        createSelectionManager: () => sel, createSelectionIdBuilder: () => idb,
        tooltipService: { enabled: () => true, show() { }, hide() { }, move() { } },
        colorPalette: { isHighContrast: false, foreground: { value: "#000" }, background: { value: "#fff" }, getColor: () => ({ value: "#118DFF" }) },
        createLocalizationManager: () => ({ getDisplayName: k => strings[k] !== undefined ? strings[k] : k }),
        persistProperties() { }, launchUrl() { }, displayWarningIcon() { }, fetchMoreData() { return false; },
        licenseManager: { getAvailableServicePlans: () => Promise.resolve({ plans: [], isLicenseUnsupportedEnv: false, isLicenseInfoAvailable: true }), notifyLicenseRequired: () => Promise.resolve(true), notifyFeatureBlocked: () => Promise.resolve(true), clearLicenseNotification: () => Promise.resolve(true) },
        storageService: { get: () => Promise.reject(new Error("none")), set: () => Promise.resolve(0), remove() { } },
        storageV2Service: { get: () => Promise.resolve(undefined), set: () => Promise.resolve(), remove: () => Promise.resolve(), status: () => Promise.resolve(1) },
        locale: "en-AU", hostCapabilities: { allowInteractions: true }, hostEnv: 1, instanceId: "x",
    };
    new Function("window", "document", "navigator", "globalThis", res.content.js)(window, document, window.navigator, window);
    const root = document.getElementById("v");
    const visual = window.powerbi.visuals.plugins[res.visual.guid].create({ element: root, host });
    return { visual, root };
}
// rows: [window, rate, count, cohort]; roles absent from `bound` are not in the dataView at all.
function dv(rows, view, bound = ["rate", "callbackCount", "totalCount"]) {
    const fmt = { rate: "0.0%", callbackCount: "#,0", totalCount: "#,0" };
    const col = { rate: 1, callbackCount: 2, totalCount: 3 };
    const cat = { source: { displayName: "Panel label", queryName: "T.w", roles: { category: true }, type: { text: true } }, values: rows.map(r => r[0]), identity: rows.map(() => ({})) };
    const vals = bound.map((role, i) => ({ source: { displayName: role, queryName: `T.${role}`, roles: { [role]: true }, type: { numeric: true }, isMeasure: true, format: fmt[role], index: i + 1 }, values: rows.map(r => r[col[role]]) }));
    return { metadata: { columns: [cat.source, ...vals.map(v => v.source)], objects: view ? { callbackCardStyle: { view } } : {} },
        categorical: { categories: [cat], values: Object.assign(vals, { grouped: () => [{ values: vals }] }) } };
}
const render = (v, d) => { v.visual.update({ dataViews: [d], viewport: { width: 900, height: 500 }, type: 2 }); return v.root; };
const LYRA = [["7-day window", .178, 32, 180], ["14-day window", .25, 45, 180]];
const q = (root, s) => [...root.querySelectorAll(s)];
const dom = [
    ["Compare: exactly one gap, '+7.2 percentage points'", () => { const r = render(load(), dv(LYRA, "compare")); const g = q(r, ".callback-compare-gap");
        return g.length === 1 && g[0].querySelector(".callback-compare-gap-value").textContent === "+7.2 percentage points"; }],
    ["Compare: gap detail '13 more · 14-day window vs 7-day window'", () => { const r = render(load(), dv(LYRA, "compare"));
        return r.querySelector(".callback-compare-gap-detail").textContent === "13 more · 14-day window vs 7-day window"; }],
    ["Compare: no per-panel delta chips (the gap is shown once)", () => { const r = render(load(), dv(LYRA, "compare")); return q(r, ".callback-v2-pill").length === 0 && q(r, ".callback-compare-tile").length === 2; }],
    ["Compare: the bound headlines and '32 of 180' / '45 of 180'", () => { const r = render(load(), dv(LYRA, "compare"));
        return q(r, ".callback-compare-value").map(e => e.textContent).join("|") === "17.8%|25.0%" &&
            q(r, ".callback-compare-count").map(e => e.textContent).join("|") === "32 of 180|45 of 180"; }],
    ["Compare, Metric 2 not bound: no count copy, no count claim", () => { const r = render(load(), dv(LYRA, "compare", ["rate", "callbackCount"]));
        return q(r, ".callback-compare-count").length === 0 && r.querySelector(".callback-compare-gap-detail").textContent === "14-day window vs 7-day window"; }],
    ["Compare, cohorts differ: both shown, no 'more'", () => { const r = render(load(), dv([["7-day window", .178, 32, 180], ["14-day window", .25, 50, 200]], "compare"));
        const t = r.querySelector(".callback-compare-gap-detail").textContent; return t.includes("Cohorts differ: 180 vs 200") && !/more|fewer/.test(t); }],
    ["Compare, a headline missing: no gap at all", () => { const r = render(load(), dv([["7-day window", null, 32, 180], ["14-day window", .25, 45, 180]], "compare"));
        return q(r, ".callback-compare-gap").length === 0 && q(r, ".callback-compare-tile").length === 2; }],
    ["Current (nothing saved): no Compare markup, delta chip present", () => { const r = render(load(), dv(LYRA, null));
        return q(r, "[class*=callback-compare]").length === 0 && q(r, ".callback-v2-pill").length === 1; }],
    ["Compare then back to Current: same HTML as a fresh Current render", () => {
        const fresh = render(load(), dv(LYRA, "current")).innerHTML;
        const v = load(); render(v, dv(LYRA, "compare")); const back = render(v, dv(LYRA, "current")).innerHTML;
        return back === fresh; }],
];

let fail = 0;
for (const [group, cases] of [["unit", unit], ["dom", dom]]) for (const [name, fn] of cases) {
    let ok = false; try { ok = !!fn(); } catch (e) { console.log(`  error ${name}: ${e.message}`); }
    console.log(`${ok ? "PASS" : "FAIL"} [${group}] ${name}`); if (!ok) fail++;
}
console.log(`${unit.length + dom.length - fail}/${unit.length + dom.length} passed (${res.visual.version})`);
process.exit(fail ? 1 : 0);
