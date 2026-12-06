import { locales } from "../contract/lightbox.mjs";
import { inventory } from "../review/inventory.mjs";

function csvCell(value) {
  let cell = String(value ?? "");
  if (/^[\t\r\n ]*[=+@-]/u.test(cell) || /^[\t\r\n]/u.test(cell)) cell = "'" + cell;
  return '"' + cell.replaceAll('"', '""') + '"';
}

function csv(rows) {
  return "\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export function releaseReadiness(state, locale) {
  const checklist = inventory(state, locale);
  const required = [];
  const pending = [];
  const polished = [];
  for (const row of checklist.rows) {
    const item = {
      key: row.key, screens: row.places.map(place => place.title), approval: row.visited,
      state: row.state, issues: row.issues, changedBranches: row.changedForms,
    };
    if (!row.releaseReady) required.push(item);
    else if (row.issues.length || row.changedForms.length && row.state === "changed") pending.push(item);
    else polished.push(item);
  }
  return {
    locale, language: locales[locale].label, revision: state.revision,
    ready: required.length === 0, required, pending, approved: polished,
    screens: checklist.screens,
  };
}

export function readinessCSV(data) {
  const header = ["Language", "Workspace", "Category", "Message", "Screens", "Review state", "Approval",
    "Draft forms changed", "Contract concerns"];
  const rows = [];
  for (const [label, items] of [
    ["Blocks catalog export", data.required], ["Draft differs from export", data.pending], ["Current and approved", data.approved],
  ]) {
    for (const item of items) {
      rows.push([
        data.language, data.revision, label, item.key, [...new Set(item.screens)].join(" · "), item.state,
        item.approval ?? "", item.changedBranches.join(" "), item.issues.map(issue => issue.detail).join(" · "),
      ]);
    }
  }
  return csv([header, ...rows]);
}

export function proofCSV(locale, revision, rows) {
  const header = ["Language", "Workspace", "Screen", "Viewport", "Profile", "Count", "Slot", "Message",
    "Branch", "Actual language", "Text", "Box px", "Content px", "Overflow px", "Previous overflow px"];
  return csv([header, ...rows.map(row => [
    locale, revision, row.screen, row.viewport, row.profile, row.count, row.slot, row.key, row.branch,
    row.locale, row.text, row.inline, row.content, row.over, row.oldOver,
  ])]);
}
