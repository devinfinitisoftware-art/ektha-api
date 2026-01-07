/* eslint-disable no-undef */
/* eslint-disable no-unused-vars */
import { User } from "../models/User.js";
import { buildPagination } from "../utils/paginate.js";
import { Booking } from "../models/Booking.js";

/** GET /v1/admin/counselors */
export async function adminListCounselors(req, res) {
  const { status, q, page, limit, sort } = req.query;
  const { skip, limit: l } = buildPagination({ page, limit });

  const filter = { role: "counselor", isDeleted: { $ne: true } };
  if (status) filter["verification.status"] = status;

  if (q) {
    const rx = new RegExp(q, "i");
    filter.$or = [
      { firstName: rx },
      { lastName: rx },
      { fullName: rx },
      { email: rx },
      { degree: rx },
      { subjects: rx },
    ];
  }

  const sortMap = {
    recent: { createdAt: -1 },
    rating_desc: { ratingAvg: -1, ratingCount: -1 },
    hr_asc: { hourlyRate: 1 },
    hr_desc: { hourlyRate: -1 },
  };

  const projection = {
    firstName: 1,
    lastName: 1,
    fullName: 1,
    email: 1,
    degree: 1,
    subjects: 1,
    hourlyRate: 1,
    ratingAvg: 1,
    ratingCount: 1,
    verification: 1,
    createdAt: 1,
  };

  const cursor = User.find(filter, projection, { lean: true })
    .collation({ locale: "en", strength: 2 })
    .skip(skip)
    .limit(l)
    .sort(sortMap[sort] || sortMap.recent);

  const [items, total] = await Promise.all([
    cursor.exec(),
    User.countDocuments(filter),
  ]);
  res.json({ items, total, page: Number(page) || 1, limit: l });
}

/** GET /v1/admin/counselors/:id */
export async function adminGetCounselor(req, res) {
  const { id } = req.params;
  const doc = await User.findOne(
    { _id: id, role: "counselor", isDeleted: { $ne: true } },
    {
      firstName: 1,
      lastName: 1,
      fullName: 1,
      email: 1,
      degree: 1,
      subjects: 1,
      hourlyRate: 1,
      bio: 1,
      ratingAvg: 1,
      ratingCount: 1,
      verification: 1,
      createdAt: 1,
    },
    { lean: true }
  );
  if (!doc) return res.status(404).json({ error: "NOT_FOUND" });
  res.json(doc);
}

/** PATCH /v1/admin/counselors/:id/verify */
export async function adminVerifyCounselor(req, res) {
  const { id } = req.params;
  const { action, reason } = req.body;

  const status = action === "approve" ? "approved" : "rejected";
  const out = await User.findOneAndUpdate(
    { _id: id, role: "counselor" },
    {
      $set: {
        "verification.status": status,
        "verification.reviewedAt": new Date(),
        "verification.reviewerId": req.user._id,
        ...(reason ? { "verification.reason": reason } : {}),
      },
    },
    { new: true }
  )
    .select({ verification: 1 })
    .lean();

  if (!out) return res.status(404).json({ error: "NOT_FOUND" });
  res.json({ ok: true, verification: out.verification });
}


// api added by talha for admin dashboard statistics 
/** GET /v1/admin/counselors/statistics */
export async function adminCounselorStatistics(req, res) {
  try {
    const match = { role: "counselor", isDeleted: { $ne: true } };

    const stats = await User.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$verification.status",
          count: { $sum: 1 },
        },
      },
    ]);

    const summary = {
      pending: 0,
      approved: 0,
      rejected: 0,
      invoiceApproved: 0, 
    };

    stats.forEach((s) => {
      if (s._id === "pending") summary.pending = s.count;
      if (s._id === "approved") summary.approved = s.count;
      if (s._id === "rejected") summary.rejected = s.count;
    });

    // if you have it 
    const invoiceApprovedCount = await User.countDocuments({
      role: "counselor",
      "verification.invoiceApproved": true,
    });
    summary.invoiceApproved = invoiceApprovedCount;

    res.json({
      ok: true,
      statistics: summary,
    });
  } catch (error) {
    res.status(500).json({ error: "INTERNAL_SERVER_ERROR" });
  }
}

