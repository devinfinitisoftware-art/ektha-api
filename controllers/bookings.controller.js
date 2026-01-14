/* eslint-disable no-undef */
import { Availability } from "../models/Availability.js";
import { Booking } from "../models/Booking.js";
import { isOverlap } from "../utils/overlap.js";
import { generateSlots } from "../services/availability.service.js";
import {
  createBooking,
  createInstantBooking,
  listMyBookings,
  completeBooking,
  cancelBooking,
  recreateBookingMeet,
  approveBooking,
  rejectBooking,
} from "../services/bookings.service.js";
import { logger } from "../utils/logger.js";
import { Message } from "../models/Message.js";

export async function searchSlots(req, res) {
  const { counselorId, from, to, slotSizeMin } = req.body;
  const av = await Availability.findOne({ counselorId }).lean();
  const size = slotSizeMin || av?.slotSizeMin || 60;
  const weekly = av?.weekly || [];

  let slots = generateSlots(weekly, size, from, to);

  const existing = await Booking.find({
    counselorId,
    status: { $in: ["pending", "confirmed"] },
    $or: [{ start: { $lt: new Date(to) }, end: { $gt: new Date(from) } }],
  })
    .select("start end")
    .lean();

  if (existing.length) {
    slots = slots.filter(
      (s) =>
        !existing.some((b) =>
          isOverlap(new Date(s.start), new Date(s.end), b.start, b.end)
        )
    );
  }

  res.json({ slots });
}

export async function create(req, res) {
  if (req.user.role !== "student")
    return res.status(403).json({ error: "FORBIDDEN" });
  const out = await createBooking({ studentId: req.user._id, ...req.body });
  res.status(201).json(out);
}

export async function createInstant(req, res) {
  if (req.user.role !== "student")
    return res.status(403).json({ error: "FORBIDDEN" });

  const out = await createInstantBooking({
    studentId: req.user._id,
    currentUser: req.user, 
    ...req.body,
  });

  res.status(201).json(out);
}

export async function myBookings(req, res) {
  const role = req.query.role || req.user.role;
  const items = await listMyBookings(req.user._id, role);
  res.json({ items });
}

export async function complete(req, res) {
  const out = await completeBooking(req.params.id);
  res.json(out);
}

export async function cancel(req, res) {
  const out = await cancelBooking(req.params.id);
  res.json(out);
}

export async function getById(req, res) {
  const b = await Booking.findById(req.params.id).lean();
  if (!b) return res.status(404).json({ error: "NOT_FOUND" });
  res.json(b);
}

export async function approve(req, res) {
  const out = await approveBooking({
    bookingId: req.params.id,
    user: req.user,
  });
  res.json(out);
}

export async function reject(req, res) {
  const out = await rejectBooking({
    bookingId: req.params.id,
    user: req.user,
  });
  res.json(out);
}

/**
 * Recreate/attach Google Meet to an existing booking.
 * Allowed: booking student, booking counselor, admin.
 */
export async function recreateGoogleMeet(req, res) {
  try {
    const { id } = req.params;

    const result = await recreateBookingMeet({
      bookingId: id,
      currentUser: req.user,
    });

    return res.json({
      ok: true,
      meeting: result.meeting,
      booking: result.booking,
    });
  } catch (err) {
    logger.error({ err }, "recreateGoogleMeet failed");

    const status = err?.status || 500;
    const code = err?.code || "MEET_CREATE_FAILED";

    return res.status(status).json({
      error: code,
      message: err?.message || "Failed to create Meet",
    });
  }
}
/**
 * Get only upcoming appointment and completed appointments count
 */
