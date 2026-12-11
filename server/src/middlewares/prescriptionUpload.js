import multer from "multer";

// A prescription photo or PDF. It is kept in memory only, read once and
// dropped: nothing is written to disk. One file per request, 10 MB at most.
const MAX_BYTES = 10 * 1024 * 1024;

const prescriptionUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
});

// Allowed file types: the name must end in one of these extensions AND the
// first bytes of the file must match (the Content-Type header is not trusted).
const FILE_TYPES = [
  { kind: "pdf", extensions: [".pdf"], matches: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  { kind: "jpeg", extensions: [".jpg", ".jpeg"], matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    kind: "png",
    extensions: [".png"],
    matches: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    kind: "webp",
    extensions: [".webp"],
    matches: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
  },
];

/**
 * The kind of file ("pdf", "jpeg", "png", "webp"), or null when the name and
 * the content do not both match one allowed type.
 */
export function detectPrescriptionFileKind(originalName, buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  const name = String(originalName || "").toLowerCase();
  const type = FILE_TYPES.find((t) => t.extensions.some((ext) => name.endsWith(ext)));
  if (!type || !type.matches(buffer)) return null;
  return type.kind;
}

/**
 * Accepts the `file` field of a multipart form and sets `req.fileKind`.
 * Problems are answered as JSON.
 */
export function uploadPrescriptionFile(req, res, next) {
  prescriptionUpload.single("file")(req, res, (err) => {
    if (err) {
      const tooLarge = err.code === "LIMIT_FILE_SIZE";
      return res.status(tooLarge ? 413 : 400).json({
        success: false,
        message: tooLarge ? "The file is larger than 10 MB." : "Could not read the uploaded file.",
      });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Please choose a photo or PDF of the prescription." });
    }
    const kind = detectPrescriptionFileKind(req.file.originalname, req.file.buffer);
    if (!kind) {
      return res.status(400).json({
        success: false,
        message: "Please upload a PDF, JPG, PNG or WebP file.",
      });
    }
    req.fileKind = kind;
    return next();
  });
}
