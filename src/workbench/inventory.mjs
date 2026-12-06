import { screens } from "../contract/lightbox.mjs";
import { inventory, searchRows } from "../review/inventory.mjs";
import { readinessCSV, releaseReadiness } from "../release/overview.mjs";
import { badge, button, configureDialog, field, label, node, saveFile, select, table } from "./widgets.mjs";

export const labels = {
  empty: "Untranslated",
  draft: "Valid draft",
  "needs-fix": "Draft needs repair",
  changed: "Changed since approval",
  approved: "Approved",
};

function counts(block) {
  const stats = node("div", null, { class: "tool-stats" });
  stats.append(
    badge(block.messages, "Message keys"), badge(block.releaseReady, "In approved export"),
    badge(block.counts["needs-fix"], "Drafts needing repair"), badge(block.branches, "Expected forms"),
  );
  return stats;
}

function screenProgress(data) {
  return table(["Screen", "Messages", "Approved", "Valid drafts"], data.screens.map(screen =>
    [screen.label, screen.messages, screen.releaseReady, screen.validDrafts]));
}

export function inventoryDialog(dialog, workspace, locale, go) {
  const data = inventory(workspace, locale);
  const search = field("search", "", { maxlength: 120, placeholder: "e.g. album" });
  const page = select([["", "All screens"], ...Object.entries(screens).map(([id, screen]) => [id, screen.label])]);
  const state = select([["", "All states"], ...Object.entries(labels)]);
  const controls = node("div", null, { class: "tool-controls" });
  controls.append(label("Find a message", search), label("Screen", page), label("Review state", state));
  const results = node("div");
  const tally = node("p", undefined, { role: "status" });
  configureDialog(dialog, data.language + " message inventory", "Open a message from its actual screen or compare which parts are cleared for release.");
  dialog.append(counts(data.total), screenProgress(data), controls, tally, results);

  function draw() {
    const rows = searchRows(data, { screen: page.value, state: state.value, query: search.value });
    tally.textContent = rows.length + " messages match these filters.";
    results.replaceChildren();
    if (!rows.length) return;
    results.append(table(["Message", "Where shown", "Forms", "State", "Contract"], rows.map(row => {
      const title = node("div");
      title.append(button(row.key, () => {
        if (go({ locale, key: row.key, screen: page.value || row.places[0]?.screen })) dialog.close();
      }), node("p", row.context, { class: "tool-muted" }));
      return [
        title, [...new Set(row.places.map(item => item.title))].join(" · "), row.branches.join(", "),
        labels[row.state], row.issues.length ? row.issues[0].detail : "—",
      ];
    })));
  }

  search.addEventListener("input", draw);
  page.addEventListener("change", draw);
  state.addEventListener("change", draw);
  draw();
}

export function releaseDialog(dialog, workspace, locale, go) {
  const report = releaseReadiness(workspace, locale);
  const download = button("Download review CSV", () => {
    saveFile("tilelingo-" + locale + "-readiness.csv", readinessCSV(report));
  });
  configureDialog(dialog, report.language + " release review",
    report.ready ? "All messages have an approved translation. Draft differences remain visible below."
      : "Resolve the missing approvals before exporting the catalog.", [download]);
  const sets = [
    { heading: "Blocks catalog export", records: report.required },
    { heading: "Saved draft differs from published text", records: report.pending },
    { heading: "Approved text", records: report.approved },
  ];
  for (const { heading, records } of sets) {
    const section = node("section", null, { class: "tool-section" });
    section.append(node("h3", heading + " (" + records.length + ")"));
    if (records.length) {
      section.append(table(["Message", "Screens", "State", "Approved at", "Draft concerns"], records.map(item => [
        button(item.key, () => { if (go({ locale, key: item.key })) dialog.close(); }),
        [...new Set(item.screens)].join(", "), labels[item.state], item.approval,
        item.issues.map(issue => issue.detail).join(" · ") || item.changedBranches.join(", ") || "—",
      ])));
    }
    dialog.append(section);
  }
}
