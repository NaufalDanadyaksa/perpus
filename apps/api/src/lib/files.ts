import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveAvatarUploadDir, resolveUploadDir } from '../app.js';

const COVER_URL_PREFIX = '/uploads/covers/';
const AVATAR_URL_PREFIX = '/uploads/avatars/';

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

async function deletePublicAsset(
  assetUrl: string | null | undefined,
  urlPrefix: string,
  baseDir: string,
): Promise<void> {
  if (!assetUrl || !assetUrl.startsWith(urlPrefix)) {
    return;
  }
  const relativeName = assetUrl.slice(urlPrefix.length);
  if (!relativeName || relativeName.includes('/') || relativeName.includes('\\')) {
    return;
  }
  const resolved = path.resolve(baseDir, relativeName);
  if (!isInsideDirectory(resolved, baseDir)) {
    return;
  }
  await unlinkIfExists(resolved);
}

export async function deleteUploadedFile(filePath: string | null | undefined): Promise<void> {
  if (!filePath) {
    return;
  }
  const resolved = path.resolve(filePath);
  const allowedDirs = [resolveUploadDir(), resolveAvatarUploadDir()];
  if (!allowedDirs.some((dir) => isInsideDirectory(resolved, dir))) {
    return;
  }
  await unlinkIfExists(resolved);
}

export async function deleteCoverFile(coverUrl: string | null | undefined): Promise<void> {
  await deletePublicAsset(coverUrl, COVER_URL_PREFIX, resolveUploadDir());
}

export async function deleteAvatarFile(avatarUrl: string | null | undefined): Promise<void> {
  await deletePublicAsset(avatarUrl, AVATAR_URL_PREFIX, resolveAvatarUploadDir());
}
