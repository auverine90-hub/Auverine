import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp, { type Metadata } from 'sharp';
import { getStorage as getAdminStorage } from 'firebase-admin/storage';
import type { App as FirebaseAdminApp } from 'firebase-admin/app';
import type { MediaFormat, MediaSettings, ProductImageAsset } from './types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
export const LOCAL_MEDIA_ROOT = path.resolve(ROOT_DIR, 'uploads', 'media');

const MAX_INPUT_PIXELS = 40_000_000; // Guard against decompression bombs
const MAX_SAFE_DIMENSION = 2800;

export interface VerifiedImageHeader {
  format: MediaFormat;
  mimeType: string;
  extension: 'jpg' | 'png' | 'webp';
}

export interface StoredMediaObject {
  assetId: string;
  storageProvider: 'firebase' | 'local';
  firebasePaths?: string[];
  localDir?: string;
  variants: {
    original: { filename: string; contentType: string; sizeBytes: number };
    listing: { filename: string; contentType: string; sizeBytes: number };
    detail: { filename: string; contentType: string; sizeBytes: number };
  };
  asset: ProductImageAsset;
}

/**
 * Inspect raw binary magic bytes — never trust client file extensions or MIME headers.
 */
export function verifyImageMagicBytes(buf: Buffer): VerifiedImageHeader | null {
  if (!buf || buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { format: 'jpeg', mimeType: 'image/jpeg', extension: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { format: 'png', mimeType: 'image/png', extension: 'png' };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { format: 'webp', mimeType: 'image/webp', extension: 'webp' };
  }

  return null;
}

export function isValidAssetId(raw: string): boolean {
  return /^img_[a-z0-9]{10,32}$/.test(raw);
}

export function resolveLocalMediaFile(assetId: string, filename: string): string | null {
  if (!isValidAssetId(assetId)) return null;
  if (!/^(original|listing|detail)\.(jpg|jpeg|png|webp)$/.test(filename)) return null;
  const resolved = path.resolve(LOCAL_MEDIA_ROOT, assetId, filename);
  if (!resolved.startsWith(LOCAL_MEDIA_ROOT + path.sep)) return null;
  return resolved;
}

function getFirebaseStorageBucketName(): string | null {
  if (process.env.FIREBASE_STORAGE_BUCKET?.trim()) {
    return process.env.FIREBASE_STORAGE_BUCKET.trim();
  }
  try {
    const configPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { storageBucket?: string };
    return raw.storageBucket?.trim() || null;
  } catch {
    return null;
  }
}

export function isFirebaseStorageReady(): boolean {
  const bucket = getFirebaseStorageBucketName();
  if (!bucket) return false;
  return Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim() ||
      process.env.FIREBASE_STORAGE_ENABLED === 'true'
  );
}

export function getMediaStorageInfo(): {
  activeProvider: 'firebase' | 'local';
  firebaseBucketConfigured: boolean;
  firebaseCredentialsConfigured: boolean;
  bucketName: string | null;
} {
  const bucketName = getFirebaseStorageBucketName();
  const firebaseCredentialsConfigured = isFirebaseStorageReady();
  return {
    activeProvider: firebaseCredentialsConfigured ? 'firebase' : 'local',
    firebaseBucketConfigured: Boolean(bucketName),
    firebaseCredentialsConfigured,
    bucketName,
  };
}

function ensureLocalDir(dirPath: string): void {
  if (!dirPath.startsWith(LOCAL_MEDIA_ROOT + path.sep) && dirPath !== LOCAL_MEDIA_ROOT) {
    throw new Error('Unsafe storage path rejected.');
  }
  fs.mkdirSync(dirPath, { recursive: true });
}

