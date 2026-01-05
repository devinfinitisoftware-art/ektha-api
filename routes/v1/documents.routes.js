import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import {
  shareDocSchema,
  listDocsSchema,
  feedbackSchema,
  unshareSchema,
  myDocsSchema,
} from "../../validations/documents.validation.js";
import {
  postShare,
  getBookingDocs,
  postFeedback,
  postUnshare,
  getMyDocs,

  // NEW
  uploadBookingDoc,
  presignBookingDoc,
  uploadFeedbackArtifact,
  listDocsSharedByStudents,
  listDocsSharedByCounselors,
  getStudentDocumentAnalytics

} from "../../controllers/documents.controller.js";

import { uploadSingle } from "../../middleware/upload.multer.js";


const router = Router();

// Student central list
router.get("/docs/me", requireAuth, validate(myDocsSchema), getMyDocs);

// Per-booking share/list
router.post(
  "/bookings/:bookingId/docs/share",
  requireAuth,
  validate(shareDocSchema),
  postShare
);
router.get(
  "/bookings/:bookingId/docs",
  requireAuth,
  validate(listDocsSchema),
  getBookingDocs
);

// NEW: multipart upload (student)
router.post(
  "/bookings/:bookingId/docs/upload",
  requireAuth,
  uploadSingle,
  uploadBookingDoc
);

// NEW: pre-signed PUT (student)
router.post(
  "/bookings/:bookingId/docs/presign",
  requireAuth,
  presignBookingDoc
);

// Counselor feedback
router.post(
  "/bookings/:bookingId/docs/:docId/feedback",
  requireAuth,
  validate(feedbackSchema),
  postFeedback
);

// NEW: counselor annotated artifact (multipart)
router.post(
  "/bookings/:bookingId/docs/:docId/feedback/upload",
  requireAuth,
  uploadSingle,
  uploadFeedbackArtifact
);

// Student revoke (allow redundant `/docs` in client paths)
router.post(
  "/bookings/:bookingId/docs(?:/docs)?/:docId/unshare",
  requireAuth,
  validate(unshareSchema),
  postUnshare
);


router.get("/documents-shared-by-students", requireAuth, listDocsSharedByStudents);
router.get("/documents-shared-by-counselors", requireAuth, listDocsSharedByCounselors);

router.get('/document-requests', requireAuth, getStudentDocumentAnalytics);

export default router;
