import { locales, messages } from "../contract/lightbox.mjs";

function safe(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

const printStyle = `
  body{margin:28px auto;max-width:840px;padding:0 18px;color:#1b2d39;font:15px system-ui,sans-serif}
  header{border-bottom:1px solid #b0bfc7;margin-bottom:18px}
  header p{color:#4c6470}
  article{border:1px solid #b0bfc7;margin:12px 0;padding:10px;break-inside:avoid}
  article h2{font-size:1.05rem;margin-top:0}
  table{border-collapse:collapse;width:100%}
  td,th{padding:5px;border:1px solid #b0bfc7;text-align:start;vertical-align:top}
  th{background:#edf2f5}
  bdi{overflow-wrap:anywhere}
  ul{padding-left:24px}
  @media print{body{margin:0;padding:0}}
`;

function provenance(report) {
  return [
    ["Language", locales[report.locale].label],
    ["Product context", messages[report.key].context],
    ["Workspace revision", report.revision],
    ["Standard provider", report.standard.provider ?? "Unavailable"],
    ["Compact provider", report.compact.provider ?? "Unavailable"],
    ["Shared suggestions", report.overlap],
    ["First suggestion length difference", report.span === null ? "No comparison" : report.span + " graphemes"],
  ].map(([name, value]) => "<p><strong>" + safe(name) + "</strong> · " + safe(value) + "</p>").join("");
}

function proposal(row, locale) {
  const entries = row.branches.map(item => "<tr><td>" + safe(item.branch) + "</td><td><bdi lang=\"" +
    safe(locale) + "\">" + safe(item.candidate) + "</bdi></td><td><bdi lang=\"" + safe(locale) + "\">" +
    safe(item.approved || "—") + "</bdi></td><td>" + safe(item.chars) + "</td></tr>").join("");
  return "<article><h2>" + safe(row.title || "Candidate") + "</h2><p>Standard " + safe(row.standard ?? "—") +
    " · Compact " + safe(row.compact ?? "—") + (row.approved ? " · Matches approved" : "") + "</p>" +
    "<table><thead><tr><th>Branch</th><th>Candidate</th><th>Approved</th><th>Graphemes</th></tr></thead><tbody>" +
    entries + "</tbody></table></article>";
}

function issueSection(report) {
  const entries = [
    ["Standard", report.standard], ["Compact", report.compact],
  ].flatMap(([heading, source]) => {
    if (source.error) return [heading + " · " + source.error];
    return source.offers.flatMap(offer => offer.issues.map(issue =>
      [heading, offer.id, issue.branch, issue.detail].filter(Boolean).join(" · ")));
  });
  if (!entries.length) return "";
  return "<section><h2>Contract issues</h2><ul>" + entries.map(item => "<li>" + safe(item) + "</li>").join("") + "</ul></section>";
}

export function suggestionSheet(report) {
  return "<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\">" +
    "<title>Suggestion review · " + safe(report.key) + "</title><style>" + printStyle + "</style><main><header><h1>" +
    safe(report.key) + "</h1>" + provenance(report) + "</header>" +
    report.items.map(item => proposal(item, report.locale)).join("") + issueSection(report) + "</main></html>";
}
