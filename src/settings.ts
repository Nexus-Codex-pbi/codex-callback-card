import powerbi from "powerbi-visuals-api";
import { formattingSettings } from "powerbi-visuals-utils-formattingmodel";
import FormattingSettingsCard = formattingSettings.SimpleCard;
import FormattingSettingsSlice = formattingSettings.Slice;
import FormattingSettingsModel = formattingSettings.Model;

import { BackgroundSettings } from "./shared/backgroundSettings";
import { CodexThemeSettings } from "./shared/codexThemeSettings";
import { TitleSettings } from "./shared/titleSettings";
import { LicenceSettings } from "./shared/licenceSettings";
import { alignSlice, alignSelfFor, textAlignFor, makeFontControl } from "./shared/textFormatting";
import { CardSignatureSettings } from "./shared/cardSignatureSettings";
import { BorderSettings } from "./shared/borderSettings";
import { groupFromCard, groupFromSlices, PaneCard } from "./paneLayout";

const ConstantOrRule = powerbi.VisualEnumerationInstanceKinds.ConstantOrRule;

// TitleSettings + alignment helpers now live in _shared/formatting/ (D-13,
// D-14 — migrated onto the frozen v2 standard from Plan 10). Re-exported so
// visual.ts can import them from "./settings" (stable import path, zero
// churn on the consuming side).
export { TitleSettings, alignSlice, alignSelfFor, textAlignFor };

export class CallbackCardSettings extends FormattingSettingsCard {
    name = "callbackCardStyle";
    displayName = "Comparison Card";

    panelBackground = new formattingSettings.ColorPicker({
        name: "panelBackground",
        displayName: "Panel background",
        value: { value: "#f5f4f0" },
        instanceKind: ConstantOrRule
    });

    panelRadius = new formattingSettings.NumUpDown({
        name: "panelRadius",
        displayName: "Panel radius",
        value: 8,
    });

    panelPadding = new formattingSettings.NumUpDown({
        name: "panelPadding",
        displayName: "Panel padding",
        value: 16,
    });

    panelGap = new formattingSettings.NumUpDown({
        name: "panelGap",
        displayName: "Panel gap",
        value: 12,
    });

    // Headline (rate) text — FontControl composite reuses the existing
    // "rateFontSize" property name (D-06/D-07: additive-only, no schema
    // rename) alongside NEW sibling properties (family/bold/italic/
    // underline). Bold defaults true to match the previously-hardcoded
    // font-weight:700 on the headline div (render-nothing-default parity).
    private rateFontBundle = makeFontControl("rate", { fontSize: 28, bold: true });
    rateFontFamily = this.rateFontBundle.fontFamily;
    rateFontSize = this.rateFontBundle.fontSize;
    rateBold = this.rateFontBundle.bold;
    rateItalic = this.rateFontBundle.italic;
    rateUnderline = this.rateFontBundle.underline;
    rateFont = this.rateFontBundle.control;
    // v2 look (01-16, D-16): alignment DEFAULTS moved center -> left to ship
    // the board's left-rail reading order; a user-set alignment still
    // resolves exactly as before (visual.ts falls back to "left" only when
    // the property is unset).
    rateAlign = alignSlice("rateAlign", "left");

    // Headline format override (NEXUS cycle-02 §F2). The control existed and
    // accepted input but was declared nowhere in capabilities.json and read
    // nowhere in visual.ts — a dead control in the pane. It is now declared
    // (additively, same object + property name this class already used) and
    // consumed by the headline render path, with EXPLICIT PRECEDENCE over the
    // measure's own format string.
    //
    // The default moved "0.0" -> "" deliberately. "" means "use the measure
    // format", so every saved report that never touched this control renders
    // byte-for-byte what it renders today; keeping "0.0" as the default would
    // have forced one decimal onto every existing headline the moment the
    // control started working.
    rateFormatString = new formattingSettings.TextInput({
        name: "rateFormatString",
        displayName: "Headline format string",
        value: "",
        placeholder: "Blank = use the measure format (e.g. 0.0, #,##0, $#,##0.00)",
    });