export async function getAppointmentStats(req, res) {
  try {
    const userId = req.user._id;
    const role = req.user.role;
    const now = new Date();

    // Get start and end of today
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    // Determine if this is a counselor or a student
    const baseFilter = role === "counselor"
      ? { counselorId: userId }
      : { studentId: userId };

    /* 🔹 Get all ● upcoming appointments (sorted earliest → latest)
       🔹 Get count of completed appointments
       🔹 Get today's sessions (for counselor only)
    */
    const [upcomingAppointments, completedCount, todaysSessions] = await Promise.all([
      Booking.find({
        ...baseFilter,
        status: "confirmed",
        start: { $gt: now }
      })
      .sort({ start: 1 })
      .populate(
        role === "counselor" ? "studentId" : "counselorId",
        "firstName lastName fullName avatarUrl email"
      )
      .select("start end status meetingJoinUrl")
      .lean(),

      Booking.countDocuments({
        ...baseFilter,
        status: "completed"
      }),
      
      // Only fetch today's sessions for counselors
      role === "counselor" ? Booking.countDocuments({
        counselorId: userId,
        start: { $gte: startOfDay, $lte: endOfDay },
        status: "confirmed"
      }) : Promise.resolve(0)
    ]);

    /* 🔹 Format all upcoming appointments */
    const formattedUpcoming = upcomingAppointments.map(appt => {
      const startTime = new Date(appt.start);
      const endTime = new Date(appt.end);

      const person = role === "counselor"
        ? appt.studentId
        : appt.counselorId;

      return {
        id: appt._id,
        startTime: appt.start,
        endTime: appt.end,
        timeDisplay: startTime.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true
        }),
        dateDisplay: startTime.toLocaleDateString("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric"
        }),
        status: appt.status,
        durationMinutes: Math.round((endTime - startTime) / (1000 * 60)),
        meetingJoinUrl: appt.meetingJoinUrl,
        hasMeeting: !!appt.meetingJoinUrl,

        person: {
          id: person?._id,
          name:
            person?.fullName ||
            `${person?.firstName || ""} ${person?.lastName || ""}`.trim(),
          avatar: person?.avatarUrl,
          email: person?.email
        }
      };
    });

    /* 🔹 FINAL RESPONSE */
    return res.json({
      success: true,
      data: {
        upcomingAppointments: formattedUpcoming,
        totalUpcoming: formattedUpcoming.length,
        completedAppointments: completedCount,
        todaysSessions: role === "counselor" ? todaysSessions : 0, // Add today's sessions
        userRole: role,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error("Error getting appointment stats:", error);

    return res.status(500).json({
      success: false,
      error: "Failed to fetch appointment statistics",
      details: process.env.NODE_ENV === "development" ? error.message : undefined
    });
  }
}


/**
 * Get upcoming confirmed sessions (max 4)
 * For counselor: shows student info
 * For student: shows counselor info
 * Includes view more link
 */
export async function getUpcomingSessions(req, res) {
  try {
    const userId = req.user._id;
    const role = req.user.role;
    const now = new Date();
    const limit = parseInt(req.query.limit) || 4;

    // Determine filter based on role
    const baseFilter = role === "counselor"
      ? { counselorId: userId, status: "confirmed" }
      : { studentId: userId, status: "confirmed" };

    // Get upcoming sessions
    const upcomingSessions = await Booking.find({
      ...baseFilter,
      start: { $gt: now }
    })
    .sort({ start: 1 })
    .limit(limit)
    .populate(
      role === "counselor" ? "studentId" : "counselorId",
      "firstName lastName fullName avatarUrl email"
    )
    .select("start end status meetingJoinUrl")
    .lean();

    // Format sessions
    const formattedSessions = upcomingSessions.map(session => {
      const startTime = new Date(session.start);
      const endTime = new Date(session.end);
      
      const person = role === "counselor"
        ? session.studentId
        : session.counselorId;

      // Get initials for avatar
      const getInitials = (name) => {
        if (!name) return 'U';
        return name
          .split(' ')
          .map(word => word[0])
          .join('')
          .toUpperCase()
          .slice(0, 2);
      };

      return {
        id: session._id,
        bookingId: `#${session._id.toString().slice(-6).toUpperCase()}`,
        name: person?.fullName || `${person?.firstName || ''} ${person?.lastName || ''}`.trim(),
        time: startTime.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true
        }),
        date: startTime.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric"
        }),
        fullDate: startTime.toLocaleDateString("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric"
        }),
        avatar: getInitials(person?.fullName || person?.firstName || 'User'),
        avatarUrl: person?.avatarUrl,
        email: person?.email,
        startTime: session.start,
        endTime: session.end,
        durationMinutes: Math.round((endTime - startTime) / (1000 * 60)),
        meetingJoinUrl: session.meetingJoinUrl,
        hasMeeting: !!session.meetingJoinUrl,
        status: session.status
      };
    });

    // Get total count for view more
    const totalUpcoming = await Booking.countDocuments({
      ...baseFilter,
      start: { $gt: now }
    });

    return res.json({
      success: true,
      data: {
        sessions: formattedSessions,
        total: totalUpcoming,
        limit,
        hasMore: totalUpcoming > limit,
        userRole: role,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error("Error getting upcoming sessions:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to fetch upcoming sessions",
      details: process.env.NODE_ENV === "development" ? error.message : undefined
    });
  }
}

/**
 * Get pending session approvals for counselor
 * Shows student info, time, date
 */
