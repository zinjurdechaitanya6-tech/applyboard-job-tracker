import { Injectable, NotFoundException } from '@nestjs/common';
import { ApplicationStage, Prisma } from '@prisma/client';
import { normalizeCompanyName } from '../common/utils/company-name';
import { PrismaService } from '../prisma/prisma.service';
import { CreateApplicationDto } from './dto/create-application.dto';
import { CreateNoteDto } from './dto/create-note.dto';
import { UpdateApplicationDto } from './dto/update-application.dto';
import { UpdateStageDto } from './dto/update-stage.dto';

const RESPONSE_STAGES: ApplicationStage[] = [
  ApplicationStage.OA,
  ApplicationStage.SCREEN,
  ApplicationStage.TECH,
  ApplicationStage.HM,
  ApplicationStage.OFFER,
  ApplicationStage.REJECT,
  ApplicationStage.ACCEPTED,
];

@Injectable()
export class ApplicationsService {
  constructor(private readonly prisma: PrismaService) {}

  async upsertCompany(userId: string, companyName: string) {
    const trimmed = companyName.trim();
    const normalized = normalizeCompanyName(trimmed) || trimmed.toLowerCase();
    return this.prisma.company.upsert({
      where: { userId_normalizedName: { userId, normalizedName: normalized } },
      update: { name: trimmed },
      create: { userId, name: trimmed, normalizedName: normalized },
    });
  }

  async findAll(userId: string, query?: { q?: string; stage?: ApplicationStage; tag?: string }) {
    const where: Prisma.ApplicationWhereInput = { userId };

    if (query?.stage) {
      where.stage = query.stage;
    }
    if (query?.tag) {
      where.tags = { has: query.tag };
    }
    if (query?.q?.trim()) {
      const q = query.q.trim();
      where.OR = [
        { role: { contains: q, mode: 'insensitive' } },
        { location: { contains: q, mode: 'insensitive' } },
        { company: { name: { contains: q, mode: 'insensitive' } } },
      ];
    }

    return this.prisma.application.findMany({
      where,
      include: {
        company: true,
        contact: true,
        _count: { select: { tasks: true, notes: true, documents: true } },
      },
      orderBy: [{ appliedAt: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async findOne(userId: string, id: string) {
    const app = await this.prisma.application.findFirst({
      where: { id, userId },
      include: {
        company: true,
        contact: true,
        tasks: { orderBy: [{ completed: 'asc' }, { dueAt: 'asc' }] },
        notes: { orderBy: { createdAt: 'desc' } },
        documents: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!app) {
      throw new NotFoundException('Application not found.');
    }
    return app;
  }

  async create(userId: string, dto: CreateApplicationDto) {
    const company = await this.upsertCompany(userId, dto.companyName);
    const stage = dto.stage ?? ApplicationStage.APPLIED;
    const appliedAt = dto.appliedAt
      ? new Date(dto.appliedAt)
      : stage !== ApplicationStage.SAVED
        ? new Date()
        : null;

    if (dto.contactId) {
      const contact = await this.prisma.contact.findFirst({
        where: { id: dto.contactId, userId },
      });
      if (!contact) throw new NotFoundException('Contact not found.');
    }

    return this.prisma.application.create({
      data: {
        userId,
        companyId: company.id,
        contactId: dto.contactId ?? null,
        role: dto.role.trim(),
        stage,
        statusNote: dto.statusNote?.trim() ?? null,
        location: dto.location?.trim() ?? null,
        source: dto.source?.trim() ?? null,
        url: dto.url ?? null,
        salaryNotes: dto.salaryNotes?.trim() ?? null,
        jobDescription: dto.jobDescription ?? null,
        extractedSkills: dto.extractedSkills ?? [],
        tags: dto.tags ?? [],
        appliedAt,
        followUpAt: dto.followUpAt ? new Date(dto.followUpAt) : null,
      },
      include: { company: true, contact: true },
    });
  }

  async update(userId: string, id: string, dto: UpdateApplicationDto) {
    const existing = await this.prisma.application.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Application not found.');

    let companyId = existing.companyId;
    if (dto.companyName?.trim()) {
      const company = await this.upsertCompany(userId, dto.companyName);
      companyId = company.id;
    }

    if (dto.contactId) {
      const contact = await this.prisma.contact.findFirst({
        where: { id: dto.contactId, userId },
      });
      if (!contact) throw new NotFoundException('Contact not found.');
    }

    const nextStage = dto.stage ?? existing.stage;
    const respondedAt =
      !existing.respondedAt && RESPONSE_STAGES.includes(nextStage)
        ? new Date()
        : existing.respondedAt;

    return this.prisma.application.update({
      where: { id },
      data: {
        companyId,
        contactId: dto.contactId !== undefined ? dto.contactId : existing.contactId,
        role: dto.role !== undefined ? dto.role.trim() : existing.role,
        stage: nextStage,
        statusNote: dto.statusNote !== undefined ? dto.statusNote : existing.statusNote,
        location: dto.location !== undefined ? dto.location : existing.location,
        source: dto.source !== undefined ? dto.source : existing.source,
        url: dto.url !== undefined ? dto.url : existing.url,
        salaryNotes: dto.salaryNotes !== undefined ? dto.salaryNotes : existing.salaryNotes,
        jobDescription:
          dto.jobDescription !== undefined ? dto.jobDescription : existing.jobDescription,
        extractedSkills:
          dto.extractedSkills !== undefined ? dto.extractedSkills : existing.extractedSkills,
        tags: dto.tags !== undefined ? dto.tags : existing.tags,
        appliedAt: dto.appliedAt !== undefined ? new Date(dto.appliedAt) : existing.appliedAt,
        followUpAt:
          dto.followUpAt !== undefined
            ? dto.followUpAt
              ? new Date(dto.followUpAt)
              : null
            : existing.followUpAt,
        respondedAt,
        stageUpdatedAt: nextStage !== existing.stage ? new Date() : existing.stageUpdatedAt,
      },
      include: { company: true, contact: true },
    });
  }

  async updateStage(userId: string, id: string, dto: UpdateStageDto) {
    const existing = await this.prisma.application.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Application not found.');

    const respondedAt =
      !existing.respondedAt && RESPONSE_STAGES.includes(dto.stage)
        ? new Date()
        : existing.respondedAt;

    return this.prisma.application.update({
      where: { id },
      data: {
        stage: dto.stage,
        statusNote: dto.statusNote !== undefined ? dto.statusNote.trim() : existing.statusNote,
        respondedAt,
        stageUpdatedAt: new Date(),
      },
      include: { company: true, contact: true },
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.application.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Application not found.');
    await this.prisma.application.delete({ where: { id } });
    return { deleted: true, id };
  }

  async addNote(userId: string, applicationId: string, dto: CreateNoteDto) {
    const app = await this.prisma.application.findFirst({
      where: { id: applicationId, userId },
    });
    if (!app) throw new NotFoundException('Application not found.');

    return this.prisma.note.create({
      data: {
        userId,
        applicationId,
        content: dto.content.trim(),
      },
    });
  }

  async removeNote(userId: string, applicationId: string, noteId: string) {
    const note = await this.prisma.note.findFirst({
      where: { id: noteId, applicationId, userId },
    });
    if (!note) throw new NotFoundException('Note not found.');
    await this.prisma.note.delete({ where: { id: noteId } });
    return { deleted: true, id: noteId };
  }
}
