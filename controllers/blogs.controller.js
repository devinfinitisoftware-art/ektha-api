import * as BlogService from "../services/blogs.service.js";

// Public list
export async function listPublicBlogs(req, res) {
  const out = await BlogService.listPublic(req.query);
  res.json(out);
}

// Public detail
export async function getPublicBlog(req, res) {
  const out = await BlogService.getPublic(req.params.slugOrId);
  res.json(out);
}

// Admin: list
export async function adminListBlogs(req, res) {
  const out = await BlogService.listAdmin(req.query);
  res.json(out);
}

// Admin: create
export async function adminCreateBlog(req, res) {
  const out = await BlogService.createBlog({
    authorId: req.user._id,
    payload: req.body,
    heroImageFile: req.file,
  });
  res.status(201).json(out);
}

// Admin: update
export async function adminUpdateBlog(req, res) {
  const out = await BlogService.updateBlog(req.params.id, req.body, {
    heroImageFile: req.file,
    userId: req.user?._id,
  });
  res.json(out);
}

// Admin: delete
export async function adminDeleteBlog(req, res) {
  const out = await BlogService.deleteBlog(req.params.id);
  res.json(out);
}
