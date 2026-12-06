import { branchesFor, hasMessage, inspectMessage } from "../contract/index.mjs";
import { targets } from "../contract/lightbox.mjs";

function fold(text) {
  return text.normalize("NFC").trim().replace(/\s+/gu, " ");
}

function graphemes(locale, value) {
  const segmenter = new Intl.Segmenter(locale, { granularity: "grapheme" });
  return [...segmenter.segment(value)].length;
}

function formsKey(forms, branches) {
  return JSON.stringify(branches.map(branch => fold(forms[branch] ?? "")));
}

function validateInputs(locale, keys, mode) {
  if (!targets.includes(locale) || !["compact", "standard"].includes(mode) || !Array.isArray(keys) ||
      keys.length > 14 || keys.some(key => !hasMessage(key))) {
    throw new Error("Choose valid messages, language and wording brief.");
  }
  return [...new Set(keys)];
}

function compareBranch(forms, before, name, locale) {
  const primary = typeof forms?.[name] === "string" ? forms[name] : "";
  const alternate = typeof before?.[name] === "string" ? before[name] : "";
  return {
    branch: name, candidate: primary, approved: alternate, chars: graphemes(locale, primary),
    compared: alternate ? graphemes(locale, alternate) : null, same: Boolean(alternate) && fold(primary) === fold(alternate),
  };
}

export function reviewOffers(locale, key, candidates, approved) {
  const branches = branchesFor(key, locale);
  const seen = new Set();
  return candidates.map(candidate => {
    const forms = candidate.forms ?? {};
    const issues = inspectMessage(key, locale, forms);
    const valid = issues.length === 0;
    let repeated = false;
    if (valid) {
      const identity = formsKey(forms, branches);
      repeated = seen.has(identity);
      seen.add(identity);
    }
    const results = branches.map(name => compareBranch(forms, approved, name, locale));
    return { id: candidate.id, note: candidate.note, issues, branches: results,
      valid, repeated, identical: valid && results.every(result => result.same),
      longest: Math.max(...results.map(result => result.chars)) };
  });
}

export async function batchReview(request, propose, current) {
  const { locale, brief: mode } = request;
  const keys = validateInputs(locale, request.keys, mode);
  const rows = [];
  for (const key of keys) {
    try {
      const result = await propose({ locale, key, brief: mode });
      const offers = reviewOffers(locale, key, result.candidates, current.rows[locale][key].approved?.forms);
      rows.push({ key, provider: result.provider, offers,
        valid: offers.filter(offer => offer.valid).length,
        distinct: offers.filter(offer => offer.valid && !offer.repeated).length,
        short: offers.filter(offer => offer.valid && !offer.repeated)
          .reduce((best, offer) => best === null ? offer.longest : Math.min(best, offer.longest), null) });
    } catch {
      rows.push({ key, error: "The active suggestion provider could not assess this message.", offers: [], valid: 0, distinct: 0, short: null });
    }
  }
  return {
    locale, mode, revision: current.revision, rows,
    empty: rows.filter(row => row.offers.length === 0).length,
    invalid: rows.reduce((sum, row) => sum + row.offers.filter(offer => !offer.valid).length, 0),
    distinct: rows.reduce((sum, row) => sum + row.distinct, 0),
  };
}
