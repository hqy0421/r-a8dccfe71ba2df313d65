import { profiles, screens } from "../contract/lightbox.mjs";

export const widths = { compact: 218, standard: 356 };

export function makeScene({ screen, profile, viewport, count }) {
  if (!Object.hasOwn(screens, screen) || !Object.hasOwn(profiles, profile) ||
      !Object.hasOwn(widths, viewport) || !Number.isSafeInteger(count) || count < 0) {
    throw new RangeError("Unknown proof scene");
  }
  return { screen, width: widths[viewport], args: { ...profiles[profile], count } };
}

export function measureScreen(panel) {
  return [...panel.querySelectorAll("[data-slot]")].map((node) => {
    const inline = node.clientWidth;
    const content = node.scrollWidth;
    return {
      slot: node.dataset.slot,
      key: node.dataset.key,
      branch: node.dataset.branch,
      locale: node.lang,
      origin: node.dataset.origin,
      inline,
      content,
      over: Math.max(0, content - inline),
    };
  });
}
