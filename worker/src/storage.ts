import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { config } from './config.js';

// ---------------------------------------------------------------------------
// S3-compatible client pointing at Cloudflare R2
// ---------------------------------------------------------------------------
const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${config.r2.accountId}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: config.r2.accessKeyId,
    secretAccessKey: config.r2.secretAccessKey,
  },
});

// ---------------------------------------------------------------------------
// Upload a local file to R2
// ---------------------------------------------------------------------------
export async function uploadFile(
  localPath: string,
  key: string,
  contentType: string,
  downloadFilename: string,
): Promise<void> {
  const fileStats = await stat(localPath);
  const body = createReadStream(localPath);

  await s3.send(
    new PutObjectCommand({
      Bucket: config.r2.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      ContentLength: fileStats.size,
      ContentDisposition: `attachment; filename="${encodeURIComponent(downloadFilename)}"`,
    }),
  );
}

// ---------------------------------------------------------------------------
// Generate a presigned GET URL (expires in ~20 min)
// ---------------------------------------------------------------------------
export async function getPresignedUrl(key: string): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: config.r2.bucket,
    Key: key,
  });

  return getSignedUrl(s3, command, {
    expiresIn: config.presignedUrlExpirySeconds,
  });
}

// ---------------------------------------------------------------------------
// Delete a file from R2
// ---------------------------------------------------------------------------
export async function deleteR2File(key: string): Promise<void> {
  await s3.send(
    new DeleteObjectCommand({
      Bucket: config.r2.bucket,
      Key: key,
    }),
  );
}
