import { bands, reviewBrief } from "../contract/brief.mjs";
import { locales, messages, profiles, screens, targets } from "../contract/lightbox.mjs";
import { briefStore } from "../review/briefs.mjs";
import { button, configureDialog, field, label, node, populate, select, status, table } from "./widgets.mjs";

function fromEditor(context) {
  return {
    name: messages[context.key].context, locale: context.locale, screen: context.screen, key: context.key,
    profile: context.profile, mode: context.brief, viewport: context.viewport, count: context.count, note: "",
  };
}

function scenePlaces(key) {
  return Object.entries(screens).filter(([, page]) => page.slots.some(slot => slot.key === key))
    .map(([id, screen]) => [id, screen.label]);
}

export function briefsDialog(dialog, context, go, storage = window.localStorage) {
  const shelf = briefStore(storage);
  const list = node("div");
  const notice = node("p", null, { role: "status" });
  const form = node("form", null, { class: "tool-section" });
  const labelBox = node("div", null, { class: "tool-controls" });
  const fields = {
    name: field("text", "", { maxlength: 72 }),
    locale: select(targets.map(id => [id, locales[id].label])),
    key: select(Object.keys(messages).map(key => [key, key])),
    screen: select([]), profile: select(Object.keys(profiles).map(profile => [profile, profile])),
    mode: select(Object.entries(bands).map(([id, band]) => [id, band.label])),
    count: field("number", 0, { min: 0, max: 1_000_000, step: 1 }),
    note: field("text", "", { maxlength: 200 }),
  };
  const names = {
    name: "Brief name", locale: "Language", key: "Message", screen: "Screen",
    profile: "Example arguments", mode: "Wording brief", count: "Photo count", note: "Note for the next review",
  };
  for (const [key, input] of Object.entries(fields)) labelBox.append(label(names[key], input));
  const commands = node("div", null, { class: "tool-actions" });
  const save = node("button", "Save the brief", { type: "submit", class: "primary" });
  commands.append(save, button("Copy current editor context", () => fill(null)),
    button("Open in main editor", openMain));
  form.append(labelBox, commands);
  let active = null;
  configureDialog(dialog, "Review briefs", "Keep reusable examples for wording and argument review on this device.");
  dialog.append(notice, list, form);

  function fill(record) {
    active = record;
    const data = record?.data ?? fromEditor(context);
    for (const [key, input] of Object.entries(fields)) {
      if (key !== "screen") input.value = data[key];
    }
    populate(fields.screen, scenePlaces(fields.key.value), data.screen);
    status(notice, record ? "Opened " + data.name + "." : "Started a brief from the current editor.");
  }

  function browse() {
    try {
      const all = shelf.list();
      const rows = all.map(brief => [
        button(brief.data.name, () => fill(brief)), brief.data.language, brief.data.key, screens[brief.data.screen].label,
        brief.data.note || "—", button("Remove", () => {
          if (!window.confirm("Remove the brief “" + brief.data.name + "”?")) return;
          try {
            shelf.remove(brief.id, brief.changed);
            if (brief.id === active?.id) fill(null);
            browse();
            status(notice, "Removed the brief.");
          } catch (error) {
            status(notice, error.message, true);
          }
        }),
      ]);
      list.replaceChildren(all.length ? table(["Brief", "Language", "Message", "Screen", "Review note", ""], rows)
        : node("p", "No saved briefs on this device."));
    } catch (error) {
      list.replaceChildren();
      status(notice, error.message, true);
    }
  }

  function data() {
    return reviewBrief(Object.fromEntries(Object.entries(fields).map(([key, input]) =>
      [key, key === "count" ? input.valueAsNumber : input.value])));
  }

  function openMain() {
    try {
      const choice = data();
      if (go({ ...choice, brief: choice.mode, viewport: bands[choice.mode].width })) dialog.close();
    } catch (error) {
      status(notice, error.message, true);
    }
  }

  fields.key.addEventListener("change", () => populate(fields.screen, scenePlaces(fields.key.value), fields.screen.value));
  form.addEventListener("submit", event => {
    event.preventDefault();
    try {
      active = shelf.put(data(), active);
      browse();
      status(notice, "Saved the brief “" + active.data.name + "”.");
    } catch (error) {
      status(notice, error.message, true);
    }
  });
  fill(null);
  browse();
}
