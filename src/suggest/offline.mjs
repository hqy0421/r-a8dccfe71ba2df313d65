import { branchesFor, inspectMessage } from "../contract/index.mjs";
import { messages } from "../contract/lightbox.mjs";
import { describeAction, relatedActionKeys } from "../contract/places.mjs";

const memory = {
  fr: {
    "navbar.brand": ["Lightbox", "Planche lumineuse"],
    "collection.title": ["Album : {album}", "{album} — Album"],
    "collection.images": [
      { one: "{count} photo", many: "{count} de photos", other: "{count} photos" },
      { one: "{count} image", many: "{count} d’images", other: "{count} images" },
    ],
    "collection.open": ["Ouvrir l’album", "Ouvrir"],
    "selection.title": ["Photos sélectionnées", "Sélection de photos"],
    "selection.ready": [
      { one: "{count} photo de {album}", many: "{count} de photos de {album}", other: "{count} photos de {album}" },
      { one: "{album} : {count} image", many: "{album} : {count} d’images", other: "{album} : {count} images" },
    ],
    "selection.keep": ["Conserver la sélection", "Garder ces photos"],
    "selection.saved": ["Sélection enregistrée pour {album}", "La sélection de {album} est prête"],
    "share.title": ["Aperçu du partage", "Partager un aperçu"],
    "share.code": ["Code de partage : ({code})", "Code : ({code})"],
    "share.open": ["Ouvrir l’aperçu", "Voir l’aperçu"],
    "share.note": ["Demandez à {owner} avant de transférer.", "Consultez {owner} avant tout partage."],
  },
  ar: {
    "navbar.brand": ["لايت بوكس", "منضدة الصور"],
    "collection.title": ["الألبوم: {album}", "{album} — الألبوم"],
    "collection.images": [
      { zero: "عدد الصور: {count}", one: "صورة واحدة ({count})", two: "صورتان ({count})", few: "{count} صور", many: "{count} صورة", other: "الصور: {count}" },
      { zero: "الصور المتاحة: {count}", one: "صورة متاحة ({count})", two: "صورتان متاحتان ({count})", few: "{count} صور متاحة", many: "{count} صورة متاحة", other: "عدد الصور المتاحة: {count}" },
    ],
    "collection.open": ["افتح الألبوم", "فتح الألبوم"],
    "selection.title": ["الصور المختارة", "اختيار الصور"],
    "selection.ready": [
      { zero: "لم تُختر صور من {album} ({count})", one: "صورة من {album} ({count})", two: "صورتان من {album} ({count})", few: "{count} صور من {album}", many: "{count} صورة من {album}", other: "الصور المختارة من {album}: {count}" },
      { zero: "{album}: لا صور مختارة ({count})", one: "{album}: صورة مختارة ({count})", two: "{album}: صورتان مختارتان ({count})", few: "{album}: {count} صور مختارة", many: "{album}: {count} صورة مختارة", other: "{album}: العدد المختار {count}" },
    ],
    "selection.keep": ["احتفظ بالاختيار", "احفظ هذه الصور"],
    "selection.saved": ["حُفظ الاختيار من {album}", "اختيار {album} جاهز"],
    "share.title": ["معاينة المشاركة", "مشاركة المعاينة"],
    "share.code": ["رمز المشاركة: ({code})", "رمز المعاينة: ({code})"],
    "share.open": ["افتح المعاينة", "شاهد المعاينة"],
    "share.note": ["استشر {owner} قبل إعادة الإرسال.", "اطلب الإذن من {owner} قبل المشاركة."],
  },
};

function formsOf(value) {
  return typeof value === "string" ? { text: value } : { ...value };
}

/**
 * A reference to the sibling action is advisory only: it shows where the same
 * source word is used and what the translator already saved there, so the two
 * cards can be disambiguated. It is deliberately not a candidate and carries no
 * forms that the editor could copy into the current draft.
 */
function peerReferences(key, saved) {
  return relatedActionKeys(key).map((other) => {
    const action = describeAction(other);
    const record = saved?.(other) ?? null;
    return {
      key: other, context: action.context, action: action.action, position: action.position,
      opens: action.opens, places: action.places,
      saved: record?.forms ?? null, savedOrigin: record?.origin ?? null,
    };
  });
}

export const offlineAdapter = {
  id: "offline-memory",
  propose({ key, locale, brief }) {
    const options = memory[locale]?.[key] ?? [];
    const action = describeAction(key);
    return options.map((value, index) => ({
      id: "memory-" + (index + 1),
      note: index === 0 ? "Product wording" : "Alternate wording",
      forms: formsOf(value),
      action: action.action,
      position: action.position,
      opens: action.opens,
    })).sort((left, right) => {
      if (brief !== "compact") return 0;
      const longest = ({ forms }) => Math.max(...Object.values(forms).map((text) => [...text].length));
      return longest(left) - longest(right);
    });
  },
};

export async function suggest(adapter, { key, locale, brief = "standard", saved = null }) {
  const { context, role, source, args } = messages[key];
  const candidates = await adapter.propose({ key, locale, brief, context, role, source, args,
    peer: relatedActionKeys(key), branches: branchesFor(key, locale) });
  const action = describeAction(key);
  return {
    provider: adapter.id,
    key,
    action,
    peers: peerReferences(key, saved),
    candidates: candidates.map((candidate) => ({
      ...candidate,
      issues: inspectMessage(key, locale, candidate.forms),
    })),
  };
}
