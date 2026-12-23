/**
 * Vercel refuses request bodies over 4.5 MB before they reach the app, so the
 * limit sits below that. Keep `bodySizeLimit` in next.config.js above it.
 */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export function humanSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function tooLargeMessage(bytes: number): string {
  return `That file is ${humanSize(bytes)}. The limit is ${humanSize(MAX_UPLOAD_BYTES)}.`;
}
