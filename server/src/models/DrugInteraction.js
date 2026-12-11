import mongoose from "mongoose";

// One known interaction between two drugs, imported from DDInter 2.0
// (run `npm run import:ddinter` in the server folder).
const DrugInteractionSchema = new mongoose.Schema({
  // Both drug names in lower case, sorted and joined with "|". See interactionPairKey.
  pairKey: { type: String, required: true, unique: true },
  // The names as the source spells them
  drugA: { type: String, required: true },
  drugB: { type: String, required: true },
  level: { type: String, enum: ["major", "moderate", "minor", "unknown"], required: true },
  source: { type: String, default: "DDInter 2.0" },
});

export default mongoose.model("DrugInteraction", DrugInteractionSchema);
