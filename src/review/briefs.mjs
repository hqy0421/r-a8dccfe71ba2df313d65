import { reviewBrief } from "../contract/brief.mjs";

const key = "tilelingo.review-briefs.v1";
const limit = 24;
const bytes = 42_000;

function cleanRecord(row) {
  const validTime = value => typeof value === "string" && Number.isFinite(Date.parse(value));
  if (typeof row?.id !== "string" || !/^[a-f0-9-]{36}$/u.test(row.id) || !validTime(row.created) || !validTime(row.changed)) {
    throw new Error("A saved brief has no valid identifier or date.");
  }
  return { id: row.id, created: row.created, changed: row.changed, data: reviewBrief(row.data) };
}

export function briefStore(storage, now = () => new Date()) {
  function read() {
    const current = storage.getItem(key);
    if (current === null) return [];
    if (current.length > bytes) throw new Error("The brief library is too large.");
    const library = JSON.parse(current);
    if (library.version !== 1 || !Array.isArray(library.records) || library.records.length > limit) {
      throw new Error("The brief library is not a supported document.");
    }
    const identifiers = new Set();
    return library.records.map(entry => {
      const result = cleanRecord(entry);
      if (identifiers.has(result.id)) throw new Error("The brief library contains a repeated identifier.");
      identifiers.add(result.id);
      return result;
    });
  }

  function commit(records) {
    const body = JSON.stringify({ version: 1, records });
    if (records.length > limit || body.length > bytes) throw new Error("Remove an old brief before saving a new one.");
    storage.setItem(key, body);
    return records;
  }

  return {
    list() {
      return read().sort((a, b) => b.changed.localeCompare(a.changed) || a.id.localeCompare(b.id));
    },
    put(raw, original) {
      const data = reviewBrief(raw);
      const records = read();
      const date = now().toISOString();
      if (original) {
        const index = records.findIndex(row => row.id === original.id);
        if (index < 0 || records[index].changed !== original.changed) {
          throw new Error("This brief changed in another window. Open the saved version again.");
        }
        records[index] = { ...records[index], changed: date, data };
        commit(records);
        return records[index];
      }
      const id = Array.from(crypto.getRandomValues(new Uint8Array(18)), value => value.toString(16).padStart(2, "0")).join("");
      const record = { id, created: date, changed: date, data };
      commit([...records, record]);
      return record;
    },
    remove(id, version) {
      const records = read();
      const target = records.find(row => row.id === id);
      if (!target || target.changed !== version) throw new Error("Open the current brief again before removing it.");
      commit(records.filter(row => row.id !== id));
    },
  };
}
