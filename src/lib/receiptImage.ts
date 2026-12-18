export type ReceiptMimeType = 'image/webp' | 'image/jpeg';

export interface CompressedReceiptResult {
  blob: Blob;
  mime: ReceiptMimeType;
  ext: 'webp' | 'jpg';
  bytes: number;
  width: number;
  height: number;
}

export interface ReceiptEncodeAttempt {
  width: number;
  height: number;
  mime: ReceiptMimeType;
  quality: number;
}

export interface ReceiptEncodedBlob {
  blob: Blob;
  type: string;
  size: number;
}

export type ReceiptCanvasEncoder = (
  attempt: ReceiptEncodeAttempt
) => Promise<ReceiptEncodedBlob | null>;

export const RECEIPT_MAX_EDGE_PRIMARY = 1280;
export const RECEIPT_MAX_EDGE_FALLBACK = 1080;
export const RECEIPT_QUALITY_PRIMARY = 0.72;
export const RECEIPT_QUALITY_FALLBACK = 0.55;
export const RECEIPT_SOFT_TARGET_BYTES = 250 * 1024; // 250 KB
export const RECEIPT_HARD_LIMIT_BYTES = 500 * 1024; // 500 KB

export class ReceiptCompressionError extends Error {
  readonly code: 'INVALID_IMAGE' | 'TOO_LARGE' | 'ENCODE_FAILED';

  constructor(code: 'INVALID_IMAGE' | 'TOO_LARGE' | 'ENCODE_FAILED', message: string) {
    super(message);
    this.name = 'ReceiptCompressionError';
    this.code = code;
  }
}

/**
 * Resize keeping original aspect ratio, capped at `maxEdge` on the longest side.
 * Never upscales images that already fit within `maxEdge`.
 */
export function computeScaledDimensions(
  width: number,
  height: number,
  maxEdge: number
): {width: number; height: number} {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new ReceiptCompressionError('INVALID_IMAGE', 'Could not read image dimensions.');
  }
  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return {width: Math.round(width), height: Math.round(height)};
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Pure compression strategy (testable in Node without DOM Canvas):
 * 1) Resize to <=1280px, attempt WebP @ 0.72.
 * 2) Explicitly check `encoded.type === 'image/webp'` to guard against iOS Safari's
 *    silent fallback to uncompressed PNG. If not WebP, re-encode as JPEG @ 0.72.
 * 3) If output > 250 KB, run one second pass at <=1080px and quality 0.55 using the
 *    winning format (WebP or JPEG).
 * 4) Reject cleanly if final output still exceeds 500 KB.
 */
export async function compressReceiptWithEncoder(
  sourceWidth: number,
  sourceHeight: number,
  encoder: ReceiptCanvasEncoder
): Promise<CompressedReceiptResult> {
  const pass1Dims = computeScaledDimensions(sourceWidth, sourceHeight, RECEIPT_MAX_EDGE_PRIMARY);

  let chosenMime: ReceiptMimeType = 'image/webp';
  let result = await encoder({
    width: pass1Dims.width,
    height: pass1Dims.height,
    mime: 'image/webp',
    quality: RECEIPT_QUALITY_PRIMARY,
  });

  // Safari silently returns 'image/png' when asked for 'image/webp' on canvas.toBlob.
  // Never store raw PNG: fall back cleanly to JPEG at quality 0.72.
  if (!result || result.type !== 'image/webp') {
    chosenMime = 'image/jpeg';
    result = await encoder({
      width: pass1Dims.width,
      height: pass1Dims.height,
      mime: 'image/jpeg',
      quality: RECEIPT_QUALITY_PRIMARY,
    });
  }

  if (!result || (result.type !== 'image/webp' && result.type !== 'image/jpeg')) {
    throw new ReceiptCompressionError(
      'ENCODE_FAILED',
      'Could not compress this photo. Try a different image.'
    );
  }

  let finalDims = pass1Dims;

  // Automatic second pass if still > 250 KB
  if (result.size > RECEIPT_SOFT_TARGET_BYTES) {
    const pass2Dims = computeScaledDimensions(sourceWidth, sourceHeight, RECEIPT_MAX_EDGE_FALLBACK);
    const pass2 = await encoder({
      width: pass2Dims.width,
      height: pass2Dims.height,
      mime: chosenMime,
      quality: RECEIPT_QUALITY_FALLBACK,
    });
    if (
      pass2 &&
      (pass2.type === 'image/webp' || pass2.type === 'image/jpeg') &&
      pass2.size <= result.size
    ) {
      result = pass2;
      finalDims = pass2Dims;
    }
  }

  if (result.size > RECEIPT_HARD_LIMIT_BYTES) {
    throw new ReceiptCompressionError(
      'TOO_LARGE',
      'This photo is still over 500 KB after compression. Try cropping or taking a simpler photo.'
    );
  }

  const finalMime: ReceiptMimeType = result.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
  return {
    blob: result.blob,
    mime: finalMime,
    ext: finalMime === 'image/webp' ? 'webp' : 'jpg',
    bytes: result.size,
    width: finalDims.width,
    height: finalDims.height,
  };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: ReceiptMimeType,
  quality: number
): Promise<ReceiptEncodedBlob | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        resolve({
          blob,
          type: blob.type || '',
          size: blob.size,
        });
      },
      mime,
      quality
    );
  });
}

