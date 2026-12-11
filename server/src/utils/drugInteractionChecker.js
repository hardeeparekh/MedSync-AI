/**
 * Safety Shield — Drug Interaction Checker
 *
 * Every source here is free.
 *
 * 1. RxNorm (US National Library of Medicine) turns a typed name into its
 *    ingredient name: "paracetamol" or "Tylenol" -> "acetaminophen".
 * 2. DDInter 2.0, imported into MongoDB with `npm run import:ddinter`,
 *    says how serious a pair is (major / moderate / minor).
 * 3. openFDA drug labels supply the sentence a label's "drug interactions"
 *    section says about the other drug. A label does not rate how serious
 *    the interaction is.
 * 4. A small built-in list covers well-known dangerous pairs when nothing
 *    else can be reached.
 *
 * A layer that is not available (data not imported, service down) is
 * skipped and the others still answer.
 *
 * NOTE: the RxNav drug interaction API this file used before was shut down
 * on January 2, 2024.
 */
import DrugInteraction from "../models/DrugInteraction.js";
import { baseNameCandidates, interactionPairKey, normaliseDrugName, withSynonyms } from "./drugNames.js";

const RXNAV_URL = "https://rxnav.nlm.nih.gov/REST";
const OPENFDA_LABEL_URL = "https://api.fda.gov/drug/label.json";
const REQUEST_TIMEOUT_MS = 5000;
// After a failed call, a service is left alone for a minute so one outage
// does not slow down every check.
const SERVICE_PAUSE_MS = 60 * 1000;
const DDINTER_RECHECK_MS = 10 * 60 * 1000;
const MAX_LABEL_SEARCHES = 3;
const MAX_QUOTE_LENGTH = 280;

// ─── In-memory cache ──────────────────────────────────────────────────────────
const cache = new Map();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

// FIX 1: Distinguish cache miss (undefined) vs cached null using cache.has()
function getCached(key) {
  if (!cache.has(key)) return undefined; // true miss
  const entry = cache.get(key);
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    cache.delete(key);
    return undefined;
  }
  return entry.value; // may be null (negative lookup) — still valid
}
function setCache(key, value) {
  cache.set(key, { value, timestamp: Date.now() });
}

// ─── Static fallback: well-known dangerous pairs ──────────────────────────────
const KNOWN_INTERACTIONS = [
  { drugs: ["warfarin", "aspirin"], severity: "major", description: "Aspirin significantly increases the anticoagulant effect of warfarin, raising the risk of serious bleeding." },
  { drugs: ["warfarin", "ibuprofen"], severity: "major", description: "NSAIDs like ibuprofen can increase the risk of bleeding when combined with warfarin." },
  { drugs: ["warfarin", "naproxen"], severity: "major", description: "Naproxen may enhance the anticoagulant effect of warfarin, increasing bleeding risk." },
  { drugs: ["warfarin", "amoxicillin"], severity: "moderate", description: "Amoxicillin may alter gut flora and affect warfarin metabolism, altering INR." },
  { drugs: ["simvastatin", "clarithromycin"], severity: "major", description: "Clarithromycin inhibits CYP3A4, greatly increasing simvastatin levels and risk of myopathy." },
  { drugs: ["simvastatin", "erythromycin"], severity: "major", description: "Erythromycin inhibits CYP3A4, increasing simvastatin exposure and rhabdomyolysis risk." },
  { drugs: ["metformin", "ibuprofen"], severity: "moderate", description: "NSAIDs can reduce renal function and increase metformin accumulation risk." },
  { drugs: ["lisinopril", "potassium"], severity: "moderate", description: "ACE inhibitors like lisinopril combined with potassium supplements can cause dangerous hyperkalaemia." },
  { drugs: ["lisinopril", "spironolactone"], severity: "moderate", description: "Combining ACE inhibitors and potassium-sparing diuretics increases hyperkalaemia risk." },
  { drugs: ["methotrexate", "ibuprofen"], severity: "major", description: "NSAIDs reduce methotrexate clearance, potentially causing severe toxicity." },
  { drugs: ["clopidogrel", "omeprazole"], severity: "moderate", description: "Omeprazole reduces clopidogrel activation, potentially reducing its antiplatelet effect." },
  { drugs: ["fluoxetine", "tramadol"], severity: "major", description: "Combination increases the risk of serotonin syndrome, a potentially life-threatening condition." },
  { drugs: ["sertraline", "tramadol"], severity: "major", description: "Risk of serotonin syndrome when combining serotonergic drugs with tramadol." },
  { drugs: ["digoxin", "amiodarone"], severity: "major", description: "Amiodarone significantly increases digoxin plasma levels, risking toxicity." },
  { drugs: ["sildenafil", "nitrates"], severity: "major", description: "Combining sildenafil with nitrates causes severe hypotension and is contraindicated." },
  { drugs: ["ciprofloxacin", "theophylline"], severity: "major", description: "Ciprofloxacin inhibits theophylline metabolism, raising risk of toxicity." },
  { drugs: ["amlodipine", "simvastatin"], severity: "moderate", description: "Amlodipine can increase simvastatin exposure; dose limits apply." },
  { drugs: ["aspirin", "ibuprofen"], severity: "moderate", description: "Ibuprofen may reduce the antiplatelet effect of aspirin when taken together." },
];

