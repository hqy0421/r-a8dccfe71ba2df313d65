import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
import { branchesFor, inspectMessage, isRecord } from "../contract/index.mjs";
import { messages, targets } from "../contract/lightbox.mjs";

export class ReviewError extends Error {
  constructor(status, detail, issues = []) {
    super(detail);
    this.status = status;
    this.issues = issues;
  }
}

function emptyWorkspace() {
  return {
    version: 1,
    revision: 0,
    rows: Object.fromEntries(targets.map((locale) => [
      locale, Object.fromEntries(Object.keys(messages).map((key) => [key, { draft: null, approved: null }])),
    ])),
  };
}

export function approvedMessages(state, locale) {
  return Object.fromEntries(Object.entries(state.rows[locale])
    .filter(([, row]) => row.approved !== null)
    .map(([key, row]) => [key, row.approved.forms]));
}

export function openWorkspace(file = null) {
  let state = file && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : emptyWorkspace();
  if (state.version !== 1 || !Number.isSafeInteger(state.revision) || !isRecord(state.rows)) {
    throw new Error("Unsupported workspace file");
  }

  function commit(next) {
    if (file) {
      mkdirSync(dirname(file), { recursive: true });
      const temp = file + "." + randomUUID() + ".tmp";
      try {
        writeFileSync(temp, JSON.stringify(next, null, 2) + "\n", { flag: "wx" });
        renameSync(temp, file);
      } finally {
        rmSync(temp, { force: true });
      }
    }
    state = next;
  }

  function change({ key, locale, forms, revision }, approve) {
    if (revision !== state.revision) {
      throw new ReviewError(409, "Workspace changed. Reload the current translations before applying your edit.");
    }
    const allowed = branchesFor(key, locale);
    if (!isRecord(forms) || Object.entries(forms).some(([branch, value]) =>
      !allowed.includes(branch) || typeof value !== "string" || value.length > 480)) {
      throw new ReviewError(422, "Expected a valid branch map with strings up to 480 characters.");
    }
    const issues = inspectMessage(key, locale, forms);
    if (approve && issues.length) throw new ReviewError(422, "Resolve the message contract errors before approval.", issues);
    const next = structuredClone(state);
    const row = next.rows[locale][key];
    row.draft = { ...forms };
    next.revision += 1;
    if (approve) row.approved = { forms: { ...forms }, revision: next.revision };
    commit(next);
    return { state: snapshot(), issues };
  }

  function snapshot() {
    return structuredClone(state);
  }

  return { snapshot, save: (payload) => change(payload, false), approve: (payload) => change(payload, true) };
}
