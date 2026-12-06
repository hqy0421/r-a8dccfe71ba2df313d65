import { locales, screens } from "../contract/lightbox.mjs";
import { resolveMessage } from "./messages.mjs";

export function renderScreen(container, catalog, scene, onNavigate) {
  const doc = container.ownerDocument;
  const { screen, width, args, confirmed = false } = scene;
  const panel = doc.createElement("article");
  panel.className = "lightbox";
  panel.style.inlineSize = width + "px";
  panel.dir = locales[catalog.locale].dir;
  panel.lang = catalog.locale;
  panel.dataset.screen = screen;
  for (const slot of screens[screen].slots) {
    if (slot.afterConfirm && !confirmed) continue;
    const node = doc.createElement(slot.element);
    const result = resolveMessage(catalog, slot.key, args);
    node.textContent = result.text;
    node.lang = result.locale;
    node.dir = result.dir;
    node.dataset.slot = slot.name;
    node.dataset.key = slot.key;
    node.dataset.branch = result.branch;
    node.dataset.origin = result.origin;
    if (slot.element === "button") {
      node.type = "button";
      node.addEventListener("click", () => {
        if (slot.next) onNavigate(slot.next);
        if (slot.confirm) renderScreen(container, catalog, { ...scene, confirmed: true }, onNavigate);
      });
    }
    panel.append(node);
    if (slot.name === "album-title") {
      const swatches = doc.createElement("div");
      swatches.className = "contact-strip";
      swatches.setAttribute("aria-hidden", "true");
      swatches.append(doc.createElement("i"), doc.createElement("i"), doc.createElement("i"));
      panel.append(swatches);
    }
  }
  container.replaceChildren(panel);
  return panel;
}
