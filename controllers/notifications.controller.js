/* eslint-disable no-unused-vars */
/* eslint-disable no-undef */
import {
  listUserNotificationsForUser,
  markNotificationRead,
  markAllNotificationsRead,
} from "../services/userNotifications.service.js";
import { UserNotification} from "../models/Notification.js";
import nodemailer from 'nodemailer';
import { sendMail } from "../integrations/email/transporter.js";

/**
 * GET /api/v1/notifications
 * Query:
 *  - limit (optional, default 20)
 *  - before (optional, for cursor pagination)
 *  - read (optional: "true" | "false")
 */
export async function getMyNotifications(req, res) {
  const userId = req.user._id;
  const { limit, before, read } = req.query;

  const readFilter =
    typeof read === "string"
      ? read.toLowerCase() === "true"
        ? true
        : read.toLowerCase() === "false"
          ? false
          : undefined
      : undefined;

  const { items, nextCursor } = await listUserNotificationsForUser(userId, {
    limit: limit ? Number(limit) : 20,
    before,
    read: readFilter,
  });

  res.json({
    items,
    nextCursor,
  });
}

/**
 * PATCH /api/v1/notifications/:id/read
 * Marks a single notification as read (only if it belongs to the current user)
 */
export async function markMyNotificationRead(req, res) {
  const userId = req.user._id;
  const { id } = req.params;

  const notif = await markNotificationRead({ notificationId: id, userId });

  if (!notif) {
    return res.status(404).json({ error: "NOT_FOUND" });
  }

  res.json({ item: notif });
}

/**
 * PATCH /api/v1/notifications/read-all
 * Marks all notifications for the current user as read
 */
export async function markAllMyNotificationsRead(req, res) {
  const userId = req.user._id;

  await markAllNotificationsRead(userId);

  res.json({ ok: true });
}


/**
 * GET /api/v1/notifications/unread-count
 * Returns count of unread notifications for current user
 */
export async function getUnreadNotificationCount(req, res) {
  try {
    const userId = req.user._id;

    const unreadCount = await UserNotification.countDocuments({
      userId,
      read: false,
    });

    res.json({ unreadCount });
  } catch (error) {
    res.status(500).json({ error: "SERVER_ERROR" });
  }
}




export const sendContactEmail = async (req, res) => {
    try {
        const { firstName, lastName, email, message } = req.body;

        // Validate required fields
        if (!firstName || !lastName || !email || !message) {
            return res.status(400).json({
                success: false,
                message: 'All fields are required'
            });
        }

        // Email regex validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid email address'
            });
        }

        // Send email to admin
        await sendMail({
            to: 'admin@advicekrew.com',
            subject: `New Contact Form Submission: ${firstName} ${lastName}`,
            html: `
                <!DOCTYPE html>
                <html>
                <head>
                    <style>
                        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background-color: #5B7C99; color: white; padding: 20px; border-radius: 5px 5px 0 0; }
                        .content { background-color: #f9f9f9; padding: 20px; border: 1px solid #ddd; border-top: none; border-radius: 0 0 5px 5px; }
                        .field { margin-bottom: 15px; }
                        .field-label { font-weight: bold; color: #555; }
                        .message-box { background-color: white; padding: 15px; border-radius: 5px; border: 1px solid #eee; margin-top: 10px; }
                        .footer { margin-top: 20px; padding-top: 20px; border-top: 1px solid #ddd; color: #666; font-size: 12px; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h2>New Contact Form Submission</h2>
                        </div>
                        <div class="content">
                            <div class="field">
                                <span class="field-label">Name:</span> ${firstName} ${lastName}
                            </div>
                            <div class="field">
                                <span class="field-label">Email:</span> ${email}
                            </div>
                            <div class="field">
                                <span class="field-label">Date:</span> ${new Date().toLocaleString()}
                            </div>
                            <div class="field">
                                <span class="field-label">Message:</span>
                                <div class="message-box">${message.replace(/\n/g, '<br>')}</div>
                            </div>
                        </div>
                        <div class="footer">
                            This email was sent from your website contact form.
                        </div>
                    </div>
                </body>
                </html>
            `
        });

        // Send auto-reply to user
        await sendMail({
            to: email,
            subject: 'Thank you for contacting AdviceKrew',
            html: `
                <!DOCTYPE html>
                <html>
                <head>
                    <style>
                        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background-color: #5B7C99; color: white; padding: 20px; border-radius: 5px 5px 0 0; text-align: center; }
                        .content { background-color: #f9f9f9; padding: 30px; border: 1px solid #ddd; border-top: none; border-radius: 0 0 5px 5px; }
                        .thank-you { font-size: 18px; color: #5B7C99; margin-bottom: 20px; }
                        .summary { background-color: white; padding: 20px; border-radius: 5px; margin: 20px 0; }
                        .summary-item { margin-bottom: 10px; }
                        .response-time { background-color: #e8f4fd; padding: 15px; border-radius: 5px; margin: 20px 0; border-left: 4px solid #5B7C99; }
                        .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; color: #666; text-align: center; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h2>AdviceKrew</h2>
                        </div>
                        <div class="content">
                            <div class="thank-you">
                                <strong>Thank you, ${firstName}!</strong>
                            </div>
                            <p>We have received your message and appreciate you reaching out to us.</p>
                            
                            <div class="summary">
                                <h3>Your Message Summary:</h3>
                                <div class="summary-item"><strong>Name:</strong> ${firstName} ${lastName}</div>
                                <div class="summary-item"><strong>Email:</strong> ${email}</div>
                                <div class="summary-item"><strong>Submitted:</strong> ${new Date().toLocaleString()}</div>
                            </div>
                            
                            <div class="response-time">
                                <h4>What happens next?</h4>
                                <p>Our team will review your message and get back to you within <strong>24-48 hours</strong> during business days.</p>
                                <p>If you have urgent inquiries, please feel free to contact us again.</p>
                            </div>
                            
                            <p>In the meantime, you can explore our website for more information about our services.</p>
                        </div>
                        <div class="footer">
                            <p>Best regards,<br>
                            <strong>The AdviceKrew Team</strong></p>
                            <p style="font-size: 12px; margin-top: 10px;">
                                This is an automated response. Please do not reply to this email.
                            </p>
                        </div>
                    </div>
                </body>
                </html>
            `
        });

        res.status(200).json({
            success: true,
            message: 'Message sent successfully! We have sent a confirmation to your email.'
        });

    } catch (error) {
        console.error('Email error:', error);
        
        // Provide more specific error messages
        let errorMessage = 'Failed to send message. Please try again later.';
        
        if (error.code === 'EAUTH' || error.code === 'EENVELOPE') {
            errorMessage = 'Email configuration error. Please contact support.';
        } else if (error.code === 'ECONNECTION') {
            errorMessage = 'Cannot connect to email server. Please try again.';
        }

        res.status(500).json({
            success: false,
            message: errorMessage
        });
    }
};

