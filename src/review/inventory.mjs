import { branchesFor, inspectMessage } from "../contract/index.mjs";
import { messageManifest } from "../contract/brief.mjs";
import { locales, screens, targets } from "../contract/lightbox.mjs";

function equalForms(left, right, keys) {
  if (!left || !right) return false;
  return keys.every(key => left[key] === right[key]);
}

export function stateFor(row, key, locale) {
  const expected = branchesFor(key, locale);
  const draft = row?.draft ?? null;
  const live = row?.approved ?? null;
  if (!draft && !live) return "empty";
  if (draft && inspectMessage(key, locale, draft).length) return "needs-fix";
  if (!live) return "draft";
  if (draft && !equalForms(draft, live.forms, expected)) return "changed";
  return "approved";
}

function measure(rows) {
  const counts = { empty: 0, "needs-fix": 0, draft: 0, changed: 0, approved: 0 };
  const totals = { messages: rows.length, releaseReady: 0, validDrafts: 0, branches: 0 };
  for (const row of rows) {
    counts[row.state]++;
    totals.releaseReady += Number(row.releaseReady);
    totals.validDrafts += Number(row.draftValid);
    totals.branches += row.branches.length;
  }
  return { ...totals, counts };
}

export function inventory(workspace, locale) {
  if (!targets.includes(locale)) throw new Error("Choose a supported translation language.");
  const rows = messageManifest(locale).map((manifest) => {
    const row = workspace.rows[locale][manifest.key];
    const issues = row?.draft ? inspectMessage(manifest.key, locale, row.draft) : [];
    const changedForms = manifest.branches.filter(branch => row?.draft?.[branch] !== row?.approved?.forms?.[branch]);
    return {
      ...manifest, state: stateFor(row, manifest.key, locale), releaseReady: Boolean(row?.approved),
      draftValid: row?.draft !== null && row?.draft !== undefined && issues.length === 0,
      visited: row?.approved?.revision ?? null, changedForms, issues,
    };
  });
  return {
    locale, language: locales[locale].label, revision: workspace.revision,
    rows, total: measure(rows),
    screens: Object.entries(screens).map(([id, screen]) => ({
      id, label: screen.label, ...measure(rows.filter(row => row.places.some(slot => slot.screen === id))),
    })),
  };
}

export function searchRows(data, { screen = "", state = "", query = "" } = {}) {
  const needle = query.trim().normalize("NFKC").toLocaleLowerCase();
  return data.rows.filter(row =>
    (!screen || row.places.some(place => place.screen === screen)) &&
    (!state || row.state === state) &&
    (!needle || [row.key, row.context, ...Object.values(row.source)].some(label =>
      label.normalize("NFKC").toLocaleLowerCase().includes(needle))));
}