// api added by talha
/** GET /v1/admin/counselors/pending-approvals */
export async function adminPendingCounselorApprovals(req, res) {
  try {
    const { page = 1, limit = 10, q } = req.query;
    const { skip, limit: l } = buildPagination({ page, limit });

    // Base filter for counselors with pending verification
    const filter = { 
      role: "counselor", 
      isDeleted: { $ne: true },
      "verification.status": "pending"
    };

    // Search filter
    if (q) {
      const rx = new RegExp(q, "i");
      filter.$or = [
        { firstName: rx },
        { lastName: rx },
        { fullName: rx },
        { email: rx },
        { degree: rx },
      ];
    }

    // Projection for the data needed in the pending approvals table
    const projection = {
      _id: 1,
      firstName: 1,
      lastName: 1,
      fullName: 1,
      email: 1,
      degree: 1,
      subjects: 1,
      hourlyRate: 1,
      "verification.status": 1,
      "verification.docs": 1,
      createdAt: 1,
      updatedAt: 1,
    };

    const [items, total] = await Promise.all([
      User.find(filter, projection, { lean: true })
        .collation({ locale: "en", strength: 2 })
        .sort({ createdAt: -1 }) // Show most recent first
        .skip(skip)
        .limit(l)
        .exec(),
      User.countDocuments(filter)
    ]);

    // Transform the data to match your frontend structure
    const transformedItems = items.map(counselor => {
      // Calculate profile completion status
      const hasDegree = !!counselor.degree;
      const hasSubjects = counselor.subjects && counselor.subjects.length > 0;
      const hasHourlyRate = !!counselor.hourlyRate;
      const hasVerificationDocs = counselor.verification?.docs && 
        counselor.verification.docs.some(doc => doc.status === "uploaded");
      
      const isProfileComplete = hasDegree && hasSubjects && hasHourlyRate && hasVerificationDocs;
      
      // Generate user initials for avatar
      const initials = counselor.firstName && counselor.lastName 
        ? `${counselor.firstName[0]}${counselor.lastName[0]}`.toUpperCase()
        : 'US';
      
      // Format date relative to now
      const formatRelativeTime = (date) => {
        const now = new Date();
        const diffMs = now - new Date(date);
        const diffMins = Math.floor(diffMs / (1000 * 60));
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        
        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
        if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
        if (diffDays === 1) return 'Yesterday';
        if (diffDays < 7) return `${diffDays} days ago`;
        
        return new Date(date).toLocaleDateString('en-US', { 
          month: 'short', 
          day: 'numeric', 
          year: 'numeric' 
        });
      };

      return {
        id: `#CM${counselor._id.toString().slice(-4).toUpperCase()}`,
        userId: counselor._id,
        user: counselor.fullName || `${counselor.firstName} ${counselor.lastName}`,
        email: counselor.email,
        profile: isProfileComplete ? 'Complete' : 'Un Completed',
        date: formatRelativeTime(counselor.createdAt),
        status: 'Pending',
        avatar: initials,
        degree: counselor.degree,
        subjects: counselor.subjects,
        hourlyRate: counselor.hourlyRate,
        verificationDocs: counselor.verification?.docs || [],
        createdAt: counselor.createdAt
      };
    });

    res.json({
      items: transformedItems,
      total,
      page: Number(page),
      limit: l,
      hasMore: skip + l < total
    });

  } catch (error) {
    console.error('Error fetching pending approvals:', error);
    res.status(500).json({ error: "INTERNAL_SERVER_ERROR" });
  }
}

/**
 * @route   GET /api/dashboard/stats
 * @desc    Get dashboard statistics
 */
export const getAdminDashboardStats = async (req, res) => {
  try {
    // Get total users count
    const totalUsers = await User.countDocuments();

    // Get pending approvals count (counselors with verification status = 'pending')
    const pendingApprovals = await User.countDocuments({
      role: 'counselor',
      'verification.status': 'pending'
    });

    // Get sessions this month count (confirmed/completed bookings in current month)
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const sessionsThisMonth = await Booking.countDocuments({
      start: { $gte: startOfMonth, $lte: endOfMonth },
      status: { $in: ['completed'] }
    });

    // Return the stats - disputes remain 0 for now
    const stats = {
      totalUsers,
      pendingApprovals,
      sessionsThisMonth,
      disputes: 0 // Will be implemented later
    };

    res.status(200).json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('Error fetching dashboard stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard statistics',
      error: error.message
    });
  }
};