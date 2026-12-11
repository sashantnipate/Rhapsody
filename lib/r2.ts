import "server-only"

import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3"

let client: S3Client | undefined

export function getR2Client(): S3Client {
  if (client) return client

  const accountId = process.env.R2_ACCOUNT_ID
  const accessKeyId = process.env.R2_ACCESS_KEY_ID
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Configure R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY."
    )
  }

  client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  })
  return client
}

// Call only after verifying that the current user can access this object.
export async function getR2Object(key: string, abortSignal?: AbortSignal) {
  const bucket = process.env.R2_BUCKET_NAME
  if (!bucket) throw new Error("Configure R2_BUCKET_NAME.")

  return getR2Client().send(
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { abortSignal }
  )
}
