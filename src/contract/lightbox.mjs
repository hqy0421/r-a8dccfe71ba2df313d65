export const project = "lightbox";

export const locales = {
  en: { label: "English", dir: "ltr" },
  fr: { label: "Français", dir: "ltr" },
  ar: { label: "العربية", dir: "rtl", numberingSystem: "arab" },
};

export const targets = ["fr", "ar"];

export const messages = {
  "navbar.brand": { context: "Lightbox top bar", role: "label", args: {}, source: { text: "Lightbox" } },
  "collection.title": { context: "Heading in the collection", role: "heading", args: { album: "text" }, source: { text: "Album: {album}" } },
  "collection.images": { context: "Number of images in an album", role: "count", args: { count: "count" }, plural: "count", source: { one: "{count} photo", other: "{count} photos" } },
  "collection.open": { context: "Open an album for selection", role: "album-action", args: {}, source: { text: "Open" } },
  "selection.title": { context: "Heading in the selection tray", role: "heading", args: {}, source: { text: "Selected photos" } },
  "selection.ready": { context: "Selection status with the album name", role: "count", args: { count: "count", album: "text" }, plural: "count", source: { one: "{count} photo from {album}", other: "{count} photos from {album}" } },
  "selection.keep": { context: "Keep the selected photos", role: "action", args: {}, source: { text: "Keep selection" } },
  "selection.saved": { context: "Status after keeping a selection", role: "status", args: { album: "text" }, source: { text: "Selection saved for {album}" } },
  "share.title": { context: "Heading in the album sharing screen", role: "heading", args: {}, source: { text: "Share preview" } },
  "share.code": { context: "Share identifier card", role: "status", args: { code: "text" }, source: { text: "Share code: ({code})" } },
  "share.open": { context: "Open a shared preview", role: "preview-action", args: {}, source: { text: "Open" } },
  "share.note": { context: "Sharing note below the action", role: "note", args: { owner: "text" }, source: { text: "Ask {owner} before forwarding." } },
};

export const profiles = {
  regular: { album: "Dune", code: "LB-2037", owner: "Mira" },
  mixed: { album: "مرصد North-12", code: "AX-09/42", owner: "Noor يوسف" },
  long: { album: "North Equinox Reference Collection", code: "LB-2047-NORTH-WING-0029", owner: "Alexandria Rivera" },
};

export const screens = {
  collection: {
    label: "Collection",
    slots: [
      { name: "brand", key: "navbar.brand", element: "span" },
      { name: "album-title", key: "collection.title", element: "h2" },
      { name: "image-count", key: "collection.images", element: "p" },
      { name: "open-album", key: "collection.open", element: "button", next: "selection" },
    ],
  },
  selection: {
    label: "Selection tray",
    slots: [
      { name: "brand", key: "navbar.brand", element: "span" },
      { name: "tray-title", key: "selection.title", element: "h2" },
      { name: "selection-count", key: "selection.ready", element: "p" },
      { name: "keep-selection", key: "selection.keep", element: "button", confirm: true },
      { name: "saved-state", key: "selection.saved", element: "p", afterConfirm: true },
    ],
  },
  share: {
    label: "Share card",
    slots: [
      { name: "brand", key: "navbar.brand", element: "span" },
      { name: "share-title", key: "share.title", element: "h2" },
      { name: "share-code", key: "share.code", element: "p" },
      { name: "open-preview", key: "share.open", element: "button", next: "collection" },
      { name: "share-note", key: "share.note", element: "p" },
    ],
  },
};
