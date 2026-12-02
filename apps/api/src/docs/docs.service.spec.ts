import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DocumentKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DocsService } from './docs.service';
import { StorageProvider } from './storage.interface';

describe('DocsService DocumentKind handling', () => {
  const mockPrisma = {
    application: { findFirst: jest.fn() },
    document: { create: jest.fn() },
  };
  const mockStorage: StorageProvider = {
    providerName: 'local',
    save: jest.fn().mockResolvedValue({ provider: 'local', key: 'user-1/file.pdf' }),
    read: jest.fn(),
    delete: jest.fn(),
  };
  let service: DocsService;

  const sampleFile = {
    originalname: 'cover-letter.pdf',
    mimetype: 'application/pdf',
    size: 1024,
    buffer: Buffer.from('%PDF-1.4\n1 0 obj\n'),
  } as Express.Multer.File;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new DocsService(mockPrisma as unknown as PrismaService, mockStorage);
  });

  it('persists the selected DocumentKind (e.g. COVER_LETTER)', async () => {
    mockPrisma.application.findFirst.mockResolvedValue({ id: 'app-1', userId: 'user-1' });
    mockPrisma.document.create.mockResolvedValue({
      id: 'doc-1',
      kind: DocumentKind.COVER_LETTER,
    });

    await service.upload('user-1', sampleFile, {
      applicationId: 'app-1',
      kind: DocumentKind.COVER_LETTER,
    });

    expect(mockPrisma.document.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-1',
        applicationId: 'app-1',
        kind: DocumentKind.COVER_LETTER,
      }),
    });
  });

  it('rejects an invalid DocumentKind with BadRequestException', async () => {
    await expect(
      service.upload('user-1', sampleFile, {
        kind: 'INVALID_KIND' as DocumentKind,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects uploading to an application not owned by the user', async () => {
    mockPrisma.application.findFirst.mockResolvedValue(null);

    await expect(
      service.upload('user-1', sampleFile, {
        applicationId: 'other-app',
        kind: DocumentKind.PORTFOLIO,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('rejects a spoofed PDF whose contents do not start with %PDF-', async () => {
    const spoofed = {
      originalname: 'malware.pdf',
      mimetype: 'application/pdf',
      size: 64,
      buffer: Buffer.from('MZ\x90\x00not-a-pdf'),
    } as Express.Multer.File;

    await expect(
      service.upload('user-1', spoofed, { kind: DocumentKind.RESUME }),
    ).rejects.toThrow(BadRequestException);
  });
});
