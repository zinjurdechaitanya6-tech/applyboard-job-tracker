import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DocumentKind } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import * as path from 'node:path';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_PROVIDER, StorageProvider } from './storage.interface';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
]);

const MAX_UPLOAD_SIZE_BYTES = Number(
  process.env.MAX_UPLOAD_SIZE_BYTES || 5 * 1024 * 1024,
);

function matchesFileSignature(mimeType: string, buffer: Buffer): boolean {
  if (!buffer || buffer.length === 0) return false;
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (
    mimeType ===
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04
    );
  }
  if (mimeType === 'application/msword') {
    const ole2 = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
    return buffer.length >= 8 && ole2.every((b, i) => buffer[i] === b);
  }
  if (mimeType === 'text/plain' || mimeType === 'text/markdown') {
    return !buffer.includes(0x00);
  }
  return false;
}

@Injectable()
export class DocsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  findAll(userId: string, applicationId?: string) {
    return this.prisma.document.findMany({
      where: { userId, ...(applicationId ? { applicationId } : {}) },
      orderBy: { createdAt: 'desc' },
    });
  }

  async upload(
    userId: string,
    file: Express.Multer.File | undefined,
    options: { applicationId?: string; kind?: DocumentKind },
  ) {
    if (!file) {
      throw new BadRequestException('A file is required.');
    }
    if (file.size <= 0 || file.size > MAX_UPLOAD_SIZE_BYTES) {
      throw new BadRequestException('File size is empty or exceeds the allowed limit.');
    }
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(
        'Unsupported file type. Allowed: PDF, DOC, DOCX, TXT, MD.',
      );
    }
    if (!matchesFileSignature(file.mimetype, file.buffer)) {
      throw new BadRequestException(
        'File contents do not match the declared file type.',
      );
    }
    const kind = options.kind ?? DocumentKind.RESUME;
    if (!Object.values(DocumentKind).includes(kind)) {
      throw new BadRequestException('Invalid document kind.');
    }
    if (options.applicationId) {
      const app = await this.prisma.application.findFirst({
        where: { id: options.applicationId, userId },
      });
      if (!app) throw new NotFoundException('Application not found.');
    }

    const safeName = path.basename(file.originalname).replace(/[^\w.\- ()]/g, '_');
    const ext = path.extname(safeName).toLowerCase() || '.bin';
    const key = `${userId}/${randomUUID()}${ext}`;
    const stored = await this.storage.save(file.buffer, key);

    return this.prisma.document.create({
      data: {
        userId,
        applicationId: options.applicationId ?? null,
        kind,
        originalName: safeName,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        storageProvider: stored.provider,
        storageKey: stored.key,
      },
    });
  }

  async download(userId: string, id: string) {
    const doc = await this.prisma.document.findFirst({ where: { id, userId } });
    if (!doc) throw new NotFoundException('Document not found.');
    const buffer = await this.storage.read(doc.storageKey);
    return { doc, buffer };
  }

  async remove(userId: string, id: string) {
    const doc = await this.prisma.document.findFirst({ where: { id, userId } });
    if (!doc) throw new NotFoundException('Document not found.');
    await this.storage.delete(doc.storageKey);
    await this.prisma.document.delete({ where: { id } });
    return { deleted: true, id };
  }
}
