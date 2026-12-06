import { branchesFor, inspectMessage, tokens } from "../contract/index.mjs";
import { locales, messages, profiles, screens } from "../contract/lightbox.mjs";
import { resolveMessage } from "../runtime/messages.mjs";

const whitespace = {
  "\u00a0": "No-break space",
  "\u2007": "Figure space",
  "\u2009": "Thin space",
  "\u202f": "Narrow no-break space",
  "\u2028": "Line separator",
  "\u2029": "Paragraph separator",
  "\u200b": "Zero-width space",
  "\u200c": "Zero-width non-joiner",
  "\u200d": "Zero-width joiner",
  "\u200e": "Left-to-right mark",
  "\u200f": "Right-to-left mark",
  "\u202a": "Left-to-right embedding",
  "\u202b": "Right-to-left embedding",
  "\u202c": "Pop directional formatting",
  "\u202d": "Left-to-right override",
  "\u202e": "Right-to-left override",
  "\u2066": "Left-to-right isolate",
  "\u2067": "Right-to-left isolate",
  "\u2068": "First-strong isolate",
  "\u2069": "Pop directional isolate",
};

export function showCodepoint(value) {
  return "U+" + value.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
}

export function markCharacters(text) {
  return [...text].flatMap((value, index) => {
    const name = whitespace[value];
    return name ? [{ index: index + 1, name, code: showCodepoint(value) }] : [];
  });
}

function details(locale, text) {
  const codepoints = [...text].length;
  const glyphs = [...new Intl.Segmenter(locale, { granularity: "grapheme" }).segment(text)].length;
  const parameters = new Map();
  const groups = tokens(text).map(part => {
    if (part.name) {
      parameters.set(part.name, (parameters.get(part.name) ?? 0) + 1);
      return { kind: "variable", display: "{" + part.name + "}" };
    }
    return { kind: "text", display: part.text };
  });
  return { units: text.length, codepoints, glyphs, parameters: [...parameters], groups, characters: markCharacters(text) };
}

export function inspectFormRows(locale, key, draft) {
  const required = branchesFor(key, locale);
  const issues = inspectMessage(key, locale, draft);
  const rows = required.map(branch => {
    const text = draft?.[branch] ?? "";
    return { branch, text, ...details(locale, text),
      errors: issues.filter(issue => issue.branch === branch).map(issue => issue.detail) };
  });
  return { locale, direction: locales[locale].dir, key, rows, issues };
}

export function inspectResolved(locale, key, forms, profile, count) {
  if (!Object.hasOwn(profiles, profile) || !Number.isSafeInteger(count) || count < 0) {
    throw new Error("Choose example arguments and a non-negative photo count.");
  }
  const formIssues = inspectMessage(key, locale, forms);
  const catalog = { locale, entries: formIssues.length ? {} : { [key]: forms } };
  const args = { ...profiles[profile], count };
  const record = resolveMessage(catalog, key, args);
  const type = Object.entries(messages[key].args).map(([name, type]) => ({ name, type, value: args[name] }));
  return { ...record, kinds: type, ...details(record.locale, record.text) };
}

export function usages(key) {
  return Object.entries(screens).flatMap(([id, screen]) => screen.slots.filter(slot => slot.key === key)
    .map(slot => ({ id, title: screen.label, slot: slot.name, tag: slot.element,
      conditional: Boolean(slot.afterConfirm) })));
}

const exampleCounts = [0, 1, 2, 3, 4, 5, 10, 11, 20, 21, 99, 100, 101, 102, 1000, 1_000_000];

export function branchExamples(locale, key, forms, profile) {
  if (!messages[key].plural) return [];
  const needed = branchesFor(key, locale);
  const result = new Map(needed.map(name => [name, []]));
  const selection = new Intl.PluralRules(locale);
  for (const count of exampleCounts) {
    const branch = selection.select(count);
    const readings = result.get(branch);
    if (readings.length < 2) readings.push({ count, sample: inspectResolved(locale, key, forms, profile, count) });
  }
  return [...result].map(([branch, readings]) => ({ branch, readings }));
}
