import { branchesFor } from "../contract/index.mjs";
import { locales, messages } from "../contract/lightbox.mjs";

const maxQuery = 64;
const lists = new Map();

function segmenter(locale) {
  if (!lists.has(locale)) lists.set(locale, new Intl.Segmenter(locale, { granularity: "word" }));
  return lists.get(locale);
}

function folds(locale, text) {
  return text.normalize("NFKC").toLocaleLowerCase(locale);
}

function words(locale, text) {
  const parts = [];
  let insideVariable = false;
  for (const item of segmenter(locale).segment(text)) {
    const { segment, isWordLike, index } = item;
    if (segment === "{") insideVariable = true;
    else if (segment === "}") insideVariable = false;
    else if (isWordLike && !insideVariable) parts.push({ token: folds(locale, segment), index, end: index + segment.length });
  }
  return parts;
}

function phrase(locale, text) {
  const result = words(locale, text.trim());
  if (text.length > maxQuery || result.length > 5) throw new Error("Use up to five words and 64 characters.");
  return result.map(entry => entry.token);
}

function positions(locale, text, expected) {
  const segments = words(locale, text);
  const spans = [];
  for (let index = 0; index <= segments.length - expected.length; index++) {
    const candidate = segments.slice(index, index + expected.length);
    if (candidate.every((item, part) => item.token === expected[part])) {
      const start = candidate[0].index;
      const end = candidate.at(-1).end;
      if (!spans.length || spans.at(-1).end <= start) spans.push({ start, end });
    }
  }
  return spans;
}

export function reviewWords(workspace, { locale, query, direction, mode }) {
  if (!Object.hasOwn(locales, locale) || !workspace.rows[locale] || !["source", "target"].includes(direction) ||
      !["approved", "draft"].includes(mode)) throw new Error("Choose a language and text source.");
  const reading = direction === "source" ? "en" : locale;
  const expected = phrase(reading, query);
  if (!expected.length) return [];
  const output = [];
  for (const [key, definition] of Object.entries(messages)) {
    const row = workspace.rows[locale][key];
    const forms = mode === "draft" ? row.draft ?? row.approved?.forms : row.approved?.forms;
    const targetForms = branchesFor(key, locale);
    const entries = direction === "source" ? Object.entries(definition.source)
      : targetForms.map(branch => [branch, forms?.[branch] ?? ""]);
    const hits = entries.flatMap(([branch, text]) => {
      const spans = positions(reading, text, expected);
      return spans.length ? [{ branch, text, spans }] : [];
    });
    if (hits.length) {
      output.push({ key, context: definition.context, role: definition.role, hits, contains: reading,
        forms: targetForms.map(branch => ({ branch, text: forms?.[branch] ?? "" })) });
    }
  }
  return output;
}

export function terminologyGuide(locale) {
  const names = new Map([
    ["fr", ["Album", "Photos", "Sélection", "Partager"]],
    ["ar", ["ألبوم", "صورة", "صور", "مشاركة"]],
  ]);
  return names.get(locale) ?? [];
}
