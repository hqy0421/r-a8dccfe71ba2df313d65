import { hasMessage, validateArgs } from "../contract/index.mjs";
import { messages, profiles, screens } from "../contract/lightbox.mjs";
import { resolveMessage } from "./messages.mjs";

function profile(name) {
  if (!Object.hasOwn(profiles, name)) throw new Error("Unknown example arguments.");
  return profiles[name];
}

export function inspectSlot(catalog, screen, name, profileName, count) {
  if (!Object.hasOwn(screens, screen)) throw new Error("Unknown Lightbox screen.");
  const slot = screens[screen].slots.find(item => item.name === name);
  if (!slot || !hasMessage(slot.key)) throw new Error("Unknown product slot.");
  const args = { ...profile(profileName), count };
  validateArgs(slot.key, args);
  const received = resolveMessage(catalog, slot.key, args);
  const original = resolveMessage({ locale: "en", entries: {} }, slot.key, args);
  const contract = messages[slot.key];
  return {
    key: slot.key, name, screen, context: contract.context, role: contract.role,
    arguments: Object.entries(contract.args).map(([key, type]) => ({ key, type, value: args[key] })),
    received, original,
  };
}

export function sampleScreens(catalog, argumentsName, count) {
  return Object.entries(screens).map(([id, screen]) => ({
    id, title: screen.label,
    slots: screen.slots.map(slot => inspectSlot(catalog, id, slot.name, argumentsName, count)),
  }));
}
