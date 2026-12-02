import { Injectable, NotFoundException } from '@nestjs/common';
import { normalizeCompanyName } from '../common/utils/company-name';
import { PrismaService } from '../prisma/prisma.service';
import { CreateContactDto, UpdateContactDto } from './dto/contact.dto';

@Injectable()
export class ContactsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(userId: string) {
    return this.prisma.contact.findMany({
      where: { userId },
      include: { company: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(userId: string, dto: CreateContactDto) {
    let companyId: string | null = null;
    if (dto.companyName?.trim()) {
      const name = dto.companyName.trim();
      const normalized = normalizeCompanyName(name) || name.toLowerCase();
      const company = await this.prisma.company.upsert({
        where: { userId_normalizedName: { userId, normalizedName: normalized } },
        update: { name },
        create: { userId, name, normalizedName: normalized },
      });
      companyId = company.id;
    }

    return this.prisma.contact.create({
      data: {
        userId,
        companyId,
        name: dto.name.trim(),
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        roleTitle: dto.roleTitle ?? null,
        linkedinUrl: dto.linkedinUrl ?? null,
        notes: dto.notes ?? null,
      },
      include: { company: true },
    });
  }

  async update(userId: string, id: string, dto: UpdateContactDto) {
    const existing = await this.prisma.contact.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Contact not found.');

    let companyId = existing.companyId;
    if (dto.companyName !== undefined) {
      if (dto.companyName.trim()) {
        const name = dto.companyName.trim();
        const normalized = normalizeCompanyName(name) || name.toLowerCase();
        const company = await this.prisma.company.upsert({
          where: { userId_normalizedName: { userId, normalizedName: normalized } },
          update: { name },
          create: { userId, name, normalizedName: normalized },
        });
        companyId = company.id;
      } else {
        companyId = null;
      }
    }

    return this.prisma.contact.update({
      where: { id },
      data: {
        companyId,
        name: dto.name !== undefined ? dto.name.trim() : existing.name,
        email: dto.email !== undefined ? dto.email || null : existing.email,
        phone: dto.phone !== undefined ? dto.phone || null : existing.phone,
        roleTitle: dto.roleTitle !== undefined ? dto.roleTitle || null : existing.roleTitle,
        linkedinUrl:
          dto.linkedinUrl !== undefined ? dto.linkedinUrl || null : existing.linkedinUrl,
        notes: dto.notes !== undefined ? dto.notes || null : existing.notes,
      },
      include: { company: true },
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.contact.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Contact not found.');
    await this.prisma.contact.delete({ where: { id } });
    return { deleted: true, id };
  }
}