async function decodeImageSource(
  file: Blob
): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  cleanup: () => void;
}> {
  // Prefer createImageBitmap (honors EXIF orientation in modern browsers)
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch {
    URL.revokeObjectURL(objectUrl);
    throw new ReceiptCompressionError(
      'INVALID_IMAGE',
      'That file could not be read as an image. Please pick a photo.'
    );
  }
}

/**
 * Browser-native client-side receipt image compressor.
 * Re-encoding onto an offscreen canvas automatically strips EXIF/GPS metadata.
 */
export async function compressReceiptImage(file: Blob): Promise<CompressedReceiptResult> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new ReceiptCompressionError('INVALID_IMAGE', 'Please choose an image file (JPG, PNG, WebP, or HEIC).');
  }

  const decoded = await decodeImageSource(file);
  try {
    const canvas = document.createElement('canvas');
    let lastWidth = 0;
    let lastHeight = 0;

    return await compressReceiptWithEncoder(decoded.width, decoded.height, async (attempt) => {
      if (canvas.width !== attempt.width || canvas.height !== attempt.height || lastWidth !== attempt.width || lastHeight !== attempt.height) {
        canvas.width = attempt.width;
        canvas.height = attempt.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        // Paint white backdrop so transparent PNGs convert cleanly to JPEG if needed
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, attempt.width, attempt.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        decoded.draw(ctx, attempt.width, attempt.height);
        lastWidth = attempt.width;
        lastHeight = attempt.height;
      }
      return canvasToBlob(canvas, attempt.mime, attempt.quality);
    });
  } finally {
    decoded.cleanup();
  }
}

export function buildReceiptStoragePath(params: {
  scope: 'mine' | 'together';
  userId: string;
  spaceId?: string;
  txId: string;
  ext: 'webp' | 'jpg';
}): string {
  const safeTxId = params.txId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (params.scope === 'together' && params.spaceId) {
    const safeSpaceId = params.spaceId.replace(/[^a-zA-Z0-9_-]/g, '');
    return `shared/${safeSpaceId}/${safeTxId}.${params.ext}`;
  }
  const safeUserId = params.userId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `personal/${safeUserId}/${safeTxId}.${params.ext}`;
}

export const WALLET_QR_MAX_EDGE = 1024;
export const WALLET_QR_QUALITY = 0.85;
export const WALLET_QR_FALLBACK_EDGE = 900;
export const WALLET_QR_FALLBACK_QUALITY = 0.72;

export function buildWalletQrStoragePath(params: {
  scope: 'mine' | 'together';
  userId: string;
  spaceId?: string;
  accountId: string;
  ext: 'webp' | 'jpg';
}): string {
  const safeAccountId = params.accountId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (params.scope === 'together' && params.spaceId) {
    const safeSpaceId = params.spaceId.replace(/[^a-zA-Z0-9_-]/g, '');
    return `shared/${safeSpaceId}/wallet-qr-${safeAccountId}.${params.ext}`;
  }
  const safeUserId = params.userId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `personal/${safeUserId}/wallet-qr-${safeAccountId}.${params.ext}`;
}

/**
 * Pure QR image compression strategy preserving razor-sharp QR contrast:
 * 1) Cap longest edge at 1024px, encode WebP @ 0.85 (Safari PNG-fallback -> JPEG @ 0.85).
 * 2) If output > 500 KB, retry once at 900px / 0.72.
 * 3) Reject cleanly if still > 500 KB.
 */
export async function compressWalletQrWithEncoder(
  sourceWidth: number,
  sourceHeight: number,
  encoder: ReceiptCanvasEncoder
): Promise<CompressedReceiptResult> {
  const pass1Dims = computeScaledDimensions(sourceWidth, sourceHeight, WALLET_QR_MAX_EDGE);
  let chosenMime: ReceiptMimeType = 'image/webp';
  let result = await encoder({
    width: pass1Dims.width,
    height: pass1Dims.height,
    mime: 'image/webp',
    quality: WALLET_QR_QUALITY,
  });

  if (!result || result.type !== 'image/webp') {
    chosenMime = 'image/jpeg';
    result = await encoder({
      width: pass1Dims.width,
      height: pass1Dims.height,
      mime: 'image/jpeg',
      quality: WALLET_QR_QUALITY,
    });
  }

  if (!result || (result.type !== 'image/webp' && result.type !== 'image/jpeg')) {
    throw new ReceiptCompressionError(
      'ENCODE_FAILED',
      'Could not process this QR image. Try a screenshot or PNG/JPG file.'
    );
  }

  let finalDims = pass1Dims;
  if (result.size > RECEIPT_HARD_LIMIT_BYTES) {
    const pass2Dims = computeScaledDimensions(sourceWidth, sourceHeight, WALLET_QR_FALLBACK_EDGE);
    const pass2 = await encoder({
      width: pass2Dims.width,
      height: pass2Dims.height,
      mime: chosenMime,
      quality: WALLET_QR_FALLBACK_QUALITY,
    });
    if (
      pass2 &&
      (pass2.type === 'image/webp' || pass2.type === 'image/jpeg') &&
      pass2.size <= result.size
    ) {
      result = pass2;
      finalDims = pass2Dims;
    }
  }

  if (result.size > RECEIPT_HARD_LIMIT_BYTES) {
    throw new ReceiptCompressionError(
      'TOO_LARGE',
      'This QR image is still over 500 KB after compression. Try cropping closer to the QR code.'
    );
  }

  const finalMime: ReceiptMimeType = result.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
  return {
    blob: result.blob,
    mime: finalMime,
    ext: finalMime === 'image/webp' ? 'webp' : 'jpg',
    bytes: result.size,
    width: finalDims.width,
    height: finalDims.height,
  };
}

