export function node(tag, text, attrs = {}) {
  const result = document.createElement(tag);
  if (text !== undefined && text !== null) result.textContent = text;
  for (const [key, value] of Object.entries(attrs)) result.setAttribute(key, value);
  return result;
}

export function button(text, click, className = "") {
  const result = node("button", text, { type: "button", class: className });
  result.addEventListener("click", click);
  return result;
}

export function field(type, value, attrs = {}) {
  const result = node("input", null, { type, ...attrs });
  result.value = value ?? "";
  return result;
}

export function label(text, control) {
  const result = node("label", text, { class: "tool-label" });
  result.append(control);
  return result;
}

export function select(options, value = "") {
  const result = node("select");
  populate(result, options, value);
  return result;
}

export function populate(input, options, value) {
  input.replaceChildren(...options.map(([id, text]) => new Option(text, id, false, String(id) === String(value))));
  input.disabled = !options.length;
}

export function table(headers, rows) {
  const wrapper = node("div", undefined, { class: "tool-table-wrap" });
  const grid = node("table", null, { class: "tool-grid" });
  wrapper.append(grid);
  const topics = grid.createTHead().insertRow();
  const body = grid.createTBody();
  for (const heading of headers) topics.append(node("th", heading, { scope: "col" }));
  for (const row of rows) {
    const record = body.insertRow();
    for (const item of row) {
      const cell = record.insertCell();
      if (item instanceof Node) cell.append(item);
      else cell.textContent = item ?? "—";
    }
  }
  return wrapper;
}

export function group(name, choices, selected) {
  const container = node("fieldset", null, { class: "tool-checks" });
  container.append(node("legend", name));
  for (const [id, caption] of choices) {
    const choice = field("checkbox", id);
    choice.checked = selected.includes(id);
    container.append(label(caption, choice));
  }
  return { container, read: () => [...container.querySelectorAll("input:checked")].map(item => item.value) };
}

export function saveFile(name, content, type = "text/csv;charset=utf-8") {
  const address = URL.createObjectURL(new Blob([content], { type }));
  const link = node("a", null, { download: name, href: address });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(address), 1000);
}

export function configureDialog(dialog, title, description, buttons = []) {
  const top = node("header", null, { class: "tool-heading" });
  const titleBlock = node("div");
  titleBlock.append(node("h2", title), node("p", description));
  const commands = node("div", null, { class: "tool-actions" });
  commands.append(...buttons, button("Close", () => dialog.close()));
  top.append(titleBlock, commands);
  dialog.setAttribute("aria-label", title);
  dialog.replaceChildren(top);
}

export function status(target, message, error = false) {
  target.textContent = message;
  target.dataset.error = String(error);
}

export function badge(name, description) {
  const result = node("div", null, { class: "tool-stat" });
  result.append(node("span", description), node("strong", name));
  return result;
}
