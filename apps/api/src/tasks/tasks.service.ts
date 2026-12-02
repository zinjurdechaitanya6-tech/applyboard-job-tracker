import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTaskDto, UpdateTaskDto } from './dto/task.dto';
import { REMINDERS_QUEUE, ReminderJobData } from './reminders.processor';

const THIRTY_MINUTES_MS = 30 * 60 * 1000;

@Injectable()
export class TasksService {
  private readonly logger = new Logger(TasksService.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(REMINDERS_QUEUE) private readonly remindersQueue: Queue<ReminderJobData>,
  ) {}

  findAll(userId: string) {
    return this.prisma.task.findMany({
      where: { userId },
      include: {
        application: { include: { company: true } },
      },
      orderBy: [{ completed: 'asc' }, { dueAt: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async create(userId: string, dto: CreateTaskDto) {
    if (dto.applicationId) {
      const app = await this.prisma.application.findFirst({
        where: { id: dto.applicationId, userId },
      });
      if (!app) throw new NotFoundException('Application not found.');
    }

    const task = await this.prisma.task.create({
      data: {
        userId,
        applicationId: dto.applicationId ?? null,
        title: dto.title.trim(),
        description: dto.description?.trim() ?? null,
        kind: dto.kind?.trim() || 'Follow-up',
        dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
      },
      include: { application: { include: { company: true } } },
    });

    await this.syncReminderJob(task.id, userId, task.dueAt, task.completed, task.reminderJobId);
    return this.prisma.task.findUnique({
      where: { id: task.id },
      include: { application: { include: { company: true } } },
    });
  }

  async update(userId: string, id: string, dto: UpdateTaskDto) {
    const existing = await this.prisma.task.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Task not found.');

    if (dto.applicationId) {
      const app = await this.prisma.application.findFirst({
        where: { id: dto.applicationId, userId },
      });
      if (!app) throw new NotFoundException('Application not found.');
    }

    const nextCompleted = dto.completed ?? existing.completed;
    const nextDueAt =
      dto.dueAt !== undefined ? (dto.dueAt ? new Date(dto.dueAt) : null) : existing.dueAt;
    const dueChanged =
      (nextDueAt?.getTime() ?? null) !== (existing.dueAt?.getTime() ?? null);

    const updated = await this.prisma.task.update({
      where: { id },
      data: {
        title: dto.title !== undefined ? dto.title.trim() : existing.title,
        description: dto.description !== undefined ? dto.description : existing.description,
        kind: dto.kind !== undefined ? dto.kind : existing.kind,
        applicationId:
          dto.applicationId !== undefined ? dto.applicationId : existing.applicationId,
        dueAt: nextDueAt,
        completed: nextCompleted,
        completedAt:
          nextCompleted && !existing.completed
            ? new Date()
            : !nextCompleted
              ? null
              : existing.completedAt,
        reminderSentAt: dueChanged ? null : existing.reminderSentAt,
      },
    });

    await this.syncReminderJob(
      updated.id,
      userId,
      updated.dueAt,
      updated.completed,
      updated.reminderJobId,
    );

    return this.prisma.task.findUnique({
      where: { id: updated.id },
      include: { application: { include: { company: true } } },
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.task.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Task not found.');

    await this.removeExistingJob(existing.reminderJobId);
    await this.prisma.task.delete({ where: { id } });
    return { deleted: true, id };
  }

  async generateIcs(userId: string): Promise<string> {
    const tasks = await this.prisma.task.findMany({
      where: { userId, completed: false, dueAt: { not: null } },
      include: { application: { include: { company: true } } },
      orderBy: { dueAt: 'asc' },
    });

    const esc = (s: string) =>
      s
        .replace(/\\/g, '\\\\')
        .replace(/\n/g, '\\n')
        .replace(/,/g, '\\,')
        .replace(/;/g, '\\;');
    const formatUtc = (d: Date) =>
      d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

    const nowStamp = formatUtc(new Date());
    const events = tasks.map((t) => {
      const start = t.dueAt!;
      const end = new Date(start.getTime() + THIRTY_MINUTES_MS);
      const company = t.application?.company?.name;
      const summary = company ? `${t.title} (${company})` : t.title;
      const description = t.description || t.kind || 'Applyboard task reminder';

      return [
        'BEGIN:VEVENT',
        `UID:${t.id}@applyboard`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART:${formatUtc(start)}`,
        `DTEND:${formatUtc(end)}`,
        `SUMMARY:${esc(summary)}`,
        `DESCRIPTION:${esc(description)}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'TRIGGER:-PT30M',
        `DESCRIPTION:${esc(summary)}`,
        'END:VALARM',
        'END:VEVENT',
      ].join('\r\n');
    });

    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Applyboard//Job Tracker//EN',
      'CALSCALE:GREGORIAN',
      ...events,
      'END:VCALENDAR',
    ].join('\r\n');
  }

  private async removeExistingJob(jobId: string | null) {
    if (!jobId) return;
    try {
      const job = await this.remindersQueue.getJob(jobId);
      if (job) {
        await job.remove();
      }
    } catch (err) {
      this.logger.warn(`Failed removing BullMQ job ${jobId}: ${(err as Error).message}`);
    }
  }

  private async syncReminderJob(
    taskId: string,
    userId: string,
    dueAt: Date | null,
    completed: boolean,
    previousJobId: string | null,
  ) {
    await this.removeExistingJob(previousJobId);

    if (completed || !dueAt) {
      await this.prisma.task.update({
        where: { id: taskId },
        data: { reminderJobId: null },
      });
      return;
    }

    const triggerAt = dueAt.getTime() - THIRTY_MINUTES_MS;
    const delay = Math.max(0, triggerAt - Date.now());
    const jobId = `task-reminder-${taskId}-${dueAt.getTime()}`;

    try {
      await this.remindersQueue.add(
        'send-reminder',
        { taskId, userId, dueAtIso: dueAt.toISOString() },
        {
          jobId,
          delay,
          removeOnComplete: true,
          removeOnFail: 25,
        },
      );
      await this.prisma.task.update({
        where: { id: taskId },
        data: { reminderJobId: jobId },
      });
    } catch (err) {
      this.logger.warn(
        `Could not schedule BullMQ reminder for task ${taskId}: ${(err as Error).message}`,
      );
    }
  }
}
