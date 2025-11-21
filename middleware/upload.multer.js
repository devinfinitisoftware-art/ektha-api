import multer from "multer";
import { isAllowedMime } from "../utils/mime.js";

// Memory storage so we can scan/validate before S3
const storage = multer.memoryStorage();

export const uploadSingle = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB max; adjust if needed
  },
  fileFilter: (_req, file, cb) => {
    if (!isAllowedMime(file.mimetype)) {
      return cb(new Error("UNSUPPORTED_FILE_TYPE"));
    }
    cb(null, true);
  },
}).single("file");

export const uploadMulti = multer({
  storage,
  limits: {
    fileSize: 20 * 1024 * 1024, // per file
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    if (!isAllowedMime(file.mimetype)) {
      return cb(new Error("UNSUPPORTED_FILE_TYPE"));
    }
    cb(null, true);
  },
}).array("files", 5);