    rateColor1 = new formattingSettings.ColorPicker({
        name: "rateColor1",
        displayName: "Headline colour (panel 1)",
        value: { value: "#d4920a" },
        instanceKind: ConstantOrRule
    });

    rateColor2 = new formattingSettings.ColorPicker({
        name: "rateColor2",
        displayName: "Headline colour (panel 2)",
        value: { value: "#007064" },
        instanceKind: ConstantOrRule
    });

    // Panel label text — reuses "labelFontSize"; bold defaults true (closest
    // boolean match to the previously-hardcoded font-weight:500).
    private labelFontBundle = makeFontControl("label", { fontSize: 11, bold: true });
    labelFontFamily = this.labelFontBundle.fontFamily;
    labelFontSize = this.labelFontBundle.fontSize;
    labelBold = this.labelFontBundle.bold;
    labelItalic = this.labelFontBundle.italic;
    labelUnderline = this.labelFontBundle.underline;
    labelFont = this.labelFontBundle.control;
    labelAlign = alignSlice("labelAlign", "left");

    // Metric 1/2/3 detail text — reuses "detailFontSize"; bold defaults
    // false (matches the previously-unset, browser-normal font weight).
    private detailFontBundle = makeFontControl("detail", { fontSize: 10, bold: false });
    detailFontFamily = this.detailFontBundle.fontFamily;
    detailFontSize = this.detailFontBundle.fontSize;
    detailBold = this.detailFontBundle.bold;
    detailItalic = this.detailFontBundle.italic;
    detailUnderline = this.detailFontBundle.underline;
    detailFont = this.detailFontBundle.control;
    detailAlign = alignSlice("detailAlign", "left");

    lostRevenueColor = new formattingSettings.ColorPicker({
        name: "lostRevenueColor",
        displayName: "Highlight value colour",
        value: { value: "#e60e22" },
        instanceKind: ConstantOrRule
    });

    showMetric1 = new formattingSettings.ToggleSwitch({
        name: "showMetric1",
        displayName: "Show metric 1",
        value: true,
    });

    showMetric3 = new formattingSettings.ToggleSwitch({
        name: "showMetric3",
        displayName: "Show metric 3",
        value: true,
    });

    showHighlightValue = new formattingSettings.ToggleSwitch({
        name: "showHighlightValue",
        displayName: "Show highlight value",
        value: true,
    });

    // Neil 2026-09-12: sides after the baseline carry a delta chip + "vs" line
    // by design; a report (or a listing render) may want the sides to match.
    showDeltaChip = new formattingSettings.ToggleSwitch({
        name: "showDeltaChip",
        displayName: "Show delta chip",
        value: true,
    });

    // Compare view (#1195, Lyra's concept): opt-in; Current is the default, so a report saved before this setting
    // existed (no saved value) renders exactly as 1.1.0.33.
    view = new formattingSettings.ItemDropdown({
        name: "view",
        displayName: "View",
        items: [
            { displayName: "Current", value: "current" },
            { displayName: "Compare", value: "compare" },
        ],
        value: { displayName: "Current", value: "current" },
    });

    // v2 look (01-16): display names match the design board's layout terms;
    // the PERSISTED values ("horizontal"/"vertical") and the default are
    // unchanged, so every saved report's layout choice still resolves (D-16).
    layout = new formattingSettings.ItemDropdown({
        name: "layout",
        displayName: "Layout",
        items: [
            { displayName: "Side by side", value: "horizontal" },
            { displayName: "Vertical stack", value: "vertical" },
        ],
        value: { displayName: "Side by side", value: "horizontal" },
    });

    labelColor = new formattingSettings.ColorPicker({
        name: "labelColor",
        displayName: "Label colour",
        value: { value: "#5e5d5a" },
        instanceKind: ConstantOrRule
    });

