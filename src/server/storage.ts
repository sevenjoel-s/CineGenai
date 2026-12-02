import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type StorageFolder = 'images' | 'videos' | 'audio' | 'uploads' | 'renders' | 'tmp';

const ALLOWED_FOLDERS = new Set<StorageFolder>([
  'images',
  'videos',
  'audio',
  'uploads',
  'renders',
  'tmp',
]);

export const STORAGE_ROOT = path.resolve(process.env.STORAGE_DIR || path.join(process.cwd(), 'storage'));

export function ensureStorageDirs(): void {
  if (!fs.existsSync(STORAGE_ROOT)) {
    fs.mkdirSync(STORAGE_ROOT, { recursive: true });
  }
  for (const folder of ALLOWED_FOLDERS) {
    const dir = path.join(STORAGE_ROOT, folder);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

export function isValidStorageFolder(folder: string): folder is StorageFolder {
  return ALLOWED_FOLDERS.has(folder as StorageFolder);
}

export function resolveSafeStoragePath(folder: StorageFolder, filename: string): string {
  const sanitized = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!sanitized || sanitized !== filename) {
    throw new Error('Invalid storage filename');
  }
  const baseDir = path.resolve(STORAGE_ROOT, folder);
  const resolved = path.resolve(baseDir, sanitized);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Path traversal blocked');
  }
  return resolved;
}

export function resolveUrlToLocalPath(mediaUrl: string): string | null {
  // Expected format: /api/media/file/<folder>/<filename>
  const match = mediaUrl.match(/^\/api\/media\/file\/([a-z]+)\/([a-zA-Z0-9._-]+)(?:\?.*)?$/);
  if (!match) return null;
  const [, folder, filename] = match;
  if (!isValidStorageFolder(folder)) return null;
  try {
    const fullPath = resolveSafeStoragePath(folder, filename);
    return fs.existsSync(fullPath) ? fullPath : null;
  } catch {
    return null;
  }
}

export function saveBufferToStorage(
  folder: StorageFolder,
  extension: string,
  buffer: Buffer
): { filename: string; fullPath: string; url: string; sizeBytes: number } {
  ensureStorageDirs();
  const safeExt = extension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'bin';
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${safeExt}`;
  const fullPath = resolveSafeStoragePath(folder, filename);
  fs.writeFileSync(fullPath, buffer);
  return {
    filename,
    fullPath,
    url: `/api/media/file/${folder}/${filename}`,
    sizeBytes: buffer.byteLength,
  };
}

export function getMimeFromFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  switch (ext) {
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.mp4':
      return 'video/mp4';
    case '.webm':
      return 'video/webm';
    case '.wav':
      return 'audio/wav';
    case '.mp3':
      return 'audio/mpeg';
    case '.srt':
      return 'text/plain; charset=utf-8';
    case '.vtt':
      return 'text/vtt; charset=utf-8';
    default:
      return 'application/octet-stream';
  }
}

export function cleanupOldTmpFiles(maxAgeMs = 1000 * 60 * 60 * 6): void {
  ensureStorageDirs();
  const tmpDir = path.join(STORAGE_ROOT, 'tmp');
  try {
    const entries = fs.readdirSync(tmpDir);
    const now = Date.now();
    for (const entry of entries) {
      const p = path.join(tmpDir, entry);
      const stat = fs.statSync(p);
      if (now - stat.mtimeMs > maxAgeMs) {
        fs.rmSync(p, { recursive: true, force: true });
      }
    }
  } catch {
    // ignore cleanup failures
  }
}