export async function getPendingApprovals(req, res) {
  try {
    const userId = req.user._id;
    
    // Only counselors can access this
    if (req.user.role !== "counselor") {
      return res.status(403).json({
        success: false,
        error: "Access denied. Only counselors can view pending approvals"
      });
    }

    const limit = parseInt(req.query.limit) || 7;

    // Get pending bookings for this counselor
    const pendingBookings = await Booking.find({
      counselorId: userId,
      status: "pending"
    })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate(
      "studentId",
      "firstName lastName fullName avatarUrl email"
    )
    .select("start end status createdAt")
    .lean();

    // Format pending sessions
    const formattedPending = pendingBookings.map(booking => {
      const startTime = new Date(booking.start);
      const endTime = new Date(booking.end);
      const student = booking.studentId;

      // Get initials for avatar
      const getInitials = (name) => {
        if (!name) return 'U';
        return name
          .split(' ')
          .map(word => word[0])
          .join('')
          .toUpperCase()
          .slice(0, 2);
      };

      return {
        id: booking._id,
        bookingId: `#${booking._id.toString().slice(-6).toUpperCase()}`,
        name: student?.fullName || `${student?.firstName || ''} ${student?.lastName || ''}`.trim(),
        time: startTime.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true
        }),
        date: startTime.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric"
        }),
        fullDate: startTime.toLocaleDateString("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric"
        }),
        avatar: getInitials(student?.fullName || student?.firstName || 'Student'),
        avatarUrl: student?.avatarUrl,
        email: student?.email,
        startTime: booking.start,
        endTime: booking.end,
        durationMinutes: Math.round((endTime - startTime) / (1000 * 60)),
        status: booking.status,
        requestedAt: booking.createdAt,
        canApprove: true,
        canReject: true
      };
    });

    // Get total pending count
    const totalPending = await Booking.countDocuments({
      counselorId: userId,
      status: "pending"
    });

    return res.json({
      success: true,
      data: {
        approvals: formattedPending,
        total: totalPending,
        limit,
        hasMore: totalPending > limit,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error("Error getting pending approvals:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to fetch pending approvals",
      details: process.env.NODE_ENV === "development" ? error.message : undefined
    });
  }
}


/**
 * Get top 3 counselors by completed sessions count
 */
export async function getTopCounselors(req, res) {
  try {
    // Aggregate to get counselors with highest completed sessions
    const topCounselors = await Booking.aggregate([
      {
        $match: {
          status: "completed" // Only count completed sessions
        }
      },
      {
        $group: {
          _id: "$counselorId",
          totalSessions: { $sum: 1 },
          lastSessionDate: { $max: "$start" }
        }
      },
      {
        $sort: { totalSessions: -1, lastSessionDate: -1 }
      },
      {
        $limit: 3
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "counselorInfo"
        }
      },
      {
        $unwind: "$counselorInfo"
      },
      {
        $project: {
          _id: 1,
          totalSessions: 1,
          name: {
            $ifNull: [
              "$counselorInfo.fullName",
              { $concat: ["$counselorInfo.firstName", " ", "$counselorInfo.lastName"] }
            ]
          },
          avatarUrl: "$counselorInfo.avatarUrl",
          email: "$counselorInfo.email"
        }
      }
    ]);

    // Add rank based on position
    const rankedCounselors = topCounselors.map((counselor, index) => {
      const rank = index === 0 ? "First" : index === 1 ? "Second" : "Third";
      return {
        ...counselor,
        rank,
        // Generate initials if no avatar URL
        initials: counselor.name
          ? counselor.name
              .split(' ')
              .map(word => word[0])
              .join('')
              .toUpperCase()
              .slice(0, 2)
          : 'CO'
      };
    });

    return res.json({
      success: true,
      data: {
        counselors: rankedCounselors,
        timestamp: new Date().toISOString(),
        totalCount: topCounselors.length
      }
    });

  } catch (error) {
    console.error("Error getting top counselors:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to fetch top counselors",
      details: process.env.NODE_ENV === "development" ? error.message : undefined
    });
  }
}


/**
 * Get recent session status (approved/rejected) for current user
 * Shows last 4 sessions with their status
 * For counselors: shows student info
 * For students: shows counselor info
 */
