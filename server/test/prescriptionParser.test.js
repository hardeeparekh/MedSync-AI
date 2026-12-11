import { describe, it, expect } from "vitest";
import {
  cleanMedicineName,
  slotsFromDashPattern,
  slotsFromFrequencyWords,
  durationDaysFromText,
  buildDraft,
  buildDraftsFromExtraction,
} from "../src/utils/prescriptionParser.js";
import { detectPrescriptionFileKind } from "../src/middlewares/prescriptionUpload.js";
import { parseMedicineInput } from "../src/utils/medicineValidation.js";

const TODAY = new Date(2026, 0, 10); // 10 Jan 2026
const times = (draft) => draft.medication.dosageTimes.map((d) => d.time);

describe("cleanMedicineName", () => {
  it("drops the dosage form and the strength", () => {
    expect(cleanMedicineName("Tab. Paracetamol 500mg")).toBe("Paracetamol");
    expect(cleanMedicineName("Cap Amoxicillin 250 mg")).toBe("Amoxicillin");
    expect(cleanMedicineName("Syp. Ascoril LS")).toBe("Ascoril LS");
  });
});

describe("dose times", () => {
  it("reads the 1-0-1 notation", () => {
    expect(slotsFromDashPattern("1-0-1")).toEqual(["morning", "night"]);
    expect(slotsFromDashPattern("1-1-1 after food")).toEqual(["morning", "afternoon", "night"]);
    expect(slotsFromDashPattern("0 - 0 - 1")).toEqual(["night"]);
    expect(slotsFromDashPattern("1-0-0-1")).toEqual(["morning", "night"]);
    expect(slotsFromDashPattern("twice daily")).toBeNull();
  });

  it("reads the abbreviations", () => {
    expect(slotsFromFrequencyWords("BD")).toEqual(["morning", "night"]);
    expect(slotsFromFrequencyWords("TDS")).toEqual(["morning", "afternoon", "night"]);
    expect(slotsFromFrequencyWords("OD")).toEqual(["morning"]);
    expect(slotsFromFrequencyWords("HS")).toEqual(["night"]);
    expect(slotsFromFrequencyWords("once daily at night")).toEqual(["night"]);
  });

  it("prefers what is written over the model's own flags", () => {
    const draft = buildDraft(
      { name: "Metformin", frequency_text: "1-0-1", timing: { morning: true, afternoon: true, evening: false, night: false } },
      TODAY
    );
    expect(times(draft)).toEqual(["08:00", "20:00"]);
    expect(draft.medication.frequency).toBe("2 times a day");
  });

  it("falls back to once a morning with a warning when nothing is clear", () => {
    const draft = buildDraft({ name: "Vitamin D3", frequency_text: "" }, TODAY);
    expect(times(draft)).toEqual(["08:00"]);
    expect(draft.warnings.join(" ")).toMatch(/not clear/);
  });
});

describe("duration", () => {
  it("reads days, weeks and months", () => {
    expect(durationDaysFromText("x 5 days")).toBe(5);
    expect(durationDaysFromText("for 2 weeks")).toBe(14);
    expect(durationDaysFromText("1 month")).toBe(30);
    expect(durationDaysFromText("")).toBeNull();
  });

  it("ends on the last day of the course", () => {
    const draft = buildDraft({ name: "Azithromycin", frequency_text: "OD", duration_text: "x 3 days" }, TODAY);
    expect(draft.medication.startDate).toBe("2026-01-10");
    expect(draft.medication.endDate).toBe("2026-01-12");
  });
});

describe("buildDraft", () => {
  it("leaves SOS medicines unselected", () => {
    const draft = buildDraft({ name: "Ibuprofen", frequency_text: "SOS", as_needed: true }, TODAY);
    expect(draft.include).toBe(false);
    expect(draft.warnings.join(" ")).not.toMatch(/not clear/);
  });

  it("shows a dose once when strength and dose are the same", () => {
    const draft = buildDraft({ name: "Syp. Ascoril LS", strength: "10 ml", dose: "10 ml", frequency_text: "SOS" }, TODAY);
    expect(draft.medication.dosageAmount).toBe("10 ml");
  });

  it("produces a medicine the add validation accepts", () => {
    const draft = buildDraft(
      { name: "Tab Pantoprazole 40mg", strength: "40 mg", dose: "1 tablet", frequency_text: "OD", food: "before food", duration_days: 14 },
      TODAY
    );
    const parsed = parseMedicineInput(draft.medication);
    expect(parsed.ok).toBe(true);
    expect(parsed.value.pillName).toBe("Pantoprazole");
    expect(parsed.value.dosageAmount).toBe("40 mg, 1 tablet");
  });

  it("adds the unit to a bare dose number", () => {
    expect(buildDraft({ name: "Tab. Augmentin", strength: "625 mg", dose: "1", frequency_text: "1-0-1" }, TODAY).medication.dosageAmount).toBe("625 mg, 1 tablet");
    expect(buildDraft({ name: "Tab Dolo 650", dose: "1 tab", frequency_text: "TDS" }, TODAY).medication.dosageAmount).toBe("1 tablet");
    expect(buildDraft({ name: "Cap. Omez", dose: "2", frequency_text: "OD" }, TODAY).medication.dosageAmount).toBe("2 capsules");
  });

  it("flags only medicines the model had to guess", () => {
    expect(buildDraft({ name: "Augmentin", frequency_text: "BD", hard_to_read: false }, TODAY).confidence).toBe("high");
    expect(buildDraft({ name: "Augmentin", frequency_text: "BD", hard_to_read: true }, TODAY).confidence).toBe("low");
  });

  it("drops entries without a name", () => {
    const result = buildDraftsFromExtraction({ medicines: [{ name: "" }, { name: "Cetirizine", frequency_text: "HS" }] }, TODAY);
    expect(result.drafts).toHaveLength(1);
    expect(times(result.drafts[0])).toEqual(["20:00"]);
  });
});

describe("detectPrescriptionFileKind", () => {
  const pad = (bytes) => Buffer.concat([Buffer.from(bytes), Buffer.alloc(16)]);
  it("needs both the extension and the content to match", () => {
    expect(detectPrescriptionFileKind("rx.pdf", pad([...Buffer.from("%PDF-1.7")]))).toBe("pdf");
    expect(detectPrescriptionFileKind("rx.jpg", pad([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(detectPrescriptionFileKind("rx.png", pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("png");
    expect(detectPrescriptionFileKind("rx.pdf", pad([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
    expect(detectPrescriptionFileKind("rx.exe", pad([...Buffer.from("%PDF-1.7")]))).toBeNull();
  });
});
