import { messages, screens } from "../contract/lightbox.mjs";
import { compareBriefControl } from "./brief-comparison.mjs";
import { badge, button, configureDialog, label, node, select, status, table } from "./widgets.mjs";

function t(locale, text) {
  return node("bdi", text || "—", { lang: locale });
}

function offerPanel(offer, locale) {
  const card = node("section", null, { class: "tool-offer" });
  const notice = !offer.valid ? "Contract mismatch"
    : offer.repeated ? "Repeats another candidate" : offer.identical ? "Matches the approved wording" : "Different wording";
  card.append(node("h4", offer.note || offer.id), node("p", notice, { class: "tool-muted" }),
    table(["Branch", "Candidate", "Approved", "Grapheme count"], offer.branches.map(row =>
      [row.branch, t(locale, row.candidate), t(locale, row.approved),
        row.compared === null ? row.chars : row.chars + " / " + row.compared])));
  if (offer.issues.length) {
    const issues = node("ul");
    for (const issue of offer.issues) issues.append(node("li", [issue.branch, issue.detail].filter(Boolean).join(" · ")));
    card.append(issues);
  }
  return card;
}

export function suggestionLab(dialog, locale, endpoint, go) {
  let current;
  let selected;
  let request = 0;
  const page = select([["", "All screens"], ...Object.entries(screens).map(([id, screen]) => [id, screen.label])]);
  const mode = select([["standard", "Product wording"], ["compact", "Compact wording"]]);
  const toolbar = node("div", null, { class: "tool-controls" });
  const run = button("Assess suggestions", check, "primary");
  toolbar.append(label("Screen", page), label("Brief", mode), run);
  const notice = node("p", null, { role: "status" });
  const stats = node("div", null, { class: "tool-stats" });
  const split = node("div", null, { class: "tool-split" });
  const result = node("div");
  const candidate = node("div");
  split.append(result, candidate);
  configureDialog(dialog, "Suggestion lab", "Assess the active provider on actual Lightbox messages before choosing wording in the editor.");
  dialog.append(toolbar, notice, stats, split);

  function show(row) {
    selected = row.key;
    candidate.replaceChildren(node("h3", row.key), node("p", messages[row.key].context, { class: "tool-muted" }));
    if (row.error) candidate.append(node("p", row.error));
    else if (!row.offers.length) candidate.append(node("p", "The current provider did not offer candidates for this message."));
    for (const offer of row.offers) candidate.append(offerPanel(offer, current.locale));
    candidate.append(button("Open in translation editor", () => {
      if (go({ locale, key: row.key, screen: page.value || undefined, brief: mode.value })) dialog.close();
    }));
    candidate.append(compareBriefControl(locale, row.key, endpoint));
    for (const trigger of result.querySelectorAll("button")) {
      trigger.setAttribute("aria-pressed", String(trigger.textContent === selected));
    }
  }

  function draw() {
    stats.replaceChildren(badge(current.rows.length, "Messages"),
      badge(current.distinct, "Distinct valid offers"), badge(current.invalid, "Contract mismatches"),
      badge(current.empty, "Without offers"));
    result.replaceChildren(table(["Message", "Valid", "Distinct", "Shortest longest form"], current.rows.map(row => [
      button(row.key, () => show(row)), row.valid, row.distinct, row.short,
    ])));
    if (current.rows.length) show(current.rows.find(row => row.key === selected) ?? current.rows[0]);
  }

  async function check() {
    const sequence = ++request;
    const keys = page.value ? [...new Set(screens[page.value].slots.map(slot => slot.key))] : Object.keys(messages);
    run.disabled = page.disabled = mode.disabled = true;
    status(notice, "Checking branches from the current provider…");
    try {
      const result = await endpoint("/api/suggestion-review", { locale, keys, brief: mode.value });
      if (sequence !== request || !dialog.open || !notice.isConnected) return;
      current = result;
      draw();
      status(notice, "Checked suggestions against approved wording at workspace revision " + result.revision + ".");
    } catch (error) {
      if (sequence === request) status(notice, error.message, true);
    } finally {
      if (sequence === request) run.disabled = page.disabled = mode.disabled = false;
    }
  }
}