// FIX 2: Word-boundary matching with minimum length guard to prevent false positives
// e.g. "as" should NOT match "aspirin"
const MIN_MATCH_LENGTH = 4;

function normaliseToken(str) {
  return str.toLowerCase().trim();
}

function tokensMatch(input, target) {
  const a = normaliseToken(input);
  const b = normaliseToken(target);
  if (a.length < MIN_MATCH_LENGTH || b.length < MIN_MATCH_LENGTH) return a === b;
  // Exact match OR one is a whole-word prefix of the other (not arbitrary substring)
  return a === b || b.startsWith(a) || a.startsWith(b);
}

// unknown = a source lists the pair but does not rate it
function severityRank(s) {
  return { major: 3, moderate: 2, minor: 1, unknown: 0.5, none: 0 }[s] || 0;
}

const highestSeverityOf = (severities) =>
  severities.reduce((best, s) => (severityRank(s) > severityRank(best) ? s : best), "none");

/** The most serious built-in entry for a pair, or null. Each drug is given as its list of names. */
function findStaticInteraction(newNames, existingNames) {
  const matchesAny = (names, target) => names.some((name) => tokensMatch(name, target));
  let best = null;

  for (const pair of KNOWN_INTERACTIONS) {
    const [drugA, drugB] = pair.drugs;
    const hit =
      (matchesAny(newNames, drugA) && matchesAny(existingNames, drugB)) ||
      (matchesAny(newNames, drugB) && matchesAny(existingNames, drugA));
    if (hit && (!best || severityRank(pair.severity) > severityRank(best.severity))) best = pair;
  }
  return best;
}

// ─── Outside services ─────────────────────────────────────────────────────────
const pausedUntil = { rxnorm: 0, openfda: 0 };

/**
 * GET a JSON document. Resolves to null when the service has no match
 * (HTTP 404). Throws when the service cannot be reached or answers with an
 * error, and then leaves that service alone for a minute.
 */
async function fetchJson(service, url) {
  if (Date.now() < pausedUntil[service]) {
    throw new Error(`${service} is paused after a failed call`);
  }
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (err) {
    pausedUntil[service] = Date.now() + SERVICE_PAUSE_MS;
    throw err;
  }
}

// ─── RxNorm: drug name → RxCUI → ingredient names ────────────────────────────
async function getRxCUI(drugName) {
  const key = `rxcui:${normaliseToken(drugName)}`;
  const cached = getCached(key);
  if (cached !== undefined) return cached; // FIX 1: undefined = miss, null = cached negative

  try {
    const data = await fetchJson("rxnorm", `${RXNAV_URL}/rxcui.json?name=${encodeURIComponent(drugName)}&search=1`);
    const rxcui = data?.idGroup?.rxnormId?.[0] || null;
    setCache(key, rxcui); // caches null too — negative lookup won't re-query
    return rxcui;
  } catch (err) {
    console.warn(`[SafetyShield] getRxCUI failed for drug (name redacted): ${err.message}`);
    return null;
  }
}

/** The ingredient name(s) behind an RxCUI: a brand gives its ingredient, an ingredient gives itself. */
async function getIngredientNames(rxcui) {
  const key = `ingredients:${rxcui}`;
  const cached = getCached(key);
  if (cached !== undefined) return cached;

  try {
    const properties = (await fetchJson("rxnorm", `${RXNAV_URL}/rxcui/${rxcui}/properties.json`))?.properties;
    let names = [];
    if (properties?.tty === "IN" && properties.name) {
      names = [properties.name];
    } else {
      const related = await fetchJson("rxnorm", `${RXNAV_URL}/rxcui/${rxcui}/related.json?tty=IN`);
      for (const group of related?.relatedGroup?.conceptGroup || []) {
        for (const concept of group.conceptProperties || []) {
          if (concept.name) names.push(concept.name);
        }
      }
    }
    names = names.map(normaliseDrugName);
    setCache(key, names);
    return names;
  } catch (err) {
    console.warn(`[SafetyShield] RxNorm ingredient lookup failed: ${err.message}`);
    return [];
  }
}

/**
 * Everything needed to look one medicine up.
 *   typed       - the name as the user wrote it
 *   lookupNames - names to match against DDInter, label text and the built-in list
 *   labelNames  - names to search openFDA labels with, best first
 */
