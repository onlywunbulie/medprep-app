import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { storageEnv } from "@/lib/env";

/**
 * Cloudflare R2, accessed over the S3 API.
 *
 * The bucket is private. Nothing is ever served from a public R2 URL —
 * uploads belong to one student and diagrams carry licence obligations, so
 * every read goes through a short-lived presigned URL issued by a route that
 * has already checked ownership.
 */

const globalForR2 = globalThis as unknown as { r2?: S3Client };

function createClient() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } =
    storageEnv();

  return new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
    // Give up on a stalled connection rather than hang the request.
    requestHandler: { connectionTimeout: 5_000, requestTimeout: 60_000 },
  });
}

export function r2(): S3Client {
  if (!globalForR2.r2) globalForR2.r2 = createClient();
  return globalForR2.r2;
}

function bucket() {
  return storageEnv().R2_BUCKET;
}

export async function putObject(
  key: string,
  body: Buffer | Uint8Array | string,
  contentType: string,
) {
  await r2().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );
  return key;
}

export async function getObjectBytes(key: string): Promise<Buffer> {
  const result = await r2().send(
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
  );
  const bytes = await result.Body?.transformToByteArray();
  if (!bytes) throw new Error(`R2 object has no body: ${key}`);
  return Buffer.from(bytes);
}

export async function deleteObject(key: string) {
  await r2().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

/**
 * Short-lived read URL. Kept deliberately brief — long enough to load an
 * image on a slow connection, short enough that a leaked link is worthless.
 */
export async function presignedReadUrl(key: string, expiresInSeconds = 900) {
  return getSignedUrl(
    r2(),
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
    { expiresIn: expiresInSeconds },
  );
}

/** Presigned PUT so large decks upload straight to R2, not through Vercel. */
export async function presignedUploadUrl(
  key: string,
  contentType: string,
  expiresInSeconds = 900,
) {
  return getSignedUrl(
    r2(),
    new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType }),
    { expiresIn: expiresInSeconds },
  );
}

/** Object key layouts, kept in one place so prefixes stay predictable. */
export const storageKeys = {
  /** Named by the server, never by the uploaded file's own name. */
  upload: (userId: string, uploadId: string, extension: string) =>
    `uploads/${userId}/${uploadId}/original.${extension.replace(/[^a-z0-9]/g, "")}`,
  uploadPage: (userId: string, uploadId: string, page: number) =>
    `uploads/${userId}/${uploadId}/pages/${String(page).padStart(4, "0")}.png`,
  diagram: (diagramId: string, ext: string) => `diagrams/${diagramId}.${ext}`,
  vivaAudio: (userId: string, sessionId: string, turn: number) =>
    `viva/${userId}/${sessionId}/${String(turn).padStart(3, "0")}.webm`,
};
