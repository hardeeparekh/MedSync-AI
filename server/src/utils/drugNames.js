/**
 * Turns a medicine name as a user typed it ("Tab Aspirin 75mg", "Paracetamol
 * morning") into the names worth looking up. Pure functions, no network.
 */

// The same drug under two common names. Each group was checked against the
// DDInter drug list, which uses the first or second spelling of every pair.
const SYNONYM_GROUPS = [
  ["aspirin", "acetylsalicylic acid"],
  ["paracetamol", "acetaminophen"],
  ["salbutamol", "albuterol"],
  ["adrenaline", "epinephrine"],
  ["noradrenaline", "norepinephrine"],
  ["glibenclamide", "glyburide"],
  ["rifampin", "rifampicin"],
  ["pethidine", "meperidine"],
  ["lignocaine", "lidocaine"],
  ["frusemide", "furosemide"],
  ["ciclosporin", "cyclosporine"],
  ["torsemide", "torasemide"],
  ["glyceryl trinitrate", "nitroglycerin"],
  ["isoproterenol", "isoprenaline"],
  ["thyroxine", "levothyroxine"],
  ["amoxycillin", "amoxicillin"],
  ["cefalexin", "cephalexin"],
  ["phenobarbitone", "phenobarbital"],
  ["hydroxycarbamide", "hydroxyurea"],
  ["aciclovir", "acyclovir"],
  ["sodium valproate", "valproate", "divalproex", "valproic acid"],
];

const SYNONYMS = new Map();
for (const group of SYNONYM_GROUPS) {
  for (const name of group) SYNONYMS.set(name, group);
}

// "500mg", "75", "2.5ml", "10%"
const DOSE_TOKEN = /^\d+(\.\d+)?(mg|mcg|g|ml|iu|units?|%)?$/;
// Words that describe the form or strength, not the drug
const NOISE_WORDS = new Set([
  "mg", "mcg", "g", "ml", "iu", "unit", "units",
  "tab", "tabs", "tablet", "tablets", "cap", "caps", "capsule", "capsules",
  "syrup", "syp", "inj", "injection", "drops", "cream", "ointment", "gel",
]);

// First words that name a salt or a group, not one drug ("sodium valproate",
// "vitamin d"). They are never looked up on their own.
const GENERIC_FIRST_WORDS = new Set(["sodium", "potassium", "calcium", "magnesium", "vitamin"]);

const MIN_NAME_LENGTH = 3;

/** Lower case, single spaces, trimmed. */
export function normaliseDrugName(name) {
  return String(name ?? "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** One key for a pair of drugs, the same whichever order they are given in. */
export function interactionPairKey(nameA, nameB) {
  return [normaliseDrugName(nameA), normaliseDrugName(nameB)].sort().join("|");
}

/**
 * The typed name without strength and form words, most specific first:
 * the whole name, its first two words, its first word.
 * "Tab Paracetamol 500 mg morning" -> ["paracetamol morning", "paracetamol"]
 */
export function baseNameCandidates(typed) {
  const words = normaliseDrugName(typed)
    .replace(/[.,;:()[\]/]/g, " ")
    .split(" ")
    .filter((word) => word && !DOSE_TOKEN.test(word) && !NOISE_WORDS.has(word));

  const firstWord = words.length > 1 && GENERIC_FIRST_WORDS.has(words[0]) ? "" : words[0] || "";
  const candidates = [words.join(" "), words.slice(0, 2).join(" "), firstWord];
  return [...new Set(candidates.filter((name) => name.length >= MIN_NAME_LENGTH))];
}

/** The given names plus the other common names of the same drugs. */
export function withSynonyms(names) {
  const all = new Set();
  for (const name of names) {
    const normalised = normaliseDrugName(name);
    if (normalised.length < MIN_NAME_LENGTH) continue;
    all.add(normalised);
    for (const synonym of SYNONYMS.get(normalised) || []) all.add(synonym);
  }
  return [...all];
}

/** Every name worth looking up for a typed medicine name. */
export function nameCandidates(typed) {
  return withSynonyms(baseNameCandidates(typed));
}
