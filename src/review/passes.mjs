import { hasMessage, isRecord } from "../contract/index.mjs";
import { screens, targets } from "../contract/lightbox.mjs";

const resource = "tilelingo.language-review-pass.v1";
const maxDocument = 140_000;
const limit = 16;

export const reviewFlags = Object.freeze({
  pending: "To review", clear: "Reviewed", wording: "Wording concern", layout: "Layout concern",
});

function text(value, max, label, optional) {
  if (typeof value !== "string" || value.length > max || !optional && !value.trim() || /[\r\n\u0000]/u.test(value)) {
    throw new Error(label + " must be a single line, up to " + max + " characters.");
  }
  return value.trim();
}

function timestamp(value) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) throw new Error("Review pass is missing a date.");
  return value;
}

export function checkPass(data) {
  if (!isRecord(data) || !targets.includes(data.locale) || !Object.hasOwn(screens, data.screen)) {
    throw new Error("Review pass must name a supported language and screen.");
  }
  if (typeof data.id !== "string" || !/^[a-z0-9-]{18,36}$/u.test(data.id) ||
      !Number.isSafeInteger(data.revision) || data.revision < 0) throw new Error("Review pass has invalid identity.");
  const required = [...new Set(screens[data.screen].slots.map(slot => slot.key))];
  if (!isRecord(data.rows) || Object.keys(data.rows).length !== required.length) {
    throw new Error("Review pass does not cover its product view.");
  }
  const rows = {};
  for (const name of required) {
    if (!isRecord(data.rows[name]) || !Object.hasOwn(reviewFlags, data.rows[name].state)) {
      throw new Error("Review pass has an invalid item status.");
    }
    rows[name] = {
      state: data.rows[name].state, note: text(data.rows[name].note, 220, "Review comment", true),
    };
  }
  return { id: data.id, version: 1, name: text(data.name, 90, "Review pass name", false),
    reviewer: text(data.reviewer, 70, "Reviewer", false), locale: data.locale, screen: data.screen,
    revision: data.revision, started: timestamp(data.started), updated: timestamp(data.updated), rows };
}

export function reviewCount(pass) {
  const hits = { pending: 0, clear: 0, wording: 0, layout: 0 };
  for (const item of Object.values(pass.rows)) hits[item.state]++;
  return { ...hits, total: Object.keys(pass.rows).length };
}

function identify() {
  return [...crypto.getRandomValues(new Uint8Array(12))].map(value => value.toString(16).padStart(2, "0")).join("");
}

export function newPass(input, revision, date = new Date()) {
  const screen = screens[input.screen];
  if (!screen) throw new Error("Choose a product screen.");
  const record = {
    ...input, id: identify(), revision, started: date.toISOString(), updated: date.toISOString(),
    rows: Object.fromEntries(screen.slots.map(row => [row.key, { state: "pending", note: "" }])),
  };
  return checkPass(record);
}

export function updatePass(record, name, result, now = new Date()) {
  const copy = checkPass(record);
  if (!hasMessage(name) || !Object.hasOwn(copy.rows, name)) throw new Error("This message is outside this review pass.");
  copy.rows[name] = result;
  copy.updated = now.toISOString();
  return checkPass(copy);
}

export function passStore(storage) {
  function rows() {
    const data = storage.getItem(resource);
    if (data === null) return [];
    if (data.length > maxDocument) throw new Error("The review history is too large.");
    const parsed = JSON.parse(data);
    if (!isRecord(parsed) || parsed.format !== 1 || !Array.isArray(parsed.entries) || parsed.entries.length > limit) {
      throw new Error("The saved review history is not supported.");
    }
    const entries = parsed.entries.map(checkPass);
    if (new Set(entries.map(entry => entry.id)).size !== entries.length) throw new Error("The review history repeats an ID.");
    return entries.sort((a, b) => b.updated.localeCompare(a.updated) || a.id.localeCompare(b.id));
  }

  function commit(records) {
    const body = JSON.stringify({ format: 1, entries: records });
    if (records.length > limit || body.length > maxDocument) throw new Error("Remove a review pass before adding one.");
    storage.setItem(resource, body);
  }

  return {
    list: rows,
    save(pass, previous) {
      const clean = checkPass(pass);
      const all = rows();
      const existing = all.find(row => row.id === clean.id);
      if ((previous && existing?.updated !== previous.updated) || (!previous && existing)) {
        throw new Error("A different window saved this pass. Open it again.");
      }
      commit([...all.filter(row => row.id !== clean.id), clean]);
      return clean;
    },
    drop(pass) {
      const all = rows();
      if (!all.some(row => row.id === pass.id && row.updated === pass.updated)) {
        throw new Error("Review pass changed; reload the records before removing it.");
      }
      commit(all.filter(row => row.id !== pass.id));
    },
  };
}