export async function getSessionStatus(req, res) {
  try {
    const userId = req.user._id;
    const role = req.user.role;
    const limit = parseInt(req.query.limit) || 4;

    // Determine filter based on role
    const baseFilter = role === "counselor"
      ? { counselorId: userId }
      : { studentId: userId };

    // Get recent bookings with status pending/confirmed/canceled
    const recentBookings = await Booking.find({
      ...baseFilter,
      status: { $in: ["pending", "confirmed", "canceled"] }
    })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate(
      role === "counselor" ? "studentId" : "counselorId",
      "firstName lastName fullName avatarUrl email"
    )
    .select("start end status createdAt updatedAt")
    .lean();

    // Format sessions for display
    const formattedSessions = recentBookings.map(booking => {
      const person = role === "counselor"
        ? booking.studentId
        : booking.counselorId;

      // Get initials for avatar
      const getInitials = (name) => {
        if (!name) return role === "counselor" ? 'ST' : 'CO';
        return name
          .split(' ')
          .map(word => word[0])
          .join('')
          .toUpperCase()
          .slice(0, 2);
      };

      // Determine status display
      let displayStatus = "Pending";
      let statusColor = "pending"; // for CSS classes
      
      if (booking.status === "confirmed") {
        displayStatus = "Approved";
        statusColor = "approved";
      } else if (booking.status === "canceled") {
        displayStatus = "Rejected";
        statusColor = "rejected";
      }

      // Format date and time
      const bookingDate = new Date(booking.createdAt);
      const formattedDate = bookingDate.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
      });

      return {
        id: booking._id,
        bookingId: `#${booking._id.toString().slice(-6).toUpperCase()}`,
        name: person?.fullName || 
              `${person?.firstName || ''} ${person?.lastName || ''}`.trim() ||
              (role === "counselor" ? "Student" : "Counselor"),
        status: displayStatus,
        statusCode: booking.status,
        statusColor: statusColor,
        avatar: getInitials(person?.fullName || person?.firstName),
        avatarUrl: person?.avatarUrl,
        email: person?.email,
        bookingDate: formattedDate,
        createdAt: booking.createdAt,
        updatedAt: booking.updatedAt,
        sessionDate: booking.start ? new Date(booking.start).toLocaleDateString("en-US") : null,
        sessionTime: booking.start ? new Date(booking.start).toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true
        }) : null
      };
    });

    // Get counts for each status
    const statusCounts = await Booking.aggregate([
      {
        $match: baseFilter
      },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 }
        }
      }
    ]);

    // Convert to object format
    const counts = {
      approved: 0,
      pending: 0,
      rejected: 0
    };

    statusCounts.forEach(item => {
      if (item._id === "confirmed") counts.approved = item.count;
      if (item._id === "pending") counts.pending = item.count;
      if (item._id === "canceled") counts.rejected = item.count;
    });

    return res.json({
      success: true,
      data: {
        sessions: formattedSessions,
        counts: counts,
        total: formattedSessions.length,
        limit: limit,
        userRole: role,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error("Error getting session status:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to fetch session status",
      details: process.env.NODE_ENV === "development" ? error.message : undefined
    });
  }
}

// for main dashboard pages for student and counselor
export async function getQuickStats(req, res) {
  try {
    const userId = req.user._id;
    const role = req.user.role;
    const now = new Date();

    // Determine base filter for appointments
    const appointmentBaseFilter = role === "counselor"
      ? { counselorId: userId }
      : { studentId: userId };

    /* 🔹 Fetch data in parallel */
    const [
      upcomingAppointments, 
      unreadMessagesCount
    ] = await Promise.all([
      // Get ALL upcoming appointments
      Booking.find({
        ...appointmentBaseFilter,
        status: "confirmed",
        start: { $gt: now }
      })
      .sort({ start: 1 })
      .populate(
        role === "counselor" ? "studentId" : "counselorId",
        "firstName lastName fullName avatarUrl"
      )
      .select("start end status")
      .lean(),

      // Get count of unread messages
      Message.countDocuments({
        receiverId: userId,
        read: false
      })
    ]);

    /* 🔹 Get next appointment (first one) */
    const nextAppointment = upcomingAppointments.length > 0 ? upcomingAppointments[0] : null;

    /* 🔹 Format next appointment if exists */
    let formattedNextAppointment = null;
    if (nextAppointment) {
      const startTime = new Date(nextAppointment.start);
      const person = role === "counselor"
        ? nextAppointment.studentId
        : nextAppointment.counselorId;

      formattedNextAppointment = {
        id: nextAppointment._id,
        startTime: nextAppointment.start,
        timeDisplay: startTime.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true
        }),
        dateDisplay: startTime.toLocaleDateString("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric"
        }),
        status: nextAppointment.status,
        isToday: startTime.toDateString() === now.toDateString(),
        
        person: {
          id: person?._id,
          name: person?.fullName || 
               `${person?.firstName || ""} ${person?.lastName || ""}`.trim(),
          avatar: person?.avatarUrl
        }
      };
    }

    /* 🔹 FINAL RESPONSE */
    return res.json({
      success: true,
      data: {
        nextAppointment: formattedNextAppointment,
        totalUpcoming: upcomingAppointments.length, // Total count
        unreadMessages: unreadMessagesCount,
        hasUnreadMessages: unreadMessagesCount > 0,
        hasUpcomingAppointment: upcomingAppointments.length > 0
      }
    });

  } catch (error) {
    console.error("Error getting quick stats:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to fetch statistics"
    });
  }
}