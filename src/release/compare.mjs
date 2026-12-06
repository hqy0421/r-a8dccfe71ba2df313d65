import { branchesFor } from "../contract/index.mjs";
import { locales, messages, project, screens } from "../contract/lightbox.mjs";
import { loadCatalog } from "../runtime/messages.mjs";

const catalogSize = 500_000;

export function parseRelease(text, name) {
  if (typeof text !== "string" || text.length > catalogSize) throw new Error("Catalog file is too large.");
  const document = JSON.parse(text.replace(/^\uFEFF/u, ""));
  const runtime = loadCatalog(document);
  return {
    title: name, project, locale: runtime.locale, direction: locales[runtime.locale].dir,
    version: document.revision, runtime,
  };
}

function slotsFor(key) {
  return Object.entries(screens).flatMap(([name, screen]) => screen.slots
    .filter(slot => slot.key === key).map(slot => ({ page: name, screen: screen.label, slot: slot.name })));
}

function formsFor(locale, key, source, target) {
  return branchesFor(key, locale).map(branch => ({
    branch,
    old: source[branch] ?? "", current: target[branch] ?? "",
    change: source[branch] !== target[branch],
  }));
}

export function diffCatalog(previous, current) {
  if (previous.locale !== current.locale) throw new Error("Choose two catalogs for the same language.");
  const { locale } = current;
  const rows = Object.entries(messages).map(([key, record]) => {
    const forms = formsFor(locale, key, previous.runtime.entries[key], current.runtime.entries[key]);
    const places = slotsFor(key);
    return { key, context: record.context, forms, changed: forms.filter(entry => entry.change).length, places };
  });
  const modified = rows.filter(item => item.changed);
  const screensAffected = new Set(modified.flatMap(item => item.places.map(slot => slot.page)));
  return {
    previous: { name: previous.title, version: previous.version },
    current: { name: current.title, version: current.version },
    language: locales[locale].label, locale, rows,
    changed: modified.length, touchedScreens: screensAffected.size,
    changedForms: modified.reduce((total, item) => total + item.changed, 0),
  };
}

export function changeRows(report, screen, query, modified = true) {
  const search = query.toLocaleLowerCase().trim();
  return report.rows.filter(row => (!modified || row.changed > 0) &&
    (!screen || row.places.some(place => place.page === screen)) &&
    (!search || [row.key, row.context, ...row.forms.flatMap(line => [line.old, line.current])]
      .some(value => value.toLocaleLowerCase().includes(search))));
}

function cell(value) {
  const text = String(value ?? "");
  return '"' + (/^[\t\r\n ]*[=+@-]/u.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
}

export function comparisonCSV(report, rows) {
  const headings = ["Language", "Previous revision", "Candidate revision", "Message", "Screen",
    "Branch", "Previous wording", "Candidate wording", "Changed"];
  const values = rows.flatMap(row => {
    const screens = [...new Set(row.places.map(place => place.screen))].join(" / ");
    return row.forms.map(form => [report.language, report.previous.version, report.current.version, row.key,
      screens, form.branch, form.old, form.current, form.change ? "yes" : "no"]);
  });
  return "\uFEFF" + [headings, ...values].map(row => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
