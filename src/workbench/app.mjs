import { branchesFor, inspectMessage } from "../contract/index.mjs";
import { locales, messages, screens, targets } from "../contract/lightbox.mjs";
import { makeScene, measureScreen } from "../proof/scenes.mjs";
import { loadCatalog } from "../runtime/messages.mjs";
import { renderScreen } from "../runtime/screen.mjs";
import { inventoryDialog, releaseDialog } from "./inventory.mjs";
import { suggestionLab } from "./suggestion-lab.mjs";
import { matrixDialog } from "./proof-tools.mjs";
import { briefsDialog } from "./briefs.mjs";
import { catalogCompareDialog } from "./catalog-compare.mjs";
import { lookupDialog } from "./lookup.mjs";
import { reviewPassDialog } from "./review-pass.mjs";
import { stringInspector } from "./inspector.mjs";
import { makeCaseLink, readCase } from "./case-link.mjs";
import { configureDialog } from "./widgets.mjs";

const byId = (id) => document.getElementById(id);
const localePicker = byId("locale");
const keyPicker = byId("message");
const screenPicker = byId("screen");
const formBox = byId("forms");
const preview = byId("preview");
const messageKeys = Object.keys(messages);
let state;
let imported = null;
let resizeTicket;

function node(tag, text) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  return el;
}

for (const locale of targets) localePicker.add(new Option(locales[locale].label, locale));
for (const [id, { label }] of Object.entries(screens)) screenPicker.add(new Option(label, id));

const locale = () => localePicker.value;
const key = () => keyPicker.value;
const row = () => state.rows[locale()][key()];

function listIssues(id, issues) {
  byId(id).replaceChildren(...issues.map(({ key, branch, detail }) => node("li",
    [key, branch, detail].filter(Boolean).join(" · "))));
}

function fillMessagePicker() {
  const previous = key();
  keyPicker.replaceChildren(...messageKeys.map((id) => {
    const { draft, approved } = state.rows[locale()][id];
    const label = approved ? "approved" : draft ? "draft" : "untranslated";
    return new Option(id + " · " + label, id);
  }));
  keyPicker.value = messageKeys.includes(previous) ? previous : messageKeys[0];
  const done = messageKeys.filter((id) => state.rows[locale()][id].approved).length;
  byId("progress").textContent = done + " / " + messageKeys.length + " approved";
}

function fillForms(forms) {
  formBox.replaceChildren();
  for (const branch of branchesFor(key(), locale())) {
    const label = node("label", branch);
    const field = node("textarea");
    field.dataset.branch = branch;
    field.lang = locale();
    field.dir = locales[locale()].dir;
    field.maxLength = 480;
    field.value = forms?.[branch] ?? "";
    label.append(field);
    formBox.append(label);
  }
}

function currentForms() {
  return Object.fromEntries([...formBox.querySelectorAll("textarea")].map((el) => [el.dataset.branch, el.value]));
}

function openRow({ follow = true } = {}) {
  const { context, args, source } = messages[key()];
  byId("context").textContent = context + (Object.keys(args).length ?
    " · " + Object.entries(args).map(([name, kind]) => "{" + name + "} " + kind).join(", ") : "");
  byId("source").replaceChildren(...Object.entries(source).flatMap(([branch, text]) => [node("dt", "Source · " + branch), node("dd", text)]));
  fillForms(row().draft ?? row().approved?.forms);
  byId("candidates").replaceChildren();
  if (follow) {
    const firstScreen = Object.keys(screens).find((id) => screens[id].slots.some((slot) => slot.key === key()));
    if (!screens[screenPicker.value].slots.some((slot) => slot.key === key())) screenPicker.value = firstScreen;
  }
  proof();
}

function updateMeasurements() {
  const panel = preview.firstElementChild;
  if (!panel) return;
  byId("measurements").replaceChildren(...measureScreen(panel).map(({ slot, branch, locale, inline, content, over }) => {
    const tr = node("tr");
    tr.dataset.overflow = String(over > 0);
    tr.append(...[slot, branch, locale, content + " / " + inline, over].map((value) => node("td", value)));
    return tr;
  }));
}

function proof() {
  if (!state) return;
  const forms = currentForms();
  const issues = inspectMessage(key(), locale(), forms);
  listIssues("issues", issues);
  const entries = Object.fromEntries(Object.entries(state.rows[locale()]).filter(([, entry]) => entry.approved)
    .map(([id, entry]) => [id, entry.approved.forms]));
  if (!issues.length) entries[key()] = forms;
  const count = byId("count").valueAsNumber;
  if (!Number.isSafeInteger(count) || count < 0) {
    preview.replaceChildren();
    byId("measurements").replaceChildren();
    byId("preview-mode").textContent = "Enter a non-negative whole photo count.";
    return;
  }
  const scene = makeScene({ screen: screenPicker.value, viewport: byId("viewport").value, profile: byId("profile").value, count });
  renderScreen(preview, imported ?? { locale: locale(), entries }, scene, (id) => {
    screenPicker.value = id;
    proof();
  });
  byId("preview-mode").textContent = imported ? "Rendering the imported " + imported.locale + " catalog." :
    issues.length ? "Invalid draft excluded from proof. Showing approved or source text." : "Proof includes the current draft.";
  updateMeasurements();
}

new MutationObserver(() => {
  cancelAnimationFrame(resizeTicket);
  resizeTicket = requestAnimationFrame(updateMeasurements);
}).observe(preview, { childList: true });
document.fonts.ready.then(updateMeasurements);

async function api(url, payload) {
  const response = await fetch(url, payload === undefined ? undefined :
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), { issues: data.issues });
  return data;
}