async function resolveDrug(typedName) {
  const typed = String(typedName).trim();
  const candidates = baseNameCandidates(typed); // most specific first

  // The first candidate RxNorm recognises is the drug. Looser guesses are dropped.
  let recognised = null;
  let ingredientNames = [];
  for (const candidate of candidates) {
    const rxcui = await getRxCUI(candidate);
    if (rxcui) {
      recognised = candidate;
      ingredientNames = await getIngredientNames(rxcui);
      break;
    }
  }

  const trusted = recognised ? [recognised] : candidates;
  return {
    typed,
    lookupNames: withSynonyms([...trusted, ...ingredientNames]),
    labelNames: [...new Set([...ingredientNames, ...withSynonyms(trusted)])],
  };
}

// ─── DDInter (MongoDB): how serious a pair is ────────────────────────────────
let ddinterState = { checkedAt: 0, loaded: false };

async function isDdinterLoaded() {
  if (Date.now() - ddinterState.checkedAt < DDINTER_RECHECK_MS) return ddinterState.loaded;
  let loaded = false;
  try {
    loaded = (await DrugInteraction.estimatedDocumentCount()) > 0;
  } catch (err) {
    console.warn(`[SafetyShield] Could not read the DDInter data: ${err.message}`);
  }
  ddinterState = { checkedAt: Date.now(), loaded };
  return loaded;
}

/**
 * The DDInter level for the new drug against each existing drug (null where
 * DDInter lists nothing). Resolves to null when the data is not available.
 */
async function findDdinterLevels(newDrug, existingDrugs) {
  if (!(await isDdinterLoaded())) return null;

  const keysPerDrug = existingDrugs.map((existing) => {
    const keys = new Set();
    for (const a of newDrug.lookupNames) {
      for (const b of existing.lookupNames) {
        if (a !== b) keys.add(interactionPairKey(a, b));
      }
    }
    return [...keys];
  });

  const allKeys = [...new Set(keysPerDrug.flat())];
  if (allKeys.length === 0) return existingDrugs.map(() => null);

  try {
    const rows = await DrugInteraction.find({ pairKey: { $in: allKeys } }).select("pairKey level").lean();
    const levelByKey = new Map(rows.map((row) => [row.pairKey, row.level]));
    return keysPerDrug.map((keys) => {
      const levels = keys.map((key) => levelByKey.get(key)).filter(Boolean);
      return levels.length ? highestSeverityOf(levels) : null;
    });
  } catch (err) {
    console.warn(`[SafetyShield] DDInter lookup failed: ${err.message}`);
    return null;
  }
}

