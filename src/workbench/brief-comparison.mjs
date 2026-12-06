import { suggestionSheet } from "../release/suggestion-sheet.mjs";
import { badge, button, node, saveFile, status, table } from "./widgets.mjs";

function formTable(row, locale) {
  return table(["Form", "Suggested", "Approved", "Length"], row.branches.map(branch => [
    branch.branch, node("bdi", branch.candidate, { lang: locale }), node("bdi", branch.approved || "—", { lang: locale }),
    branch.chars,
  ]));
}

function issues(sources) {
  const list = node("ul");
  for (const [title, mode] of sources) {
    if (mode.error) list.append(node("li", title + " · " + mode.error));
    for (const offer of mode.offers) {
      for (const issue of offer.issues) {
        list.append(node("li", [title, offer.id, issue.branch, issue.detail].filter(Boolean).join(" · ")));
      }
    }
  }
  return list;
}

export function compareBriefControl(locale, key, api) {
  const panel = node("section", null, { class: "tool-section brief-compare" });
  const notice = node("p", null, { role: "status" });
  const result = node("div");
  const controls = node("div", null, { class: "tool-actions" });
  let active = null;
  const exportFile = button("Download comparison", () => {
    if (active) saveFile("lightbox-" + locale + "-brief-comparison.html", suggestionSheet(active), "text/html");
  });
  exportFile.disabled = true;
  const compare = button("Compare both briefs", run);
  controls.append(compare, exportFile);
  panel.append(node("h4", "Product and compact wording"), controls, notice, result);

  function draw(report) {
    const totals = node("div", null, { class: "tool-stats" });
    totals.append(badge(report.overlap, "Offers shared by both"));
    if (report.span !== null) totals.append(badge(report.span, "Graphemes saved in first compact offer"));
    result.replaceChildren(totals);
    const cards = [];
    for (const row of report.items) {
      const card = node("details", null, { class: "tool-offer" });
      const label = [row.title ?? "Provider offer",
        "Standard " + (row.standard ?? "—"), "Compact " + (row.compact ?? "—")].join(" · ");
      card.append(node("summary", label), formTable(row, report.locale));
      if (row.approved) card.append(node("p", "Matches the approved wording.", { class: "tool-muted" }));
      cards.push(card);
    }
    result.append(...cards, issues([["Product wording", report.standard], ["Compact wording", report.compact]]));
  }

  async function run() {
    if (compare.disabled) return;
    compare.disabled = exportFile.disabled = true;
    status(notice, "Comparing the two wording briefs…");
    try {
      const report = await api("/api/suggestion-compare", { locale, key });
      if (!panel.isConnected) return;
      active = report;
      draw(active);
      status(notice, "Both briefs checked against revision " + active.revision + ".");
      exportFile.disabled = false;
    } catch (error) {
      if (panel.isConnected) status(notice, error.message, true);
    } finally {
      compare.disabled = false;
    }
  }
  return panel;
}