    detailColor = new formattingSettings.ColorPicker({
        name: "detailColor",
        displayName: "Detail colour",
        value: { value: "#5e5d5a" },
        instanceKind: ConstantOrRule
    });

    slices: FormattingSettingsSlice[] = [
        this.panelBackground,
        this.panelRadius,
        this.panelPadding,
        this.panelGap,
        this.rateFont,
        this.rateAlign,
        this.rateFormatString,
        this.rateColor1,
        this.rateColor2,
        this.labelFont,
        this.labelAlign,
        this.detailFont,
        this.detailAlign,
        this.lostRevenueColor,
        this.showMetric1,
        this.showMetric3,
        this.showHighlightValue,
        this.showDeltaChip,
        this.view,
        this.layout,
        this.labelColor,
        this.detailColor,
    ];
}

export class VisualFormattingSettingsModel extends FormattingSettingsModel {
    cardSignature = new CardSignatureSettings();
    titleSettings = new TitleSettings();
    callbackCardCard = new CallbackCardSettings();
    background = new BackgroundSettings();
    codexTheme = new CodexThemeSettings();
    visualBorder = new BorderSettings();

    constructor() {
        super();
        // D-06 default-preservation override (per-visual instance only —
        // _shared/formatting/backgroundSettings.ts itself is untouched,
        // D-11): this visual's rootDiv never had an explicit background
        // painted before this plan (no CSS rule, no JS style set) — it was
        // fully transparent, showing whatever sits behind the visual tile.
        // The frozen shared card's own default (opaque white, transparency
        // 0) would regress every old saved report on a non-default report
        // canvas colour/image. Overriding the TRANSPARENCY default to 100
        // on this instance makes toRgba(...) resolve to alpha 0 regardless
        // of colour — pixel-identical to "no background painted" (D-06).
        this.background.transparency.value = 100;
    }

    licence = new LicenceSettings();

    // Grouped Format pane (#1184 standard, required for every submission from 2026-12-18): Appearance (Theme first) >
    // Chart settings > Licence. Pane-only: paneLayout.ts pins every slice to the capabilities object it has always
    // lived on, so saved reports bind exactly as on 1.1.0.32 (tests/pane_pairs.cjs).
    appearanceCard = new PaneCard("appearance", "Appearance", [
        groupFromCard(this.codexTheme, { name: "appearanceTheme", displayName: "Theme" }),
        groupFromCard(this.titleSettings, { name: "appearanceTitle", toggle: this.titleSettings.showTitle }),
        groupFromCard(this.background, { name: "appearanceBackground" }),
        groupFromCard(this.visualBorder, { name: "appearanceBorder" }),
        groupFromCard(this.cardSignature, { name: "appearanceCornerAccents" }),
    ]);
    chartSettingsCard = new PaneCard("chartSettings", "Chart settings", [
        groupFromSlices(this.callbackCardCard, () => { const c = this.callbackCardCard; return [c.view, c.layout, c.panelBackground, c.panelRadius, c.panelPadding, c.panelGap]; },
            { name: "chartPanels", displayName: "Panels" }),
        groupFromSlices(this.callbackCardCard, () => { const c = this.callbackCardCard; return [c.rateFont, c.rateAlign, c.rateFormatString, c.rateColor1, c.rateColor2]; },
            { name: "chartHeadline", displayName: "Headline" }),
        groupFromSlices(this.callbackCardCard, () => { const c = this.callbackCardCard; return [c.labelFont, c.labelAlign, c.labelColor, c.detailFont, c.detailAlign, c.detailColor]; },
            { name: "chartLabels", displayName: "Labels and detail" }),
        groupFromSlices(this.callbackCardCard, () => { const c = this.callbackCardCard; return [c.showMetric1, c.showMetric3, c.showHighlightValue, c.showDeltaChip, c.lostRevenueColor]; },
            { name: "chartMetrics", displayName: "Metrics" }),
    ]);
    cards: formattingSettings.Cards[] = [this.appearanceCard, this.chartSettingsCard, this.licence];
}
