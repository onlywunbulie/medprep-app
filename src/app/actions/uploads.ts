"use server";

import { z } from "zod";

import { parse, uuid } from "@/lib/limits";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { uploads } from "@/db/schema";
import { isStorageConfigured } from "@/lib/env";
import { deleteObject } from "@/lib/storage";
import { requireUser } from "@/lib/session";

/**
 * Deletes one of her uploads.
 *
 * The questions written from it go too, by cascade — they exist only because
 * this deck did, and leaving orphaned questions from a lecture she has deleted
 * would be a confusing kind of haunting. Her attempts on those questions go
 * with them, which is the honest consequence of removing the material.
 *
 * The archived original in object storage is removed as well where storage is
 * configured, so "delete" means deleted rather than hidden.
 */
export async function deleteUpload(input: { uploadId: string }) {
  const user = await requireUser();
  input = parse(z.object({ uploadId: uuid }), input);

  const [row] = await db
    .select({ storageKey: uploads.storageKey })
    .from(uploads)
    .where(and(eq(uploads.id, input.uploadId), eq(uploads.userId, user.id)))
    .limit(1);

  if (!row) return { ok: false as const, error: "Upload not found" };

  await db
    .delete(uploads)
    .where(and(eq(uploads.id, input.uploadId), eq(uploads.userId, user.id)));

  // After the row, not before: a failed object delete should not leave her
  // looking at an upload whose file is already gone.
  if (row.storageKey && isStorageConfigured()) {
    try {
      await deleteObject(row.storageKey);
    } catch (error) {
      console.error("[uploads] could not remove stored file", error);
    }
  }

  revalidatePath("/upload");
  return { ok: true as const };
}
