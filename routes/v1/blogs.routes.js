import { Router } from "express";
import { validate } from "../../middleware/validate.js";
import {
  listPublicBlogsSchema,
  getBlogSchema,
} from "../../validations/blogs.validation.js";
import {
  listPublicBlogs,
  getPublicBlog,
} from "../../controllers/blogs.controller.js";

const router = Router();

/**
 * PUBLIC
 * GET /api/v1/blogs
 * Query: page, limit, category, tag, q, sort
 * Returns list for the blog cards grid.
 */
router.get("/", validate(listPublicBlogsSchema), listPublicBlogs);

/**
 * PUBLIC
 * GET /api/v1/blogs/:slugOrId
 * Returns a single blog detail page.
 */
router.get("/:slugOrId", validate(getBlogSchema), getPublicBlog);

export default router;
