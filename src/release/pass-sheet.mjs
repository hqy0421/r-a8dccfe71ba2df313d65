import { locales, messages, screens } from "../contract/lightbox.mjs";
import { checkPass, reviewCount, reviewFlags } from "../review/passes.mjs";

function escape(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

const paperStyle = `
  body{max-width:820px;margin:32px auto;padding:0 20px;background:white;color:#182b3a;font:15px system-ui,sans-serif}
  h1,h2{line-height:1.2}
  p{line-height:1.45}
  header{border-bottom:1px solid #8ca1ae}
  .facts{display:grid;grid-template-columns:max-content 1fr;gap:6px 18px}
  dd{margin:0}
  table{width:100%;border-collapse:collapse}
  td,th{padding:7px;border:1px solid #a8b9bd;text-align:start;overflow-wrap:anywhere}
  th{background:#e9f1f4;font-weight:600}
  tr{break-inside:avoid}
  @media print{body{margin:0;padding:0}}
`;

function summary(pass) {
  const counts = reviewCount(pass);
  return [
    ["Product view", screens[pass.screen].label], ["Language", locales[pass.locale].label], ["Reviewer", pass.reviewer],
    ["Workspace at start", pass.revision], ["Opened", pass.started], ["Last review", pass.updated],
    ["Review coverage", counts.clear + " reviewed, " + (counts.wording + counts.layout) + " concerns, " + counts.pending + " pending"],
  ];
}

export function passSheet(value) {
  const pass = checkPass(value);
  const header = ["Message", "Source role", "Outcome", "Note"];
  const records = Object.entries(pass.rows).map(([key, row]) => [
    key, messages[key].context, reviewFlags[row.state], row.note || "—",
  ]);
  const headings = header.map(text => "<th scope=\"col\">" + escape(text) + "</th>").join("");
  const data = records.map(row => "<tr>" + row.map(cell => "<td>" + escape(cell) + "</td>").join("") + "</tr>").join("");
  const details = summary(pass).map(([key, value]) => "<dt>" + escape(key) + "</dt><dd>" + escape(value) + "</dd>").join("");
  return "<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\">" +
    "<title>" + escape(pass.name) + "</title><style>" + paperStyle + "</style><main><header><h1>" +
    escape(pass.name) + "</h1><dl class=\"facts\">" + details + "</dl></header><h2>Messages reviewed</h2><table>" +
    "<thead><tr>" + headings + "</tr></thead><tbody>" + data + "</tbody></table></main></html>";
}
