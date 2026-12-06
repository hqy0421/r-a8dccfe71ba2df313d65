import { profiles, screens } from "../contract/lightbox.mjs";
import { makeScene, measureScreen } from "../proof/scenes.mjs";
import { changeRows, comparisonCSV, diffCatalog, parseRelease } from "../release/compare.mjs";
import { renderScreen } from "../runtime/screen.mjs";
import { badge, button, configureDialog, field, label, node, saveFile, select, status, table } from "./widgets.mjs";

function loadedSide(title, input) {
  const root = node("article", null, { class: "tool-section" });
  const headline = node("h3", title);
  const notice = node("p", "Choose a released Lightbox JSON catalog.", { class: "tool-muted" });
  const preview = node("div");
  root.append(headline, label("Catalog JSON", input), notice, preview);
  return { root, notice, preview };
}

function textBranch(locale, text) {
  return node("bdi", text || "—", { lang: locale });
}

export function catalogCompareDialog(dialog) {
  const previous = field("file", "", { accept: ".json,application/json" });
  const candidate = field("file", "", { accept: ".json,application/json" });
  const fixed = loadedSide("Released", previous);
  const altered = loadedSide("Candidate", candidate);
  const files = node("div", null, { class: "tool-split" });
  files.append(fixed.root, altered.root);
  const name = node("p", null, { role: "status" });
  const stats = node("div", null, { class: "tool-stats" });
  const rowReport = node("div");
  const samples = node("div");
  const selection = node("div", null, { class: "tool-controls" });
  const compareScreen = select(Object.entries(screens).map(([id, screen]) => [id, screen.label]));
  const filter = field("search", "", { maxlength: 100, placeholder: "Find text or a key" });
  const profile = select(Object.keys(profiles).map(id => [id, id]));
  const viewport = select([["compact", "218 px"], ["standard", "356 px"]], "standard");
  const count = field("number", 2, { min: 0, max: 1_000_000, step: 1 });
  const only = field("checkbox", "");
  only.checked = true;
  const scope = select([["", "All screens"], ...Object.entries(screens).map(([id, screen]) => [id, screen.label])]);
  const bar = node("div", null, { class: "tool-controls" });
  const download = button("Export visible changes", () => {
    if (report) saveFile("lightbox-" + report.locale + "-catalog-review.csv", comparisonCSV(report, visibleRows()));
  });
  download.disabled = true;
  let before;
  let after;
  let report;
  let picked;
  const tickets = { previous: 0, candidate: 0 };
  configureDialog(dialog, "Compare released catalogs", "Open two exported files to review wording and the runtime view from each one.");
  selection.append(label("Product preview", compareScreen), label("Arguments", profile),
    label("Width", viewport), label("Photo count", count));
  bar.append(label("Search changes", filter), label("Changes in", scope), label("Only changed keys", only), download);
  dialog.append(name, selection, files, samples, stats, bar, rowReport);

  function visibleRows() {
    return report ? changeRows(report, scope.value, filter.value, only.checked) : [];
  }

  function drawRuntime() {
    if (!Number.isSafeInteger(count.valueAsNumber) || count.valueAsNumber < 0 || count.valueAsNumber > 1_000_000) {
      status(name, "Enter a whole photo count under one million.", true);
      return;
    }
    const scene = { ...makeScene({ screen: compareScreen.value, profile: profile.value,
      viewport: viewport.value, count: count.valueAsNumber }), confirmed: true };
    const left = before && renderScreen(fixed.preview, before.runtime, scene, navigate);
    const right = after && renderScreen(altered.preview, after.runtime, scene, navigate);
    fixed.preview.scrollLeft = altered.preview.scrollLeft = 0;
    if (!left) fixed.preview.replaceChildren();
    if (!right) altered.preview.replaceChildren();
    if (!(left && right)) {
      samples.replaceChildren();
      return;
    }
    const source = new Map(measureScreen(left).map(item => [item.slot, item]));
    const target = measureScreen(right);
    if (picked) {
      for (const panel of [left, right]) {
        for (const element of panel.querySelectorAll("[data-key]")) {
          if (element.dataset.key === picked) element.classList.add("tool-mark");
        }
      }
    }
    samples.replaceChildren(table(["Displayed slot", "Previous form", "Candidate form", "Overflow px"],
      target.map(row => {
        const old = source.get(row.slot);
        return [row.slot, old.branch, row.branch, old.over + " → " + row.over];
      })));
  }

  function navigate(screen) {
    compareScreen.value = screen;
    drawRuntime();
  }

  function choose(row) {
    picked = row.key;
    if (!row.places.some(place => place.page === compareScreen.value)) compareScreen.value = row.places[0].page;
    drawRuntime();
    for (const trigger of rowReport.querySelectorAll("button[data-key]")) {
      trigger.setAttribute("aria-pressed", String(trigger.dataset.key === picked));
    }
  }

  function drawChanges() {
    const visible = visibleRows();
    download.disabled = !visible.length;
    if (!report) {
      rowReport.replaceChildren(node("p", "Load two versions in the same language to see their changes."));
      return;
    }
    if (!visible.length) {
      rowReport.replaceChildren(node("p", "No messages match the current filters."));
      return;
    }
    rowReport.replaceChildren(...visible.map(row => {
      const details = node("details", null, { class: "tool-section" });
      const jump = button("Highlight " + row.key, () => choose(row));
      jump.dataset.key = row.key;
      jump.setAttribute("aria-pressed", String(row.key === picked));
      details.open = visible.length <= 2;
      details.append(node("summary", row.key + " · " + row.changed + " changed"), node("p", row.context), jump,
        table(["Branch", "Released text", "Candidate text", ""], row.forms.map(item =>
          [item.branch, textBranch(report.locale, item.old), textBranch(report.locale, item.current), item.change ? "Changed" : ""])));
      return details;
    }));
  }

  function refreshed() {
    report = null;
    stats.replaceChildren();
    try {
      if (before && after) {
        report = diffCatalog(before, after);
        stats.append(badge(report.changed, "Changed keys"), badge(report.changedForms, "Changed forms"),
          badge(report.touchedScreens, "Affected screens"));
        status(name, report.language + " · released " + report.previous.version + " → candidate " + report.current.version);
      } else status(name, "");
    } catch (error) {
      status(name, error.message, true);
    }
    drawRuntime();
    drawChanges();
  }

  async function load(input, side, key) {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    const ticket = ++tickets[key];
    try {
      if (file.size > 500_000) throw new Error("Catalog file is too large.");
      const value = parseRelease(await file.text(), file.name);
      if (ticket !== tickets[key] || !dialog.open || !side.root.isConnected) return;
      if (key === "previous") before = value;
      else after = value;
      side.notice.textContent = value.title + " · revision " + value.version;
      side.notice.dataset.error = "false";
      refreshed();
    } catch (error) {
      if (ticket !== tickets[key]) return;
      side.notice.textContent = error.message;
      side.notice.dataset.error = "true";
    }
  }

  previous.addEventListener("change", () => load(previous, fixed, "previous"));
  candidate.addEventListener("change", () => load(candidate, altered, "candidate"));
  for (const select of [compareScreen, profile, viewport, count]) select.addEventListener("input", drawRuntime);
  for (const select of [filter, scope, only]) select.addEventListener("input", drawChanges);
  drawChanges();
}
