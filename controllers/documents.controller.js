/* eslint-disable no-undef */
import { Booking } from "../models/Booking.js";
import { Document } from "../models/Document.js";
import {
  shareDocument,
  listBookingDocs,
  addFeedback,
  unshareDocument,
  listMyDocuments,
  uploadBookingDocBuffer,
  presignBookingDocPut,
  uploadFeedbackArtifactBuffer,
} from "../services/documents.service.js";

export async function postShare(req, res) {
  const { bookingId } = req.params;
  const { s3Key, url, title, mimeType, sizeBytes } = req.body;
  const doc = await shareDocument({
    user: req.user,
    bookingId,
    s3Key,
    url,
    title,
    mimeType,
    sizeBytes,
  });
  res.status(201).json(doc);
}

export async function getBookingDocs(req, res) {
  const { bookingId } = req.params;
  const docs = await listBookingDocs({ user: req.user, bookingId });
  res.json({ items: docs });
}

export async function postFeedback(req, res) {
  const { bookingId, docId } = req.params;
  const { note, annotatedUrl } = req.body;
  const updated = await addFeedback({
    user: req.user,
    bookingId,
    docId,
    note,
    annotatedUrl,
  });
  res.json(updated);
}

export async function postUnshare(req, res) {
  const { bookingId, docId } = req.params;
  const out = await unshareDocument({ user: req.user, bookingId, docId });
  res.json(out);
}

export async function getMyDocs(req, res) {
  const { page = 1, limit = 20 } = req.query;
  const out = await listMyDocuments({
    userId: req.user._id,
    page: Number(page),
    limit: Number(limit),
  });
  res.json(out);
}

/** NEW: Multipart upload (student) -> compress if image -> S3 -> attach to booking */
export async function uploadBookingDoc(req, res) {
  const { bookingId } = req.params;
  const file = req.file;
  if (!file) return res.status(400).json({ error: "NO_FILE" });

  const out = await uploadBookingDocBuffer({
    user: req.user,
    bookingId,
    buffer: file.buffer,
    originalName: file.originalname,
    contentType: file.mimetype,
  });
  res.status(201).json(out);
}

/** NEW: Pre-signed PUT for large client uploads (student) */
export async function presignBookingDoc(req, res) {
  const { bookingId } = req.params;
  const { contentType, ext } = req.body || {};
  if (!contentType)
    return res.status(400).json({ error: "CONTENT_TYPE_REQUIRED" });

  const signed = await presignBookingDocPut({
    user: req.user,
    bookingId,
    contentType,
    ext,
  });
  res.json({ ok: true, ...signed });
}

/** NEW: Counselor uploads annotated artifact (multipart) */
export async function uploadFeedbackArtifact(req, res) {
  const { bookingId, docId } = req.params;
  const file = req.file;
  if (!file) return res.status(400).json({ error: "NO_FILE" });

  const out = await uploadFeedbackArtifactBuffer({
    user: req.user,
    bookingId,
    docId,
    buffer: file.buffer,
    originalName: file.originalname,
    contentType: file.mimetype,
  });
  res.status(201).json(out);
}


// new apis
export async function listDocsSharedByStudents(req, res) {
  const counselorId = req.user._id;

  const docs = await Document.find({
    "shared.counselorId": counselorId,
  })
    .populate("ownerId", "firstName lastName fullName avatarUrl")
    .sort({ updatedAt: -1 });

  res.json({ items: docs });
}

// GET all documents shared by counselors
export async function listDocsSharedByCounselors(req, res) {
  const studentId = req.user._id;

  const bookings = await Booking.find({ studentId })
    .select("_id")
    .lean();

  const bookingIds = bookings.map(b => b._id);

  const docs = await Document.find({
    "shared.bookingId": { $in: bookingIds },
    "shared.revokedAt": null,
  })
    .populate("ownerId", "firstName lastName fullName avatarUrl")
    .sort({ updatedAt: -1 });

  res.json({ items: docs });
}

/**
 * Get document sharing analytics for student
 * Shows documents student has shared with counselors and their status
 */
