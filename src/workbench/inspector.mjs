import { locales, messages, profiles } from "../contract/lightbox.mjs";
import { branchExamples, inspectFormRows, inspectResolved, usages } from "../proof/inspector.mjs";
import { badge, button, configureDialog, field, label, node, saveFile, select, status, table } from "./widgets.mjs";

function tokens(details) {
  const row = node("p", null, { class: "tool-tokens" });
  for (const item of details.groups) {
    if (item.kind === "variable") row.append(node("code", item.display));
    else row.append(node("span", item.display));
  }
  return row;
}

function specialCharacters(characters) {
  if (!characters.length) return node("p", "No special spaces or direction controls in this form.", { class: "tool-muted" });
  return table(["Position", "Character", "Code point"], characters.map(item => [item.index, item.name, item.code]));
}

function measures(row) {
  const totals = node("div", null, { class: "tool-stats" });
  totals.append(badge(row.glyphs, "Graphemes"), badge(row.codepoints, "Code points"),
    badge(row.units, "UTF-16 units"), badge(row.parameters.length, "Placeholder names"));
  return totals;
}

function variables(row, names) {
  const present = new Map(row.parameters);
  const known = new Set(names);
  const pending = row.parameters.filter(item => !known.has(item[0]));
  return table(["Placeholder", "Occurrences", "Contract"], [
    ...names.map(name => ["{" + name + "}", present.get(name) ?? 0, "Expected"]),
    ...pending.map(([name, count]) => ["{" + name + "}", count, "Unknown"]),
  ]);
}

export function comparisonJSON(report, resolved, context, edited) {
  return JSON.stringify({ locale: report.locale, context, edited, forms: report.rows.map(row => ({
    branch: row.branch, text: row.text, problems: row.errors, markers: row.characters, graphemes: row.glyphs,
  })), example: { branch: resolved.branch, locale: resolved.locale, direction: resolved.dir,
    text: resolved.text, arguments: resolved.kinds } }, null, 2) + "\n";
}

export function stringInspector(dialog, context, forms) {
  const { key, locale } = context;
  const all = inspectFormRows(locale, key, forms);
  const branch = select(all.rows.map(item => [item.branch, item.branch]));
  const formPanel = node("section", null, { class: "tool-section" });
  const resolvedPanel = node("section", null, { class: "tool-section" });
  const notice = node("p", null, { role: "status" });
  const reads = node("div", null, { class: "tool-split" });
  const examples = node("div", null, { class: "tool-section" });
  const selections = node("div", null, { class: "tool-controls" });
  const profile = select(Object.keys(profiles).map(id => [id, id]), context.profile);
  const count = field("number", context.count, { min: 0, max: 1_000_000, step: 1 });
  const save = button("Download string report", () => {
    try {
      const resolved = sample();
      saveFile("tilelingo-string-report.json",
        comparisonJSON(all, resolved, { ...context, profile: profile.value, count: count.valueAsNumber },
          "active editor"), "application/json");
    } catch (error) {
      status(notice, error.message, true);
    }
  });
  configureDialog(dialog, "String inspector", "Inspect one editor message, its variable contract and the text shown with real example values.", [save]);
  selections.append(label("Draft branch", branch), label("Example values", profile), label("Photo count", count));
  reads.append(formPanel, resolvedPanel);
  const places = table(["Screen", "Slot", "HTML element", "When shown"], usages(key).map(place => [
    place.title, place.slot, place.tag, place.conditional ? "After confirmation" : "On open",
  ]));
  dialog.append(node("p", key + " · " + messages[key].context, { class: "tool-muted" }), selections, notice, reads, examples,
    node("h3", "Where this message appears"), places);

  function sample() {
    return inspectResolved(locale, key, forms, profile.value, count.valueAsNumber);
  }

  function assembleDraft(row) {
    const fragment = node("div");
    const drafts = tokens(row);
    drafts.lang = locale;
    drafts.dir = locales[locale].dir;
    fragment.append(node("h3", "Editor form · " + row.branch), drafts, measures(row));
    const expected = Object.keys(messages[key].args);
    if (expected.length || row.parameters.length) fragment.append(variables(row, expected));
    if (row.errors.length) {
      const concerns = node("ul");
      for (const issue of row.errors) concerns.append(node("li", issue));
      fragment.append(concerns);
    }
    fragment.append(specialCharacters(row.characters));
    return fragment;
  }

  function examplesFor() {
    const available = branchExamples(locale, key, forms, profile.value);
    examples.hidden = !available.length;
    if (!available.length) return;
    const rows = available.flatMap(entry => entry.readings.map(({ count: value, sample }) => [
      entry.branch, value, sample.branch, node("bdi", sample.text, { lang: sample.locale, dir: sample.dir }),
      button("Show count " + value, () => {
        count.value = value;
        show();
        count.focus();
      }),
    ]));
    const help = node("p", "Each example uses the same argument profile as above. Target and displayed forms can differ when English source is shown.",
      { class: "tool-muted" });
    examples.replaceChildren(node("h3", "Plural examples"), help,
      table(["Target branch", "Count", "Displayed branch", "Text", ""], rows));
  }

  function show() {
    const row = all.rows.find(item => item.branch === branch.value);
    formPanel.replaceChildren(assembleDraft(row));
    try {
      const actual = sample();
      status(notice, actual.locale === locale ? "" : "The active editor forms do not meet the contract. The example shows English source text.");
      const preview = node("p", actual.text, { class: "tool-resolved", dir: actual.dir, lang: actual.locale });
      resolvedPanel.replaceChildren(node("h3", "Rendered branch · " + actual.branch), preview, measures(actual));
      if (actual.kinds.length) resolvedPanel.append(table(["Name", "Type", "Example"], actual.kinds.map(item =>
        [item.name, item.type, node("bdi", String(item.value))])));
      resolvedPanel.append(specialCharacters(actual.characters));
      save.disabled = false;
    } catch (error) {
      status(notice, error.message, true);
      resolvedPanel.replaceChildren();
      save.disabled = true;
    }
  }
  for (const control of [branch, profile, count]) control.addEventListener("input", show);
  profile.addEventListener("change", examplesFor);
  examplesFor();
  show();
}
