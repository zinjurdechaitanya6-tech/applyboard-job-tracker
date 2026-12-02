import { NotFoundException } from '@nestjs/common';
import { ApplicationStage } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ApplicationsService } from './applications.service';

describe('ApplicationsService contact association', () => {
  const mockPrisma = {
    company: { upsert: jest.fn() },
    contact: { findFirst: jest.fn() },
    application: { create: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
  };
  let service: ApplicationsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ApplicationsService(mockPrisma as unknown as PrismaService);
  });

  it('rejects linking a contact that does not belong to the owner', async () => {
    mockPrisma.company.upsert.mockResolvedValue({ id: 'comp-1', name: 'Linear' });
    mockPrisma.contact.findFirst.mockResolvedValue(null);

    await expect(
      service.create('user-1', {
        companyName: 'Linear',
        role: 'Engineer',
        contactId: 'foreign-contact-id',
      }),
    ).rejects.toThrow(NotFoundException);

    expect(mockPrisma.contact.findFirst).toHaveBeenCalledWith({
      where: { id: 'foreign-contact-id', userId: 'user-1' },
    });
    expect(mockPrisma.application.create).not.toHaveBeenCalled();
  });

  it('allows linking an owned contact and clearing contactId with null on update', async () => {
    mockPrisma.application.findFirst.mockResolvedValue({
      id: 'app-1',
      userId: 'user-1',
      companyId: 'comp-1',
      contactId: 'contact-1',
      role: 'Engineer',
      stage: ApplicationStage.APPLIED,
      statusNote: null,
      location: null,
      source: null,
      url: null,
      salaryNotes: null,
      jobDescription: null,
      extractedSkills: [],
      tags: [],
      appliedAt: null,
      respondedAt: null,
      followUpAt: null,
      stageUpdatedAt: new Date(),
    });
    mockPrisma.application.update.mockResolvedValue({ id: 'app-1', contactId: null });

    await service.update('user-1', 'app-1', { contactId: null });

    expect(mockPrisma.application.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'app-1' },
        data: expect.objectContaining({ contactId: null }),
      }),
    );
  });
});
