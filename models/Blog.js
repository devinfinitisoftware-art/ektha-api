import mongoose from "mongoose";
const { Schema } = mongoose;

const BlogSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },

    excerpt: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    content: {
      type: String,
      required: true,
    },

    readMinutes: {
      type: Number,
      min: 1,
      max: 60,
      default: 5,
    },

    category: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },

    tags: {
      type: [String],
      default: [],
      index: true,
    },

    heroImageUrl: {
      type: String,
      default: null,
    },
    heroImageKey: {
      type: String,
      default: null,
    },
    heroImageAlt: {
      type: String,
      default: null,
    },

    status: {
      type: String,
      enum: ["draft", "published"],
      default: "draft",
      index: true,
    },

    publishedAt: {
      type: Date,
      index: true,
    },

    authorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },

    seoTitle: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    seoDescription: {
      type: String,
      trim: true,
      maxlength: 300,
    },
  },
  { timestamps: true, versionKey: false }
);

BlogSchema.index({ slug: 1 }, { unique: true });
BlogSchema.index({ status: 1, publishedAt: -1 });
BlogSchema.index({ category: 1, status: 1, publishedAt: -1 });
BlogSchema.index({ tags: 1, status: 1, publishedAt: -1 });

BlogSchema.index({ title: "text", content: "text", tags: "text" });

export const Blog = mongoose.model("Blog", BlogSchema);
