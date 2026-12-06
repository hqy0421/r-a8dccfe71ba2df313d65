import { batchReview } from "./lab.mjs";

function signature({ branches }) {
  return JSON.stringify(branches.map(row => [row.branch, row.candidate.normalize("NFC").trim()]));
}

function byWording(results) {
  return new Map(results.offers.filter(row => row.valid && !row.repeated)
    .map((offer, index) => [signature(offer), { offer, position: index + 1 }]));
}

export async function compareBriefs(locale, key, propose, workspace) {
  const primary = await batchReview({ locale, keys: [key], brief: "standard" }, propose, workspace);
  const secondary = await batchReview({ locale, keys: [key], brief: "compact" }, propose, workspace);
  const mapped = byWording(primary.rows[0]);
  const condensed = byWording(secondary.rows[0]);
  const items = [];
  for (const id of new Set([...mapped.keys(), ...condensed.keys()])) {
    const standard = mapped.get(id);
    const compact = condensed.get(id);
    const entry = (standard ?? compact).offer;
    items.push({
      title: entry.note, standard: standard?.position ?? null, compact: compact?.position ?? null,
      branches: entry.branches, longest: entry.longest, approved: entry.identical,
    });
  }
  const preferred = items.find(row => row.compact === 1);
  const general = items.find(row => row.standard === 1);
  return {
    locale, key, revision: workspace.revision,
    standard: primary.rows[0], compact: secondary.rows[0], items,
    overlap: items.filter(row => row.standard !== null && row.compact !== null).length,
    span: preferred && general ? general.longest - preferred.longest : null,
  };
}