export async function processAndStoreImage(options: {
  buffer: Buffer;
  originalFilename: string;
  altText: string;
  colorName?: string;
  productHint?: string;
  uploadedBy: string;
  settings: MediaSettings;
  firebaseAdminApp: FirebaseAdminApp | null;
}): Promise<StoredMediaObject> {
  const { buffer, altText, colorName, uploadedBy, settings, firebaseAdminApp } = options;

  // 1. Validate binary signature (magic bytes)
  const header = verifyImageMagicBytes(buffer);
  if (!header) {
    throw new Error('Invalid image file. Only genuine JPG, JPEG, PNG, and WEBP images are accepted.');
  }
  if (!settings.allowedFormats.includes(header.format)) {
    throw new Error(
      `Format ${header.format.toUpperCase()} is currently disabled in Admin Media Settings. Allowed: ${settings.allowedFormats
        .map((f) => f.toUpperCase())
        .join(', ')}.`
    );
  }

  // 2. Decode & inspect metadata strictly with sharp (blocks corrupted/polyglot/bomb files)
  let metadata: Metadata;
  try {
    metadata = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch {
    throw new Error('File could not be decoded as a valid image.');
  }
  if (!metadata.width || !metadata.height || !metadata.format) {
    throw new Error('Image dimensions could not be verified.');
  }
  const decodedFormat = metadata.format === 'jpeg' ? 'jpeg' : metadata.format === 'png' ? 'png' : metadata.format === 'webp' ? 'webp' : null;
  if (!decodedFormat || decodedFormat !== header.format) {
    throw new Error('Image header does not match its internal format.');
  }

  const quality = Math.max(50, Math.min(98, Math.round(settings.compressionQuality || 84)));
  const listingWidth = Math.max(320, Math.min(1000, Math.round(settings.listingWidth || 640)));
  const detailWidth = Math.max(800, Math.min(2200, Math.round(settings.detailWidth || 1400)));

  // 3. Auto-rotate (fixes mobile camera EXIF orientation), strip EXIF/GPS metadata, generate 3 variants
  const basePipeline = sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();

  // Sanitized original (re-encoded to strip metadata & neutralize any embedded payloads)
  let originalBuf: Buffer;
  let originalExt: 'jpg' | 'png' | 'webp' = header.extension;
  let originalContentType = header.mimeType;

  const originalPipe = basePipeline.clone().resize({
    width: MAX_SAFE_DIMENSION,
    height: MAX_SAFE_DIMENSION,
    fit: 'inside',
    withoutEnlargement: true,
  });

  if (decodedFormat === 'png') {
    originalBuf = await originalPipe.png({ compressionLevel: 8, adaptiveFiltering: true }).toBuffer();
    originalExt = 'png';
    originalContentType = 'image/png';
  } else if (decodedFormat === 'webp') {
    originalBuf = await originalPipe.webp({ quality: Math.min(95, quality + 4), effort: 4 }).toBuffer();
    originalExt = 'webp';
    originalContentType = 'image/webp';
  } else {
    originalBuf = await originalPipe.jpeg({ quality: Math.min(95, quality + 6), mozjpeg: true }).toBuffer();
    originalExt = 'jpg';
    originalContentType = 'image/jpeg';
  }

  // Optimized listing card variant (WebP)
  const listingBuf = await basePipeline
    .clone()
    .resize({ width: listingWidth, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: Math.max(55, quality - 4), effort: 4 })
    .toBuffer();

  // Optimized product detail gallery variant (WebP)
  const detailBuf = await basePipeline
    .clone()
    .resize({ width: detailWidth, fit: 'inside', withoutEnlargement: true })
    .webp({ quality, effort: 4 })
    .toBuffer();

  const outMeta = await sharp(originalBuf).metadata();
  const width = outMeta.width || metadata.width;
  const height = outMeta.height || metadata.height;

  const assetId = `img_${Date.now().toString(36)}${crypto.randomBytes(5).toString('hex')}`;
  const origFile = `original.${originalExt}`;
  const listFile = 'listing.webp';
  const detailFile = 'detail.webp';

  const safeFolder = (options.productHint || 'catalog')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 32) || 'catalog';

  const uploadedAt = new Date().toISOString();

  // 4. Try Firebase Storage first if credentials & bucket are configured
  const bucketName = getFirebaseStorageBucketName();
  if (firebaseAdminApp && bucketName && isFirebaseStorageReady()) {
    try {
      const bucket = getAdminStorage(firebaseAdminApp).bucket(bucketName);
      const basePath = `products/${safeFolder}/${assetId}`;
      const origPath = `${basePath}/${origFile}`;
      const listPath = `${basePath}/${listFile}`;
      const detailPath = `${basePath}/${detailFile}`;

      const uploadOne = async (destPath: string, data: Buffer, contentType: string): Promise<string> => {
        const downloadToken = crypto.randomUUID();
        const file = bucket.file(destPath);
        await file.save(data, {
          contentType,
          resumable: false,
          metadata: {
            cacheControl: 'public, max-age=31536000, immutable',
            metadata: {
              firebaseStorageDownloadTokens: downloadToken,
              assetId,
              uploadedBy,
            },
          },
        });
        return `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(
          bucketName
        )}/o/${encodeURIComponent(destPath)}?alt=media&token=${downloadToken}`;
      };

      const [originalUrl, listingUrl, detailUrl] = await Promise.all([
        uploadOne(origPath, originalBuf, originalContentType),
        uploadOne(listPath, listingBuf, 'image/webp'),
        uploadOne(detailPath, detailBuf, 'image/webp'),
      ]);

      const asset: ProductImageAsset = {
        id: assetId,
        originalUrl,
        listingUrl,
        detailUrl,
        mimeType: originalContentType,
        format: decodedFormat,
        width,
        height,
        originalSizeBytes: originalBuf.length,
        listingSizeBytes: listingBuf.length,
        detailSizeBytes: detailBuf.length,
        altText: altText.trim().slice(0, 160),
        colorName: colorName?.trim().slice(0, 48) || undefined,
        storageProvider: 'firebase',
        uploadedBy,
        uploadedAt,
      };

      return {
        assetId,
        storageProvider: 'firebase',
        firebasePaths: [origPath, listPath, detailPath],
        variants: {
          original: { filename: origFile, contentType: originalContentType, sizeBytes: originalBuf.length },
          listing: { filename: listFile, contentType: 'image/webp', sizeBytes: listingBuf.length },
          detail: { filename: detailFile, contentType: 'image/webp', sizeBytes: detailBuf.length },
        },
        asset,
      };
    } catch (err) {
      console.error('Firebase Storage upload failed, falling back to local disk store:', err instanceof Error ? err.message : err);
    }
  }

  // 5. Local filesystem object store fallback (strictly outside product DB)
  const assetDir = path.resolve(LOCAL_MEDIA_ROOT, assetId);
  ensureLocalDir(assetDir);

  fs.writeFileSync(path.join(assetDir, origFile), originalBuf);
  fs.writeFileSync(path.join(assetDir, listFile), listingBuf);
  fs.writeFileSync(path.join(assetDir, detailFile), detailBuf);

  const asset: ProductImageAsset = {
    id: assetId,
    originalUrl: `/api/media/${assetId}/${origFile}`,
    listingUrl: `/api/media/${assetId}/${listFile}`,
    detailUrl: `/api/media/${assetId}/${detailFile}`,
    mimeType: originalContentType,
    format: decodedFormat,
    width,
    height,
    originalSizeBytes: originalBuf.length,
    listingSizeBytes: listingBuf.length,
    detailSizeBytes: detailBuf.length,
    altText: altText.trim().slice(0, 160),
    colorName: colorName?.trim().slice(0, 48) || undefined,
    storageProvider: 'local',
    uploadedBy,
    uploadedAt,
  };

  return {
    assetId,
    storageProvider: 'local',
    localDir: assetDir,
    variants: {
      original: { filename: origFile, contentType: originalContentType, sizeBytes: originalBuf.length },
      listing: { filename: listFile, contentType: 'image/webp', sizeBytes: listingBuf.length },
      detail: { filename: detailFile, contentType: 'image/webp', sizeBytes: detailBuf.length },
    },
    asset,
  };
}

export async function deleteStoredMediaObject(
  obj: StoredMediaObject,
  firebaseAdminApp: FirebaseAdminApp | null
): Promise<boolean> {
  let deleted = false;
  if (obj.storageProvider === 'firebase' && obj.firebasePaths && firebaseAdminApp) {
    const bucketName = getFirebaseStorageBucketName();
    if (bucketName) {
      const bucket = getAdminStorage(firebaseAdminApp).bucket(bucketName);
      await Promise.all(
        obj.firebasePaths.map((p) =>
          bucket
            .file(p)
            .delete({ ignoreNotFound: true })
            .catch(() => undefined)
        )
      );
      deleted = true;
    }
  }
  if (obj.localDir) {
    const resolved = path.resolve(obj.localDir);
    if (resolved.startsWith(LOCAL_MEDIA_ROOT + path.sep) && fs.existsSync(resolved)) {
      fs.rmSync(resolved, { recursive: true, force: true });
      deleted = true;
    }
  }
  return deleted;
}