// ─── openFDA: what a drug's label says about the other drug ──────────────────
/** How many active ingredients a label covers. Single-ingredient labels are preferred. */
function ingredientCount(label) {
  const substances = label?.openfda?.substance_name;
  if (Array.isArray(substances) && substances.length) return substances.length;
  const generic = label?.openfda?.generic_name?.[0] || "";
  return generic.split(/\s+and\s+|,|\//i).filter((part) => part.trim()).length || 1;
}

/** The "drug interactions" text of one label for this name, or null when there is none. Throws when openFDA cannot be reached. */
async function fetchInteractionText(name) {
  const key = `label:${name}`;
  const cached = getCached(key);
  if (cached !== undefined) return cached;

  // Only letters, digits, spaces and hyphens go into the search phrase.
  const phrase = name.replace(/[^a-z0-9 -]/g, " ").replace(/\s+/g, " ").trim();
  if (phrase.length < 3) return null;

  const params = new URLSearchParams({
    search:
      `(openfda.generic_name:"${phrase}" OR openfda.substance_name:"${phrase}" OR openfda.brand_name:"${phrase}")` +
      " AND _exists_:drug_interactions",
    limit: "5",
  });
  // Optional free key: raises the daily limit from 1,000 to 120,000 requests.
  if (process.env.OPENFDA_API_KEY) params.set("api_key", process.env.OPENFDA_API_KEY);

  const data = await fetchJson("openfda", `${OPENFDA_LABEL_URL}?${params}`);
  const labels = [...(data?.results || [])].sort((a, b) => ingredientCount(a) - ingredientCount(b));
  const text = (labels[0]?.drug_interactions || []).join(" ").replace(/\s+/g, " ").trim();

  const value = text || null;
  setCache(key, value);
  return value;
}

/** The interactions text of the drug's label, or null. `status.reachable` is set to false when openFDA fails. */
async function getInteractionText(drug, status) {
  for (const name of drug.labelNames.slice(0, MAX_LABEL_SEARCHES)) {
    try {
      const text = await fetchInteractionText(name);
      if (text) return text;
    } catch (err) {
      status.reachable = false;
      console.warn(`[SafetyShield] openFDA label lookup failed: ${err.message}`);
      return null;
    }
  }
  return null;
}

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The sentence of `text` that names one of the drugs, shortened for display. Null when none is named. */
function findMention(text, names) {
  for (const name of names) {
    if (name.length < MIN_MATCH_LENGTH) continue;
    const match = new RegExp(`\\b${escapeRegExp(name)}\\b`, "i").exec(text);
    if (!match) continue;

    const previousStop = text.lastIndexOf(". ", match.index);
    const sentenceStart = previousStop === -1 ? 0 : previousStop + 2;
    const nextStop = text.indexOf(". ", match.index);
    const sentenceEnd = nextStop === -1 ? text.length : nextStop + 1;

    if (sentenceEnd - sentenceStart <= MAX_QUOTE_LENGTH) {
      return text.slice(sentenceStart, sentenceEnd).trim();
    }
    // A long sentence: keep the part around the drug's name.
    const start = Math.max(sentenceStart, match.index - 100);
    const end = Math.min(sentenceEnd, start + MAX_QUOTE_LENGTH);
    return `${start > sentenceStart ? "…" : ""}${text.slice(start, end).trim()}${end < sentenceEnd ? "…" : ""}`;
  }
  return null;
}

// ─── Main export ──────────────────────────────────────────────────────────────
export async function checkDrugInteractions(newDrugName, existingDrugNames) {
  const existingNames = (existingDrugNames || []).filter((name) => typeof name === "string" && name.trim());
  if (typeof newDrugName !== "string" || !newDrugName.trim() || existingNames.length === 0) {
    return { safe: true, interactions: [], highestSeverity: "none", source: "none" };
  }

  // FIX 4: Reduced logging — no drug names in production logs (PHI protection)
  console.debug(`[SafetyShield] Checking new medication against ${existingNames.length} existing medication(s).`);

  const [newDrug, ...existingDrugs] = await Promise.all(
    [newDrugName, ...existingNames].map((name) => resolveDrug(name))
  );

  const openFda = { reachable: true };
  const [ddinterLevels, newLabelText, ...existingLabelTexts] = await Promise.all([
    findDdinterLevels(newDrug, existingDrugs),
    getInteractionText(newDrug, openFda),
    ...existingDrugs.map((drug) => getInteractionText(drug, openFda)),
  ]);

  const interactions = [];

  existingDrugs.forEach((existing, i) => {
    const builtIn = findStaticInteraction(newDrug.lookupNames, existing.lookupNames);
    const ddinterLevel = ddinterLevels ? ddinterLevels[i] : null;

    // What one label says about the other drug
    let quote = null;
    let quotedLabel = null;
    if (newLabelText) {
      quote = findMention(newLabelText, existing.lookupNames);
      quotedLabel = newDrug.typed;
    }
    if (!quote && existingLabelTexts[i]) {
      quote = findMention(existingLabelTexts[i], newDrug.lookupNames);
      quotedLabel = existing.typed;
    }

    // DDInter lists some pairs without rating them. On its own such an entry
    // is not reported: it would warn about many everyday combinations and
    // say nothing about the risk. It is reported when a label or the
    // built-in list also names the pair.
    const ddinterRated = ddinterLevel && ddinterLevel !== "unknown";
    if (!builtIn && !ddinterRated && !quote) return;

    const rated = highestSeverityOf([builtIn?.severity, ddinterLevel].filter((s) => s && s !== "unknown"));

    const parts = [];
    if (builtIn) {
      parts.push(builtIn.description);
    } else if (ddinterLevel) {
      parts.push(
        ddinterLevel === "unknown"
          ? `DDInter 2.0 lists an interaction between ${newDrug.typed} and ${existing.typed} and does not rate how serious it is.`
          : `DDInter 2.0 lists a ${ddinterLevel} interaction between ${newDrug.typed} and ${existing.typed}.`
      );
    }
    if (quote) parts.push(`The FDA label for ${quotedLabel} says: "${quote}"`);
    if (!builtIn) parts.push("Ask your doctor or pharmacist before taking them together.");

    interactions.push({
      severity: rated === "none" ? "unknown" : rated,
      description: parts.join(" "),
      drug1: newDrug.typed,
      drug2: existing.typed,
      source: [ddinterLevel && "DDInter", quote && "openFDA", builtIn && "static"].filter(Boolean).join("+"),
    });
  });

  const highestSeverity = highestSeverityOf(interactions.map((interaction) => interaction.severity));

  const layers = [ddinterLevels && "DDInter", openFda.reachable && "openFDA"].filter(Boolean);
  const source = layers.length ? [...layers, "static"].join("+") : "static-only";
  console.debug(`[SafetyShield] ${interactions.length} interaction(s) found. Highest severity: ${highestSeverity}. Source: ${source}`);

  return { safe: interactions.length === 0, interactions, highestSeverity, source };
}