export async function compressWalletQrImage(file: Blob): Promise<CompressedReceiptResult> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new ReceiptCompressionError('INVALID_IMAGE', 'Please choose an image file for your QR code.');
  }
  const decoded = await decodeImageSource(file);
  try {
    const canvas = document.createElement('canvas');
    let lastWidth = 0;
    let lastHeight = 0;
    return await compressWalletQrWithEncoder(decoded.width, decoded.height, async (attempt) => {
      if (
        canvas.width !== attempt.width ||
        canvas.height !== attempt.height ||
        lastWidth !== attempt.width ||
        lastHeight !== attempt.height
      ) {
        canvas.width = attempt.width;
        canvas.height = attempt.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, attempt.width, attempt.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        decoded.draw(ctx, attempt.width, attempt.height);
        lastWidth = attempt.width;
        lastHeight = attempt.height;
      }
      return canvasToBlob(canvas, attempt.mime, attempt.quality);
    });
  } finally {
    decoded.cleanup();
  }
}

export function formatReceiptBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
}

export interface ReceiptAttachableRecord {
  id: string;
  date: string;
  receiptPath?: string;
  receiptBytes?: number;
  receiptMime?: string;
}

export interface ReceiptStorageSummary {
  count: number;
  totalBytes: number;
  olderThanOneYearCount: number;
  olderThanOneYearBytes: number;
}

const ONE_YEAR_MS = 365 * 86_400_000;

export function isRecordOlderThanDays(
  isoDate: string | undefined,
  days: number = 365,
  nowMs: number = Date.now()
): boolean {
  if (!isoDate) return false;
  const parsedMs = Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(parsedMs)) return false;
  return nowMs - parsedMs >= days * 86_400_000;
}

export function computeReceiptStorageSummary(
  activeTransactions: ReceiptAttachableRecord[],
  deletedTransactions: ReceiptAttachableRecord[] = [],
  nowMs: number = Date.now()
): ReceiptStorageSummary {
  const seenPaths = new Set<string>();
  let count = 0;
  let totalBytes = 0;
  let olderThanOneYearCount = 0;
  let olderThanOneYearBytes = 0;

  for (const tx of [...activeTransactions, ...deletedTransactions]) {
    const path = tx.receiptPath?.trim();
    if (!path || seenPaths.has(path)) continue;
    seenPaths.add(path);
    const bytes = typeof tx.receiptBytes === 'number' && tx.receiptBytes > 0 ? tx.receiptBytes : 0;
    count += 1;
    totalBytes += bytes;
    if (isRecordOlderThanDays(tx.date, 365, nowMs)) {
      olderThanOneYearCount += 1;
      olderThanOneYearBytes += bytes;
    }
  }

  return {
    count,
    totalBytes,
    olderThanOneYearCount,
    olderThanOneYearBytes,
  };
}

export function findReceiptsOlderThanOneYear<T extends ReceiptAttachableRecord>(
  transactions: T[],
  nowMs: number = Date.now()
): {
  affectedIds: string[];
  pathsToDelete: string[];
  freedBytes: number;
} {
  const affectedIds: string[] = [];
  const pathsToDelete: string[] = [];
  let freedBytes = 0;

  for (const tx of transactions) {
    const path = tx.receiptPath?.trim();
    if (!path) continue;
    const parsedMs = Date.parse(`${tx.date.slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(parsedMs)) continue;
    if (nowMs - parsedMs >= ONE_YEAR_MS) {
      affectedIds.push(tx.id);
      pathsToDelete.push(path);
      freedBytes += typeof tx.receiptBytes === 'number' && tx.receiptBytes > 0 ? tx.receiptBytes : 0;
    }
  }

  return {affectedIds, pathsToDelete, freedBytes};
}

export function stripReceiptMetadata<T extends ReceiptAttachableRecord>(tx: T): T {
  const {receiptPath: _p, receiptBytes: _b, receiptMime: _m, ...rest} = tx;
  void _p;
  void _b;
  void _m;
  return rest as T;
}
