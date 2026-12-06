import { locales, messages, screens } from "../contract/lightbox.mjs";
import { passSheet } from "../release/pass-sheet.mjs";
import { newPass, passStore, reviewCount, reviewFlags, updatePass } from "../review/passes.mjs";
import { badge, button, configureDialog, field, label, node, saveFile, select, status, table } from "./widgets.mjs";

function controlsFor(record, key, write) {
  const item = record.rows[key];
  const form = node("form", null, { class: "tool-controls pass-row" });
  const mark = select(Object.entries(reviewFlags), item.state);
  const note = field("text", item.note, { maxlength: 220 });
  const submit = node("button", "Record review", { type: "submit" });
  form.append(label("Finding", mark), label("Note", note), submit);
  form.addEventListener("submit", event => {
    event.preventDefault();
    write(key, { state: mark.value, note: note.value });
  });
  return form;
}

export function reviewPassDialog(dialog, workspace, context, go, storage = window.localStorage) {
  const library = passStore(storage);
  const list = node("div");
  const view = node("section");
  const note = node("p", null, { role: "status" });
  const make = node("form", null, { class: "tool-controls" });
  const name = field("text", "", { maxlength: 90, required: true });
  const reviewer = field("text", "", { maxlength: 70, required: true });
  const screen = select(Object.entries(screens).map(([id, record]) => [id, record.label]), context.screen);
  const begin = node("button", "Start a review pass", { type: "submit", class: "primary" });
  make.append(label("Name", name), label("Reviewer", reviewer), label("Screen", screen), begin);
  let focused;
  let saved = [];
  configureDialog(dialog, locales[context.locale].label + " review passes",
    "Record wording and layout findings separately for each message on a screen.");
  dialog.append(make, note, list, view);

  function discard() {
    if (!focused || !window.confirm("Remove the saved “" + focused.name + "” review pass?")) return;
    try {
      library.drop(focused);
      focused = null;
      load();
      paint();
      status(note, "Removed the review pass.");
    } catch (error) {
      status(note, error.message, true);
    }
  }

  function change(key, details) {
    try {
      focused = library.save(updatePass(focused, key, details), focused);
      load();
      paint();
      status(note, "Recorded the finding for " + key + ".");
    } catch (error) {
      status(note, error.message, true);
    }
  }

  function paint() {
    view.replaceChildren();
    if (!focused) return;
    const counts = reviewCount(focused);
    const top = node("div", null, { class: "tool-heading" });
    const headline = node("div");
    headline.append(node("h3", focused.name), node("p", focused.reviewer + " · " +
      screens[focused.screen].label + " · workspace " + focused.revision, { class: "tool-muted" }));
    const tools = node("div", null, { class: "tool-actions" });
    tools.append(button("Download review sheet", () => saveFile("tilelingo-review.html", passSheet(focused), "text/html")),
      button("Remove", discard));
    top.append(headline, tools);
    const slices = node("div", null, { class: "tool-stats" });
    slices.append(badge(counts.total, "Messages"), badge(counts.pending, "To review"), badge(counts.clear, "Reviewed"),
      badge(counts.wording + counts.layout, "Concerns"));
    view.append(top, slices);
    if (focused.revision !== workspace.revision) {
      view.append(node("p", "This pass started before the latest edits. See workspace revision " + focused.revision +
        " in the report and check current wording in the editor.", { class: "tool-muted" }));
    }
    view.append(table(["Message", "Context", "Outcome", "Record"], Object.entries(focused.rows).map(([key, item]) => [
      button(key, () => { if (go({ locale: focused.locale, key, screen: focused.screen })) dialog.close(); }),
      messages[key].context, reviewFlags[item.state], controlsFor(focused, key, change),
    ])));
  }

  function load() {
    try {
      saved = library.list().filter(pass => pass.locale === context.locale);
      list.replaceChildren(saved.length ? table(["Saved pass", "View", "Reviewer", "Pending"], saved.map(item => [
        button(item.name, () => { focused = item; paint(); }), screens[item.screen].label,
        item.reviewer, reviewCount(item).pending,
      ])) : node("p", "No saved review passes in this language."));
    } catch (error) {
      status(note, error.message, true);
    }
  }

  make.addEventListener("submit", event => {
    event.preventDefault();
    try {
      const fresh = newPass({ name: name.value, reviewer: reviewer.value, screen: screen.value, locale: context.locale },
        workspace.revision);
      focused = library.save(fresh);
      load();
      paint();
      name.value = "";
      status(note, "Saved a new review pass.");
    } catch (error) {
      status(note, error.message, true);
    }
  });
  load();
}
