import { messages, profiles, screens, targets } from "../contract/lightbox.mjs";
import { widths } from "../proof/scenes.mjs";
import { button, field, label, node, status } from "./widgets.mjs";

function verify(context) {
  if (!targets.includes(context.locale) || !Object.hasOwn(messages, context.key) ||
      !Object.hasOwn(screens, context.screen) || !Object.hasOwn(profiles, context.profile) ||
      !Object.hasOwn(widths, context.viewport) || !["standard", "compact"].includes(context.brief) ||
      !Number.isSafeInteger(context.count) || context.count < 0 || context.count > 1_000_000) {
    throw new Error("This review link does not identify a supported Lightbox case.");
  }
  return context;
}

export function readCase(url) {
  const parameters = new URL(url).searchParams;
  if (!parameters.has("case")) return null;
  const keys = ["locale", "key", "screen", "profile", "viewport", "brief", "count"];
  if (keys.some(key => parameters.getAll(key).length !== 1)) throw new Error("This review link is incomplete.");
  const count = parameters.get("count");
  if (!/^\d+$/u.test(count)) throw new Error("Review link count must be a whole number.");
  return verify({ ...Object.fromEntries(keys.map(key => [key, parameters.get(key)])), count: Number(count) });
}

function createCase(context, address) {
  verify(context);
  const url = new URL(address);
  url.search = "";
  url.hash = "";
  const params = url.searchParams;
  params.set("case", "lightbox");
  for (const key of ["locale", "key", "screen", "profile", "viewport", "brief", "count"]) params.set(key, context[key]);
  return url;
}

export function makeCaseLink(dialog, context) {
  const url = createCase(context, location.href);
  const notice = node("p", null, { role: "status" });
  const input = field("text", url.href, { readonly: "true", class: "tool-url" });
  input.addEventListener("focus", () => input.select());
  const copy = button("Copy review link", async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      status(notice, "Link copied.");
    } catch {
      input.focus();
      status(notice, "The link is selected. Use the system copy shortcut to share it.");
    }
  });
  const direct = node("a", "Open in another tab", { href: url.href, target: "_blank", rel: "noopener" });
  const row = node("div", null, { class: "tool-actions" });
  row.append(copy, direct);
  dialog.append(node("h3", "Open this example in the workbench"),
    node("p", "The link opens the same language, screen, example values and wording brief. Wording comes from the workspace that opens it."),
    label("Review link", input), row, notice);
}
