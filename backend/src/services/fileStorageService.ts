import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';

export type UploadDriver = 'local' | 'database';

export function getUploadDriver(): UploadDriver {
  const runtimeOverride = process.env.UPLOAD_DRIVER;
  if (runtimeOverride === 'database' || runtimeOverride === 'local') {
    return runtimeOverride;
  }
  return env.UPLOAD_DRIVER;
}

export function getUploadsRoot(): string {
  const root = path.resolve(process.cwd(), env.UPLOAD_DIR);
  if (getUploadDriver() === 'local') {
    fs.mkdirSync(path.join(root, 'resumes'), { recursive: true });
    fs.mkdirSync(path.join(root, 'photos'), { recursive: true });
    fs.mkdirSync(path.join(root, 'onboarding'), { recursive: true });
    fs.mkdirSync(path.join(root, 'offers'), { recursive: true });
  }
  return root;
}

function resolveSafeLocalPath(storageKey: string): string | null {
  const root = path.resolve(process.cwd(), env.UPLOAD_DIR);
  const resolved = path.resolve(root, storageKey);
  if (!resolved.startsWith(root + path.sep)) {
    return null;
  }
  return resolved;
}

export async function saveStoredFile(
  storageKey: string,
  buffer: Buffer,
  mimeType: string,
): Promise<void> {
  if (getUploadDriver() === 'database') {
    await prisma.storedFile.upsert({
      where: { storageKey },
      update: {
        mimeType,
        sizeBytes: buffer.length,
        data: buffer,
      },
      create: {
        storageKey,
        mimeType,
        sizeBytes: buffer.length,
        data: buffer,
      },
    });
    return;
  }

  const fullPath = resolveSafeLocalPath(storageKey);
  if (!fullPath) {
    throw new Error('Invalid local storage key path');
  }
  await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.promises.writeFile(fullPath, buffer);
}

export async function readStoredFileBuffer(storageKey: string): Promise<Buffer | null> {
  if (getUploadDriver() === 'database') {
    const row = await prisma.storedFile.findUnique({
      where: { storageKey },
      select: { data: true },
    });
    return row ? Buffer.from(row.data) : null;
  }

  const fullPath = resolveSafeLocalPath(storageKey);
  if (!fullPath || !fs.existsSync(fullPath)) {
    return null;
  }
  return fs.promises.readFile(fullPath);
}

export async function storedFileExists(storageKey: string): Promise<boolean> {
  if (getUploadDriver() === 'database') {
    const row = await prisma.storedFile.findUnique({
      where: { storageKey },
      select: { storageKey: true },
    });
    return Boolean(row);
  }

  const fullPath = resolveSafeLocalPath(storageKey);
  return Boolean(fullPath && fs.existsSync(fullPath));
}

export async function deleteStoredFile(storageKey: string): Promise<void> {
  if (getUploadDriver() === 'database') {
    await prisma.storedFile.deleteMany({ where: { storageKey } });
    return;
  }

  const fullPath = resolveSafeLocalPath(storageKey);
  if (fullPath && fs.existsSync(fullPath)) {
    await fs.promises.unlink(fullPath);
  }
}

export async function deleteStoredFiles(storageKeys: string[]): Promise<void> {
  const uniqueKeys = Array.from(new Set(storageKeys.filter(Boolean)));
  if (uniqueKeys.length === 0) return;

  if (getUploadDriver() === 'database') {
    await prisma.storedFile.deleteMany({ where: { storageKey: { in: uniqueKeys } } });
    return;
  }

  for (const key of uniqueKeys) {
    const fullPath = resolveSafeLocalPath(key);
    if (fullPath && fs.existsSync(fullPath)) {
      await fs.promises.unlink(fullPath);
    }
  }
}
