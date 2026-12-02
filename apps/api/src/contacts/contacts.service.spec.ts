import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ContactsService } from './contacts.service';

describe('ContactsService owner scoping', () => {
  const mockPrisma = {
    company: { upsert: jest.fn() },
    contact: {
      findFirst: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };
  let service: ContactsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ContactsService(mockPrisma as unknown as PrismaService);
  });

  it('rejects updating a contact not owned by the user', async () => {
    mockPrisma.contact.findFirst.mockResolvedValue(null);

    await expect(
      service.update('user-1', 'foreign-contact', { name: 'Hacked' }),
    ).rejects.toThrow(NotFoundException);

    expect(mockPrisma.contact.findFirst).toHaveBeenCalledWith({
      where: { id: 'foreign-contact', userId: 'user-1' },
    });
    expect(mockPrisma.contact.update).not.toHaveBeenCalled();
  });

  it('rejects deleting a contact not owned by the user', async () => {
    mockPrisma.contact.findFirst.mockResolvedValue(null);

    await expect(
      service.remove('user-1', 'foreign-contact'),
    ).rejects.toThrow(NotFoundException);

    expect(mockPrisma.contact.findFirst).toHaveBeenCalledWith({
      where: { id: 'foreign-contact', userId: 'user-1' },
    });
    expect(mockPrisma.contact.delete).not.toHaveBeenCalled();
  });
});
