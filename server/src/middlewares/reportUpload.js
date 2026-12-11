import multer from "multer";

// Uploaded health reports go to a temporary folder and are deleted once the
// text has been read. One PDF per request, 10 MB at most.
const reportUpload = multer({
  dest: "uploads/",
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});

/**
 * Accepts the `file` field of a multipart form. Upload problems (such as a
 * file over the size limit) are answered as JSON instead of an HTML error page.
 */
export function uploadReportFile(req, res, next) {
  reportUpload.single("file")(req, res, (err) => {
    if (!err) return next();
    const tooLarge = err.code === "LIMIT_FILE_SIZE";
    return res.status(tooLarge ? 413 : 400).json({
      error: tooLarge ? "The file is larger than 10 MB." : "Could not read the uploaded file.",
    });
  });
}
