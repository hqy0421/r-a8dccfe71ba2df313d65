import { locales } from "../contract/lightbox.mjs";
import { reviewWords, terminologyGuide } from "../suggest/lexicon.mjs";
import { badge, button, configureDialog, field, label, node, select, status, table } from "./widgets.mjs";

function highlight(text, spans, locale) {
  const row = node("bdi", null, { lang: locale, dir: locales[locale].dir });
  let cursor = 0;
  for (const { start, end } of spans) {
    row.append(document.createTextNode(text.slice(cursor, start)), node("mark", text.slice(start, end)));
    cursor = end;
  }
  row.append(document.createTextNode(text.slice(cursor)));
  return row;
}

function renderExample(key, item, locale, edit) {
  const card = node("article", null, { class: "tool-section" });
  const title = node("div", null, { class: "tool-heading" });
  title.append(node("h3", key), button("Open editor", edit));
  card.append(title, node("p", item.context), table(
    ["Matched branch", "Phrase in context"],
    item.hits.map(hit => [hit.branch, highlight(hit.text, hit.spans, item.contains)]),
  ));
  card.append(table(["Target branch", "Current wording"], item.forms.map(form =>
    [form.branch, node("bdi", form.text || "No wording saved", { lang: locale })])));
  return card;
}

export function lookupDialog(dialog, workspace, locale, go) {
  const direction = select([["source", "English source"], ["target", locales[locale].label + " translation"]]);
  const form = node("form");
  const fieldRow = node("div", null, { class: "tool-controls" });
  const query = field("search", "", { maxlength: 64, placeholder: "Type a word or phrase" });
  const mode = select([["approved", "Approved wording"], ["draft", "Drafts where available"]]);
  const submit = node("button", "Find wording", { type: "submit", class: "primary" });
  fieldRow.append(label("Search", query), label("Look in", direction), label("Translation text", mode), submit);
  const examples = node("div", null, { class: "tool-actions" });
  const notice = node("p", null, { role: "status" });
  const groups = node("div");
  const statline = node("div", null, { class: "tool-stats" });
  form.append(fieldRow, examples);
  configureDialog(dialog, "Wording lookup", "Find examples of a phrase across Lightbox messages and compare the saved target branches.");
  dialog.append(form, notice, statline, groups);

  function examplesFor() {
    const words = direction.value === "source" ? ["album", "photo", "share", "open"] : terminologyGuide(locale);
    examples.replaceChildren(...words.map(word => button(word, () => { query.value = word; run(); })));
  }

  function run() {
    try {
      const rows = reviewWords(workspace, { locale, query: query.value, direction: direction.value, mode: mode.value });
      status(notice, rows.length ? "Found matching wording." : "No matching words in this set of messages.");
      groups.replaceChildren(...rows.map(item => renderExample(item.key, item, locale, () => {
        if (go({ locale, key: item.key })) dialog.close();
      })));
      statline.replaceChildren(badge(rows.length, "Messages"), badge(rows.reduce((total, item) =>
        total + item.hits.reduce((sum, branch) => sum + branch.spans.length, 0), 0), "Phrase occurrences"));
    } catch (error) {
      statline.replaceChildren();
      groups.replaceChildren();
      status(notice, error.message, true);
    }
  }

  form.addEventListener("submit", event => { event.preventDefault(); run(); });
  direction.addEventListener("change", () => { examplesFor(); if (query.value.trim()) run(); });
  mode.addEventListener("change", () => { if (query.value.trim()) run(); });
  examplesFor();
}
