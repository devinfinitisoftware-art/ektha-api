import { User } from '../models/User.js';
;
import { Booking } from '../models/Booking.js';

/**
 * @route   GET /api/activity/recent-students
 * @desc    Get recent students activity (latest registrations or bookings)
 * @access  Private (Admin only)
 */
export const getRecentStudentsActivity = async (req, res) => {
  try {
    // Option 1: Get recent student registrations (last 10)
    const recentStudents = await User.find(
      { role: 'student' },
      { 
        _id: 1, 
        firstName: 1, 
        lastName: 1, 
        email: 1,
        createdAt: 1,
        avatarUrl: 1
      }
    )
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();

    // Format the data for frontend
    const activities = recentStudents.map((student, index) => {
      // Generate initials for avatar
      const initials = `${student.firstName?.[0] || ''}${student.lastName?.[0] || ''}`.toUpperCase() || 'U';
      
      // Format relative time
      const timeAgo = formatTimeAgo(student.createdAt);
      
      // Generate a user ID (you can customize this)
    //   const userId = `#ST${String(student._id).slice(-6).toUpperCase()}`;

      return {
        id: student._id,
        student: student.firstName && student.lastName 
          ? `${student.firstName} ${student.lastName}`
          : student.email.split('@')[0],
        date: timeAgo,
        avatar: initials,
        studentId: student._id,
        email: student.email,
        avatarUrl: student.avatarUrl
      };
    });

    res.status(200).json({
      success: true,
      data: activities
    });
  } catch (error) {
    console.error('Error fetching recent students activity:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch recent students activity',
      error: error.message
    });
  }
};

/**
 * @route   GET /api/activity/recent-bookings
 * @desc    Get recent bookings activity (alternative endpoint)
 * @access  Private (Admin only)
 */
export const getRecentBookingsActivity = async (req, res) => {
  try {
    const recentBookings = await Booking.find()
      .populate('studentId', 'firstName lastName email avatarUrl')
      .populate('counselorId', 'firstName lastName')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    const activities = recentBookings.map((booking) => {
      const student = booking.studentId;
      const initials = `${student.firstName?.[0] || ''}${student.lastName?.[0] || ''}`.toUpperCase() || 'U';
      
      const timeAgo = formatTimeAgo(booking.createdAt);
      const bookingId = `#BK${String(booking._id).slice(-6).toUpperCase()}`;
      
      return {
        id: bookingId,
        student: student.firstName && student.lastName 
          ? `${student.firstName} ${student.lastName}`
          : student.email.split('@')[0],
        date: timeAgo,
        avatar: initials,
        bookingId: booking._id,
        status: booking.status,
        startTime: booking.start,
        counselor: booking.counselorId ? 
          `${booking.counselorId.firstName} ${booking.counselorId.lastName}` : 'N/A'
      };
    });

    res.status(200).json({
      success: true,
      data: activities
    });
  } catch (error) {
    console.error('Error fetching recent bookings activity:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch recent bookings activity',
      error: error.message
    });
  }
};

// Helper function to format relative time
function formatTimeAgo(date) {
  const now = new Date();
  const past = new Date(date);
  const diffInSeconds = Math.floor((now - past) / 1000);

  if (diffInSeconds < 60) {
    return 'Just now';
  } else if (diffInSeconds < 3600) {
    const minutes = Math.floor(diffInSeconds / 60);
    return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
  } else if (diffInSeconds < 86400) {
    const hours = Math.floor(diffInSeconds / 3600);
    return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  } else if (diffInSeconds < 604800) {
    const days = Math.floor(diffInSeconds / 86400);
    return `${days} day${days > 1 ? 's' : ''} ago`;
  } else {
    return past.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric' 
    });
  }
}