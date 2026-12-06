import { branchFor, hasLocale, hasMessage, inspectMessage, isRecord, tokens, validateArgs } from "../contract/index.mjs";
import { locales, messages, project } from "../contract/lightbox.mjs";

export const schema = "tilelingo.messages.v1";

export function loadCatalog(doc) {
  if (!isRecord(doc) || doc.schema !== schema || doc.project !== project ||
      !hasLocale(doc.locale) || doc.dir !== locales[doc.locale].dir ||
      !Number.isSafeInteger(doc.revision) || doc.revision < 0 || !isRecord(doc.messages)) {
    throw new TypeError("Unrecognized Lightbox message catalog");
  }
  for (const key of Object.keys(doc.messages)) {
    if (!hasMessage(key)) throw new TypeError("Unexpected catalog key: " + key);
  }
  for (const key of Object.keys(messages)) {
    if (inspectMessage(key, doc.locale, doc.messages[key]).length) {
      throw new TypeError("Invalid or missing catalog message: " + key);
    }
  }
  return { locale: doc.locale, entries: structuredClone(doc.messages) };
}

export function resolveMessage(catalog, key, args) {
  if (!hasMessage(key)) throw new RangeError("Unknown message: " + key);
  validateArgs(key, args);
  const translated = Object.hasOwn(catalog.entries, key);
  const locale = translated ? catalog.locale : "en";
  const forms = translated ? catalog.entries[key] : messages[key].source;
  const branch = branchFor(key, locale, args);
  const text = tokens(forms[branch]).map((part) => {
    if ("text" in part) return part.text;
    const value = args[part.name];
    return typeof value === "number" ? new Intl.NumberFormat(locale, { numberingSystem: locales[locale].numberingSystem }).format(value) : value;
  }).join("");
  return { text, locale, branch, dir: locales[locale].dir, origin: translated ? "translation" : "source" };
}