async function act(fn) {
  byId("workspace").disabled = true;
  byId("notice").textContent = "";
  try {
    await fn();
  } catch (error) {
    byId("notice").textContent = error.message;
  } finally {
    byId("workspace").disabled = !state;
  }
}

async function reload() {
  state = await api("/api/workspace");
  fillMessagePicker();
  openRow();
  byId("notice").textContent = "Workspace revision " + state.revision;
}

async function write(action) {
  const response = await api("/api/" + action, { key: key(), locale: locale(), forms: currentForms(), revision: state.revision });
  state = response.state;
  fillMessagePicker();
  proof();
  byId("notice").textContent = action === "approve" ? "Translation approved." : "Draft saved.";
}

function showCandidates({ provider, candidates }) {
  byId("candidates").replaceChildren();
  for (const candidate of candidates) {
    const panel = node("div");
    panel.className = "candidate";
    panel.append(node("strong", candidate.note));
    for (const [branch, text] of Object.entries(candidate.forms)) {
      const line = node("p", branch + " · ");
      const translation = node("bdi", text);
      translation.lang = locale();
      line.append(translation);
      panel.append(line);
    }
    const button = node("button", "Use suggestion");
    button.type = "button";
    button.disabled = candidate.issues.length > 0;
    if (button.disabled) panel.append(node("p", candidate.issues.map(({ detail }) => detail).join(" ")));
    button.addEventListener("click", () => {
      fillForms(candidate.forms);
      proof();
      byId("notice").textContent = "Suggestion copied to the editor.";
    });
    panel.append(button);
    byId("candidates").append(panel);
  }
  byId("notice").textContent = candidates.length + " suggestions from " + provider + ".";
}

byId("reload").addEventListener("click", () => act(reload));
keyPicker.addEventListener("change", () => openRow());
localePicker.addEventListener("change", () => { fillMessagePicker(); openRow(); });
formBox.addEventListener("input", proof);
for (const id of ["screen", "viewport", "profile", "count"]) byId(id).addEventListener("input", proof);
for (const id of ["save", "approve"]) byId(id).addEventListener("click", () => act(() => write(id)));
byId("suggest").addEventListener("click", () => act(async () => {
  showCandidates(await api("/api/suggest", { key: key(), locale: locale(), brief: byId("brief").value }));
}));
byId("download").addEventListener("click", () => act(async () => {
  listIssues("release-issues", []);
  let catalog;
  try {
    catalog = await api("/api/catalog?locale=" + encodeURIComponent(locale()));
  } catch (error) {
    listIssues("release-issues", error.issues ?? []);
    throw error;
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify(catalog, null, 2) + "\n"], { type: "application/json" }));
  const link = node("a");
  link.href = url;
  link.download = "lightbox-" + catalog.locale + ".json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  byId("notice").textContent = "Catalog exported.";
}));
byId("import").addEventListener("change", () => {
  const input = byId("import");
  const file = input.files[0];
  if (!file) return;
  input.value = "";
  act(async () => {
    if (file.size > 500_000) throw new Error("Catalog file is too large.");
    imported = loadCatalog(JSON.parse(await file.text()));
    byId("live").hidden = false;
    proof();
  });
});
byId("live").addEventListener("click", () => {
  imported = null;
  byId("live").hidden = true;
  proof();
});

function openContext(target) {
  const current = currentForms();
  const saved = row().draft ?? row().approved?.forms;
  const altered = Object.entries(current).some(([branch, value]) => value !== (saved?.[branch] ?? ""));
  if (altered && !window.confirm("Open another proof context and discard the unsaved wording?")) return false;
  localePicker.value = target.locale;
  fillMessagePicker();
  keyPicker.value = target.key;
  if (target.screen) screenPicker.value = target.screen;
  if (target.profile) byId("profile").value = target.profile;
  if (target.viewport) byId("viewport").value = target.viewport;
  if (target.brief) byId("brief").value = target.brief;
  if (target.count !== undefined) byId("count").value = target.count;
  if (imported) {
    imported = null;
    byId("live").hidden = true;
  }
  openRow({ follow: target.screen === undefined });
  return true;
}

function context() {
  const count = byId("count").valueAsNumber;
  return {
    locale: locale(), key: key(), screen: screenPicker.value, profile: byId("profile").value,
    viewport: byId("viewport").value, brief: byId("brief").value,
    count: Number.isSafeInteger(count) && count >= 0 && count <= 1_000_000 ? count : 0,
  };
}

const tools = byId("review-tools");
for (const [id, open] of Object.entries({
  "inventory-tool": () => inventoryDialog(tools, state, locale(), openContext),
  "suggestion-tool": () => suggestionLab(tools, locale(), api, openContext),
  "matrix-tool": () => matrixDialog(tools, state, context(), openContext),
  "brief-tool": () => briefsDialog(tools, context(), openContext),
  "release-tool": () => releaseDialog(tools, state, locale(), openContext),
  "catalog-compare-tool": () => catalogCompareDialog(tools),
  "lookup-tool": () => lookupDialog(tools, state, locale(), openContext),
  "pass-tool": () => reviewPassDialog(tools, state, context(), openContext),
  "inspect-tool": () => stringInspector(tools, context(), currentForms()),
  "link-tool": () => {
    configureDialog(tools, "Review link", "Share the active Lightbox example.");
    makeCaseLink(tools, context());
  },
})) {
  byId(id).addEventListener("click", () => {
    if (!state || tools.open) return;
    try {
      open();
      tools.showModal();
    } catch (error) {
      byId("notice").textContent = error.message;
    }
  });
}

act(async () => {
  await reload();
  const linked = readCase(location.href);
  if (linked) openContext(linked);
});
