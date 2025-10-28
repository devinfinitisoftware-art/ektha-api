import { z } from "zod";

export const updatePersonalSchema = z.object({
  body: z.object({
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    phone: z.string().optional(),
    address: z
      .object({
        line1: z.string().optional(),
        line2: z.string().optional(),
        city: z.string().optional(),
        state: z.string().optional(),
        zip: z.string().optional(),
        country: z.string().optional(),
      })
      .optional(),
    backupEmail: z.string().email().optional(),
    twoFactorEnabled: z.boolean().optional(),
  }),
});

export const updateStudentAcademicSchema = z.object({
  body: z.object({
    academic: z
      .object({
        gradeLevel: z.string().optional(),
        gpa: z.coerce.number().min(0).max(5).optional(),
        apIbCourses: z.array(z.string()).optional(),
        satActScores: z.string().optional(),
      })
      .partial(),
  }),
});

export const updateStudentProfileSchema = z.object({
  body: z.object({
    personal: z
      .object({
        topColleges: z.array(z.string()).max(3).optional(),
        currentHighSchool: z.string().optional(),
        extracurriculars: z.array(z.string()).optional(),
        intendedMajor: z.string().optional(),
        academicInterests: z.array(z.string()).optional(),
      })
      .partial(),
    awards: z
      .array(
        z.object({
          title: z.string(),
          description: z.string().optional(),
          date: z.coerce.date().optional(),
        })
      )
      .optional(),
    volunteerWork: z
      .array(
        z.object({
          org: z.string().optional(),
          role: z.string().optional(),
          description: z.string().optional(),
          date: z.coerce.date().optional(),
        })
      )
      .optional(),
    clubsActivities: z
      .array(
        z.object({
          name: z.string().optional(),
          position: z.string().optional(),
          description: z.string().optional(),
          date: z.coerce.date().optional(),
        })
      )
      .optional(),
  }),
});

export const updatePaymentMethodSchema = z.object({
  body: z.object({
    provider: z.enum(["stripe", "paypal"]).default("stripe"),
    externalId: z.string().optional(),
    isDefault: z.boolean().optional(),
  }),
});

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(8),
    newPassword: z.string().min(8),
    confirmPassword: z.string().min(8),
  }),
});

export const updateCounselorSchema = z.object({
  body: z.object({
    bio: z.string().optional(),
    degree: z.string().optional(),
    subjects: z.array(z.string()).optional(),
    hourlyRate: z.coerce.number().positive().optional(),
    topPlacedColleges: z.array(z.string()).max(5).optional(),
    certificationsAwards: z.array(z.string()).optional(),
    specializedServices: z.array(z.string()).optional(),
  }),
});

export const adminListSchema = z.object({
  query: z.object({
    role: z.enum(["student", "counselor", "admin"]).optional(),
    q: z.string().optional(),
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    sort: z.string().optional(),
  }),
});
