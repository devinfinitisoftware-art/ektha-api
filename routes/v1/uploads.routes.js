import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { uploadSingle, uploadMulti } from "../../middleware/upload.multer.js";
import {
  uploadSingleController,
  uploadMultiController,
  presignPutController,
  presignGetController,
  deleteController,
} from "../../controllers/uploads.controller.js";

const router = Router();

// Direct server uploads (Multer -> S3)
router.post(
  "/uploads/single",
  requireAuth,
  uploadSingle,
  uploadSingleController
);
router.post("/uploads/multi", requireAuth, uploadMulti, uploadMultiController);

// Client direct-to-S3 via pre-signed URLs
router.post("/uploads/presign/put", requireAuth, presignPutController);
router.post("/uploads/presign/get", requireAuth, presignGetController);

// Delete object
router.delete("/uploads", requireAuth, deleteController);

export default router;
