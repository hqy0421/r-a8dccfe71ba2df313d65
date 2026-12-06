import { profiles, screens } from "../contract/lightbox.mjs";
import { approvedPreview, digestProof, matrixCases, runProof } from "../proof/matrix.mjs";
import { proofCSV } from "../release/overview.mjs";
import { inspectSlot } from "../runtime/sample.mjs";
import { badge, button, configureDialog, field, group, label, node, saveFile, select, status, table } from "./widgets.mjs";

function translations(catalog, row) {
  const sample = inspectSlot(catalog, row.screen, row.slot, row.profile, row.count);
  const body = node("div");
  const values = node("dl", null, { class: "tool-slot" });
  const docStrings = [
    ["English source", sample.original], ["Rendered text", sample.received],
  ];
  for (const [name, text] of docStrings) {
    values.append(node("dt", name), node("dd", text.text, { lang: text.locale, dir: text.dir }));
  }
  body.append(values);
  if (sample.arguments.length) {
    body.append(table(["Argument", "Type", "Current value"], sample.arguments.map(item =>
      [item.key, item.type, node("bdi", String(item.value))])));
  }
  return body;
}

function slotSummary(row) {
  return [screens[row.screen].label, row.viewport, row.profile + " · " + row.count, row.slot,
    row.branch, row.locale, row.content + " / " + row.inline, row.over, row.oldOver];
}

function counts(text) {
  const entries = text.trim().split(/[\s,]+/u).filter(Boolean);
  if (entries.some(value => !/^\d+$/u.test(value))) throw new Error("Use plain whole numbers separated by commas.");
  return entries.map(Number);
}

export function matrixDialog(dialog, workspace, context, go) {
  const locale = context.locale;
  const approved = approvedPreview(workspace, locale);
  const canvas = node("div", null, { class: "tool-measuring", "aria-hidden": "true" });
  const selection = node("div");
  const result = node("div");
  const running = node("p", null, { role: "status" });
  const statline = node("div", undefined, { class: "tool-stats" });
  const set = node("div", null, { class: "tool-controls" });
  const screen = group("Screens", Object.entries(screens).map(([id, info]) => [id, info.label]), [context.screen]);
  const widths = group("Viewport", [["compact", "218 px"], ["standard", "356 px"]], ["compact", "standard"]);
  const scenarios = group("Example arguments", Object.keys(profiles).map(id => [id, id]), ["regular", "mixed"]);
  const states = select([["approved", "Approved and English source"], ["draft", "Current saved draft and approved"]]);
  const entered = field("text", "", { placeholder: "Locale examples", maxlength: 80 });
  const choose = node("div", null, { class: "tool-controls" });
  const view = select([
    ["over", "With overflow"], ["new", "New overflow"], ["improved", "Reduced overflow"],
    ["diff", "Changed wording"], ["all", "All measured slots"],
  ], "over");
  const listSlot = select([["", "All slots"]]);
  let records = [];
  let active = approved;
  let rowsVisible = 30;
  let runningId = 0;
  const csv = button("Export shown cases", () => {
    saveFile("tilelingo-" + locale + "-proof-matrix.csv", proofCSV(locale, workspace.revision, visible()));
  });
  csv.disabled = true;
  const action = button("Measure selected scenes", measure, "primary");
  set.append(screen.container, widths.container, scenarios.container,
    label("Compare wording", states), label("Photo counts", entered), action);
  choose.append(label("Measured slots", view), label("Slot name", listSlot), csv);
  configureDialog(dialog, "Layout matrix", "Check real product boxes at selected widths and see the resolved text for each slot.");
  dialog.append(set, running, statline, choose, selection, result, canvas);

  function visible() {
    const within = listSlot.value ? records.filter(row => row.slot === listSlot.value) : records;
    if (view.value === "over") return within.filter(row => row.over > 0);
    if (view.value === "new") return within.filter(row => row.over > 0 && row.oldOver === 0);
    if (view.value === "improved") return within.filter(row => row.over < row.oldOver);
    if (view.value === "diff") return within.filter(row => row.changed);
    return within;
  }

  function updateSlots() {
    const names = [...new Set(records.map(record => record.slot))].sort();
    listSlot.replaceChildren(new Option("All slots", ""), ...names.map(name => new Option(name, name)));
    listSlot.disabled = !names.length;
  }

  function explain(totals) {
    if (!totals.total) return "All measured slots fit.";
    const worst = totals.affected[0];
    return worst.label + " has the largest overflow, " + worst.max + " px across the selected examples.";
  }

  function inspect(row) {
    const box = node("section", null, { class: "tool-section" });
    box.append(node("h3", "Measured slot · " + row.slot), translations(active, row),
      button("Open this case in the main proof", () => {
        if (go({ locale, key: row.key, screen: row.screen, profile: row.profile,
          viewport: row.viewport, count: row.count })) dialog.close();
      }));
    selection.replaceChildren(box);
  }

  function redraw() {
    const visibleRows = visible();
    csv.disabled = !visibleRows.length;
    if (!records.length || !visibleRows.length) {
      result.replaceChildren(node("p", records.length ? "No measured slot has this result." : "Run the matrix to list measured slots."));
      return;
    }
    const headers = ["Screen", "Width", "Arguments", "Slot", "Form", "Language", "Content / box", "Over px", "Reference", ""];
    result.replaceChildren(table(headers, visibleRows.slice(0, rowsVisible).map(row =>
      [...slotSummary(row), button("Inspect", () => inspect(row))])));
    if (visibleRows.length > rowsVisible) {
      result.append(button("Show next 30", () => { rowsVisible += 30; redraw(); }));
    }
  }

  async function measure() {
    const ticket = ++runningId;
    csv.disabled = action.disabled = true;
    status(running, "Measuring the Lightbox views…");
    try {
      const scenes = matrixCases({ locale, pages: screen.read(), sizes: widths.read(), examples: scenarios.read(),
        brief: states.value, counts: counts(entered.value) });
      await document.fonts.ready;
      await new Promise(requestAnimationFrame);
      if (ticket !== runningId || !dialog.open || !canvas.isConnected) return;
      active = states.value === "draft" ? approvedPreview(workspace, locale, context.key) : approved;
      const reference = states.value === "draft" ? approved : { locale: "en", entries: {} };
      records = runProof(canvas, active, reference, scenes);
      const totals = digestProof(records);
      updateSlots();
      statline.replaceChildren(badge(totals.examined, "Measured scenes"), badge(totals.slots, "Measured slots"),
        badge(totals.total, "Slots with overflow"), badge(totals.newOverflow, "New overflow"),
        badge(totals.improved, "Reduced overflow"));
      status(running, "Measured stored text at workspace revision " + workspace.revision + ". " + explain(totals));
      rowsVisible = 30;
      selection.replaceChildren();
      redraw();
    } catch (error) {
      if (ticket === runningId) {
        records = [];
        updateSlots();
        statline.replaceChildren();
        selection.replaceChildren();
        status(running, error.message, true);
        redraw();
      }
    } finally {
      if (ticket === runningId) action.disabled = false;
    }
  }
  for (const filter of [view, listSlot]) filter.addEventListener("change", () => { rowsVisible = 30; redraw(); });
  updateSlots();
  redraw();
}
