import { branchFor, inspectMessage } from "../contract/index.mjs";
import { messages, profiles, screens } from "../contract/lightbox.mjs";
import { renderScreen } from "../runtime/screen.mjs";
import { makeScene, measureScreen, widths } from "./scenes.mjs";

const branches = {
  ar: [0, 1, 2, 3, 11, 100],
  fr: [0, 1, 2, 1_000_000],
};

function retain(values, allowed, label) {
  const valueset = new Set(values);
  if (!valueset.size || [...valueset].some(item => !Object.hasOwn(allowed, item))) {
    throw new Error("Choose at least one valid " + label + ".");
  }
  return Object.keys(allowed).filter(item => valueset.has(item));
}

export function matrixCases({ locale, pages, sizes, examples, brief, counts }) {
  if (!Object.hasOwn(branches, locale)) throw new Error("Choose a translation language.");
  const screenIds = retain(pages, screens, "screen");
  const profilesFound = retain(examples, profiles, "argument profile");
  const widthIds = retain(sizes, widths, "viewport");
  const selected = counts?.length ? [...new Set(counts)] : branches[locale];
  if (selected.length > 8 || selected.some(value => !Number.isSafeInteger(value) || value < 0 || value > 1_000_000)) {
    throw new Error("Enter up to eight whole photo counts below or equal to one million.");
  }
  const ordered = [...selected].sort((a, b) => a - b);
  const cases = [];
  for (const screen of screenIds) {
    const needsCount = screens[screen].slots.some(({ key }) => Boolean(messages[key].plural));
    for (const viewport of widthIds) {
      for (const profile of profilesFound) {
        for (const count of needsCount ? ordered : ordered.slice(0, 1)) {
          const scene = makeScene({ screen, viewport, profile, count });
          const id = [screen, viewport, profile, count].join("/");
          cases.push({ id, screen, viewport, profile, count, brief, scene: { ...scene, confirmed: true } });
        }
      }
    }
  }
  return cases;
}

export function approvedPreview(state, locale, draftKey) {
  const entries = {};
  for (const [key, row] of Object.entries(state.rows[locale])) {
    const forms = row.draft;
    if (key === draftKey && forms && !inspectMessage(key, locale, forms).length) entries[key] = { ...forms };
    else if (row.approved) entries[key] = { ...row.approved.forms };
  }
  return { entries, locale };
}

function readPanel(stage, catalog, record) {
  const panel = renderScreen(stage, catalog, record.scene, () => {});
  const all = measureScreen(panel);
  const messages = [...panel.querySelectorAll("[data-slot]")];
  return all.map((cell, index) => ({ ...cell, text: messages[index].textContent }));
}

export function runProof(stage, primary, baseline, cases) {
  const results = [];
  for (const check of cases) {
    const prior = new Map(readPanel(stage, baseline, check).map(row => [row.slot, row]));
    for (const actual of readPanel(stage, primary, check)) {
      const old = prior.get(actual.slot);
      results.push({
        screen: check.screen, viewport: check.viewport, profile: check.profile, count: check.count, caseId: check.id,
        ...actual, oldOver: old?.over ?? 0, oldText: old?.text ?? "",
        changed: actual.text !== old?.text || actual.locale !== old?.locale,
      });
    }
  }
  stage.replaceChildren();
  return results;
}

export function digestProof(rows) {
  const over = rows.filter(item => item.over > 0);
  const grouping = new Map();
  for (const row of over) {
    const key = [row.screen, row.slot].join("/");
    const existing = grouping.get(key) ?? { key, label: row.slot, rows: 0, max: 0 };
    existing.rows++;
    existing.max = Math.max(existing.max, row.over);
    grouping.set(key, existing);
  }
  return {
    examined: new Set(rows.map(item => item.caseId)).size, slots: rows.length, total: over.length,
    newOverflow: over.filter(row => row.oldOver === 0).length,
    improved: rows.filter(row => row.over < row.oldOver).length,
    affected: [...grouping.values()].sort((a, b) => b.max - a.max || a.key.localeCompare(b.key)),
  };
}

export function representativeCounts(key, locale) {
  const seen = new Set();
  return branches[locale].filter(count => {
    const name = branchFor(key, locale, { count });
    if (seen.has(name)) return false;
    seen.add(name);
    return true;
  });
}
