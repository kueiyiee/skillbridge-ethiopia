/** Production uploads are allowed only when the operator confirms the configured
 * local directory is backed by persistent storage or durable object storage. */
export function isDurableUploadStorageConfigured(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.UPLOAD_STORAGE_DURABLE === 'true';
}
