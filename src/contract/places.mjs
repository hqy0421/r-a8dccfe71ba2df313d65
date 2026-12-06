import { messages, screens } from "./lightbox.mjs";

function readableSlot(slot) {
  return slot.name.replaceAll("-", " ");
}

export function describeSlot(slot, screenId) {
  const configuration = screens[screenId];
  const target = slot.next && Object.hasOwn(screens, slot.next) ? screens[slot.next] : null;
  const opens = target ? target.label : null;
  return {
    screen: screenId,
    screenLabel: configuration.label,
    slot: slot.name,
    element: slot.element,
    next: slot.next ?? null,
    opens,
    afterConfirm: Boolean(slot.afterConfirm),
    action: opens ? "Opens the " + opens : slot.confirm ? "Confirms the action" : null,
    position: configuration.label + " · " + readableSlot(slot) + " (" + slot.element + ")",
  };
}

export function placesFor(key) {
  const found = [];
  for (const [id, configuration] of Object.entries(screens)) {
    for (const slot of configuration.slots) {
      if (slot.key === key) found.push(describeSlot(slot, id));
    }
  }
  return found;
}

export function actionPlaces(key) {
  return placesFor(key).filter((place) => place.action !== null);
}

/**
 * Action messages that show the same source string in another place. For the
 * two "Open" buttons this is the collection card and the share card; translators
 * need their wording side by side because a direct translation of "Open" reads
 * ambiguously on both cards.
 */
export function relatedActionKeys(key) {
  const source = messages[key]?.source?.text;
  if (!source) return [];
  return Object.keys(messages).filter((other) =>
    other !== key && messages[other].source?.text === source && actionPlaces(other).length > 0);
}

export function describeAction(key) {
  if (!Object.hasOwn(messages, key)) throw new RangeError("Unknown message: " + key);
  const places = placesFor(key);
  const place = places[0] ?? null;
  return {
    key,
    context: messages[key].context,
    role: messages[key].role,
    source: { ...messages[key].source },
    action: place?.action ?? null,
    opens: place?.opens ?? null,
    position: place?.position ?? "Not shown on a Lightbox screen",
    screen: place?.screen ?? null,
    screenLabel: place?.screenLabel ?? null,
    slot: place?.slot ?? null,
    element: place?.element ?? null,
    places,
  };
}
