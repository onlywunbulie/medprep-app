import { relations } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { topics } from "./curriculum";

/**
 * Course material the student uploads herself (lecture slides, her own past
 * papers). Everything here is scoped to `userId` and is never served to
 * another account — see the ownership guard in `src/lib/uploads/access.ts`.
 */

export const uploadStatus = pgEnum("upload_status", [
  "pending",
  "rendering",
  "extracting",
  "ready",
  "failed",
]);

export const uploadKind = pgEnum("upload_kind", [
  "pdf",
  "pptx",
  "docx",
  "image",
]);

export const uploads = pgTable(
  "uploads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    kind: uploadKind("kind").notNull(),
    /** Object key in the R2 bucket. Never a public URL. */
    storageKey: text("storage_key").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    pageCount: integer("page_count"),
    status: uploadStatus("status").default("pending").notNull(),
    /** Populated when status is `failed`, so the UI can say what went wrong. */
    error: text("error"),
    /** Curriculum topic this deck was matched to, once extraction has run. */
    /**
     * The revision summary written from the deck, kept so she can reread it
     * without re-uploading — a lecture is worth going back to, and re-reading
     * should not cost another model call.
     */
    summary: text("summary"),
    matchedTopicId: text("matched_topic_id").references(() => topics.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    processedAt: timestamp("processed_at"),
  },
  (t) => [
    index("uploads_user_idx").on(t.userId),
    index("uploads_status_idx").on(t.status),
  ],
);

export const uploadPages = pgTable(
  "upload_pages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    uploadId: uuid("upload_id")
      .notNull()
      .references(() => uploads.id, { onDelete: "cascade" }),
    pageNumber: integer("page_number").notNull(),
    /** R2 key of the page rendered to PNG for Claude's vision input. */
    imageKey: text("image_key").notNull(),
    /** Text Claude read off the page; also used for cheap keyword search. */
    extractedText: text("extracted_text"),
    /** Curriculum concepts Claude identified on this page. */
    concepts: jsonb("concepts").$type<string[]>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("upload_pages_upload_idx").on(t.uploadId)],
);

export const uploadsRelations = relations(uploads, ({ one, many }) => ({
  owner: one(user, { fields: [uploads.userId], references: [user.id] }),
  matchedTopic: one(topics, {
    fields: [uploads.matchedTopicId],
    references: [topics.id],
  }),
  pages: many(uploadPages),
}));

export const uploadPagesRelations = relations(uploadPages, ({ one }) => ({
  upload: one(uploads, {
    fields: [uploadPages.uploadId],
    references: [uploads.id],
  }),
}));
