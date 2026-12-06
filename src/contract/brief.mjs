import { branchesFor, hasMessage, isRecord } from "./index.mjs";
import { locales, messages, profiles, screens, targets } from "./lightbox.mjs";

export const bands = Object.freeze({
  standard: { label: "Standard wording", width: "standard" },
  compact: { label: "Compact wording", width: "compact" },
});

function short(value, label, limit, optional = false) {
  if (typeof value !== "string" || (!optional && value.trim() === "") ||
      Array.from(value).length > limit || /[\u0000-\u001f\u007f]/u.test(value)) {
    throw new Error(label + " must be one line of up to " + limit + " characters.");
  }
  return value.trim();
}

function pick(map, input, noun) {
  if (typeof input !== "string" || !Object.hasOwn(map, input)) throw new Error("Unknown " + noun + ".");
  return input;
}

export function messageManifest(locale) {
  if (!targets.includes(locale)) throw new Error("Unknown target language.");
  const used = new Map();
  for (const [name, configuration] of Object.entries(screens)) {
    for (const slot of configuration.slots) {
      if (!used.has(slot.key)) used.set(slot.key, []);
      used.get(slot.key).push({ screen: name, title: configuration.label, slot: slot.name, element: slot.element,
        afterConfirm: Boolean(slot.afterConfirm), leadsTo: slot.next ?? null });
    }
  }
  return Object.entries(messages).map(([key, record]) => ({
    key, context: record.context, role: record.role, props: { ...record.args }, source: { ...record.source },
    branches: branchesFor(key, locale), places: used.get(key) ?? [],
  }));
}

export function reviewBrief(value) {
  if (!isRecord(value) || !targets.includes(value.locale) || !hasMessage(value.key)) {
    throw new Error("Choose a known language and message.");
  }
  const profile = pick(profiles, value.profile, "argument example");
  const mode = pick(bands, value.mode, "wording brief");
  const screen = pick(screens, value.screen, "screen");
  const where = screens[screen].slots.filter(slot => slot.key === value.key);
  if (!where.length) throw new Error("This message does not appear on that screen.");
  const count = value.count;
  if (!Number.isSafeInteger(count) || count < 0 || count > 1_000_000) throw new Error("Enter a count between 0 and 1,000,000.");
  const name = short(value.name, "Brief name", 72);
  const note = short(value.note, "Review note", 200, true);
  return {
    locale: value.locale, language: locales[value.locale].label, key: value.key, context: messages[value.key].context,
    name, note, profile, mode, screen, count, slots: where.map(slot => slot.name),
  };
}
