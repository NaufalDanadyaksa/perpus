import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer, { type Options } from 'multer';
import { resolveAvatarUploadDir, resolveUploadDir } from '../app.js';
import { AppError } from '../lib/app-error.js';
import { env } from './env.js';

const ALLOWED_IMAGE_TYPES: Readonly<Record<string, readonly string[]>> = {
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.png': ['image/png'],
  '.webp': ['image/webp'],
};

const fileFilter: Options['fileFilter'] = (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedMimes = ALLOWED_IMAGE_TYPES[ext];
  if (!allowedMimes || !allowedMimes.includes(file.mimetype)) {
    cb(new AppError('INVALID_FILE_TYPE', 'Format gambar harus JPG, PNG, atau WebP'));
    return;
  }
  cb(null, true);
};

function createImageUpload(resolveDestination: () => string): multer.Multer {
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      const dir = resolveDestination();
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  });

  return multer({
    storage,
    fileFilter,
    limits: {
      fileSize: env.UPLOAD_MAX_BYTES,
      files: 1,
      fields: 5,
    },
  });
}

export const coverUpload = createImageUpload(resolveUploadDir);
export const avatarUpload = createImageUpload(resolveAvatarUploadDir);
