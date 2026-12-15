import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveUploadDir } from '../app.js';

const COVER_URL_PREFIX = '/uploads/covers/';

function isInsideDirectory(targetPath: string, baseDir: string): boolean {
  const normalizedBase = path.resolve(baseDir);
  const normalizedTarget = path.resolve(targetPath);
  const prefix = normalizedBase.endsWith(path.sep)
    ? normalizedBase
    : `${normalizedBase}${path.sep}`;
  return normalizedTarget.startsWith(prefix);
}

async function unlinkIfExists(absolutePath: string): Promise<void> {
  try {
    await fs.unlink(absolutePath);
  } catch (err) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: unknown }).code === 'ENOENT'
    ) {
      return;
    }
    throw err;
  }
}

export async function deleteUploadedFile(filePath: string | null | undefined): Promise<void> {
  if (!filePath) {
    return;
  }
  const uploadDir = resolveUploadDir();
  const resolved = path.resolve(filePath);
  if (!isInsideDirectory(resolved, uploadDir)) {
    return;
  }
  await unlinkIfExists(resolved);
}

export async function deleteCoverFile(coverUrl: string | null | undefined): Promise<void> {
  if (!coverUrl || !coverUrl.startsWith(COVER_URL_PREFIX)) {
    return;
  }
  const relativeName = coverUrl.slice(COVER_URL_PREFIX.length);
  if (!relativeName || relativeName.includes('/') || relativeName.includes('\\')) {
    return;
  }
  const uploadDir = resolveUploadDir();
  const resolved = path.resolve(uploadDir, relativeName);
  if (!isInsideDirectory(resolved, uploadDir)) {
    return;
  }
  await unlinkIfExists(resolved);
}
