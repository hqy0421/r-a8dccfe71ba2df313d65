import { locales, messages, project } from "../contract/lightbox.mjs";
import { inspectMessage } from "../contract/index.mjs";
import { approvedMessages, ReviewError } from "../review/workspace.mjs";
import { loadCatalog, schema } from "../runtime/messages.mjs";

export function buildCatalog(state, locale) {
  const entries = approvedMessages(state, locale);
  const issues = [];
  for (const key of Object.keys(messages)) {
    if (!Object.hasOwn(entries, key)) {
      issues.push({ key, detail: "No approved translation." });
      continue;
    }
    issues.push(...inspectMessage(key, locale, entries[key]).map((issue) => ({ key, ...issue })));
  }
  if (issues.length) throw new ReviewError(422, "The catalog is not ready for export.", issues);
  const document = { schema, project, locale, dir: locales[locale].dir, revision: state.revision, messages: entries };
  loadCatalog(document);
  return document;
}