export async function getStudentDocumentAnalytics(req, res) {
  try {
    // Only students can access this
    if (req.user.role !== "student") {
      return res.status(403).json({
        success: false,
        error: "Access denied. Only students can view their document analytics"
      });
    }

    const studentId = req.user._id;
    const limit = parseInt(req.query.limit) || 4;

    // Find all documents owned by this student that have been shared
    const studentDocuments = await Document.find({
      ownerId: studentId,
      "shared.counselorId": { $exists: true }, // Only shared documents
      "shared.revokedAt": null // Not revoked
    })
    .sort({ "shared.sharedAt": -1 })
    .limit(limit)
    .populate("shared.counselorId", "firstName lastName fullName avatarUrl")
    .populate("shared.bookingId", "start status")
    .lean();

    // Format document analytics for student
    const formattedAnalytics = studentDocuments.map((doc, index) => {
      const counselor = doc.shared.counselorId;
      const booking = doc.shared.bookingId;
      
      // Get relative time
      const getRelativeTime = (date) => {
        const now = new Date();
        const docDate = new Date(date || doc.createdAt);
        const diffMs = now - docDate;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return "Just now";
        if (diffMins === 1) return "1 minute ago";
        if (diffMins < 60) return `${diffMins} minutes ago`;
        if (diffHours === 1) return "1 hour ago";
        if (diffHours < 24) return `${diffHours} hours ago`;
        if (diffDays === 1) return "1 day ago";
        if (diffDays < 7) return `${diffDays} days ago`;
        
        return docDate.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric"
        });
      };

      // Determine document status based on feedback
      const hasFeedback = doc.feedback && doc.feedback.length > 0;
      const status = hasFeedback ? "Reviewed" : "Pending";

      // Get counselor initials for avatar
      const getInitials = (name) => {
        if (!name) return 'CO';
        return name
          .split(' ')
          .map(word => word[0])
          .join('')
          .toUpperCase()
          .slice(0, 2);
      };

      // Generate a readable document ID
      const documentId = `#DOC${(index + 1).toString().padStart(4, '0')}`;

      // Get latest feedback if exists
      const latestFeedback = hasFeedback && doc.feedback.length > 0 
        ? doc.feedback[doc.feedback.length - 1]
        : null;

      return {
        id: doc._id,
        documentId: documentId,
        bookingId: booking?._id,
        counselorName: counselor?.fullName || 
                      `${counselor?.firstName || ''} ${counselor?.lastName || ''}`.trim() ||
                      "Counselor",
        counselorAvatar: getInitials(counselor?.fullName || counselor?.firstName),
        counselorAvatarUrl: counselor?.avatarUrl,
        time: getRelativeTime(doc.shared.sharedAt),
        status: status,
        documentTitle: doc.title || "Untitled Document",
        documentType: doc.contentType || "Document",
        fileSize: doc.sizeBytes ? 
                  `${(doc.sizeBytes / 1024 / 1024).toFixed(1)} MB` : 
                  "Unknown size",
        sharedAt: doc.shared.sharedAt,
        sessionDate: booking?.start ? 
                    new Date(booking.start).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric"
                    }) : null,
        sessionTime: booking?.start ?
                    new Date(booking.start).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                      hour12: true
                    }) : null,
        hasFeedback: hasFeedback,
        feedbackCount: doc.feedback?.length || 0,
        latestFeedback: latestFeedback ? {
          note: latestFeedback.note,
          annotatedUrl: latestFeedback.annotatedUrl,
          date: latestFeedback.createdAt
        } : null,
        canViewFeedback: hasFeedback,
        downloadUrl: doc.url || 
                    (doc.s3Key ? `/api/documents/download/${doc._id}` : null),
        viewFeedbackUrl: hasFeedback ? `/api/documents/${doc._id}/feedback` : null
      };
    });

    // Get comprehensive analytics counts
    const analyticsCounts = await Document.aggregate([
      {
        $match: {
          ownerId: studentId,
          "shared.counselorId": { $exists: true },
          "shared.revokedAt": null
        }
      },
      {
        $facet: {
          // Total documents shared
          total: [{ $count: "count" }],
          
          // Documents with feedback
          reviewed: [
            { $match: { feedback: { $exists: true, $ne: [] } } },
            { $count: "count" }
          ],
          
          // Documents pending feedback
          pending: [
            { $match: { $or: [
              { feedback: { $exists: false } },
              { feedback: { $size: 0 } }
            ] } },
            { $count: "count" }
          ],
          
          // Documents shared in last 7 days
          recent: [
            { 
              $match: { 
                "shared.sharedAt": { 
                  $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) 
                } 
              } 
            },
            { $count: "count" }
          ],
          
          // Documents by type
          byType: [
            { 
              $group: {
                _id: { $ifNull: ["$contentType", "unknown"] },
                count: { $sum: 1 }
              }
            }
          ]
        }
      }
    ]);

    // Process the analytics data
    const counts = {
      total: analyticsCounts[0]?.total?.[0]?.count || 0,
      reviewed: analyticsCounts[0]?.reviewed?.[0]?.count || 0,
      pending: analyticsCounts[0]?.pending?.[0]?.count || 0,
      recent: analyticsCounts[0]?.recent?.[0]?.count || 0,
      byType: analyticsCounts[0]?.byType || []
    };

    return res.json({
      success: true,
      data: {
        analytics: formattedAnalytics,
        counts: counts,
        total: formattedAnalytics.length,
        limit: limit,
        userRole: req.user.role,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error("Error getting student document analytics:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to fetch document analytics",
      details: process.env.NODE_ENV === "development" ? error.message : undefined
    });
  }
}