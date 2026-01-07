import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { requireRole } from "../../middleware/role.js";
import { validate } from "../../middleware/validate.js";
import { uploadSingle } from "../../middleware/upload.multer.js";
import {
  adminListBlogsSchema,
  createBlogSchema,
  updateBlogSchema,
  idParamSchema,
} from "../../validations/blogs.validation.js";
import {
  adminListBlogs,
  adminCreateBlog,
  adminUpdateBlog,
  adminDeleteBlog,
} from "../../controllers/blogs.controller.js";

const router = Router();

// GET /v1/admin/blogs
router.get(
  "/",
  requireAuth,
  requireRole("admin"),
  // validate(adminListBlogsSchema),
  adminListBlogs
);

// POST /v1/admin/blogs
router.post(
  "/",
  requireAuth,
  requireRole("admin"),
  uploadSingle,
  // validate(createBlogSchema),
  adminCreateBlog
);

// PATCH /v1/admin/blogs/:id
router.patch(
  "/:id",
  requireAuth,
  requireRole("admin"),
  uploadSingle,
  // validate(updateBlogSchema),
  adminUpdateBlog
);

// DELETE /v1/admin/blogs/:id
router.delete(
  "/:id",
  requireAuth,
  requireRole("admin"),
  // validate(idParamSchema),
  adminDeleteBlog
);

export default router;
