import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { EMAIL_PROVIDER, EmailProvider } from './email-provider.interface';

export const REMINDERS_QUEUE = 'task-reminders';
const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const EARLY_TOLERANCE_MS = 60 * 1000;

export interface ReminderJobData {
  taskId: string;
  userId: string;
  dueAtIso?: string;
}

@Processor(REMINDERS_QUEUE)
export class RemindersProcessor extends WorkerHost {
  private readonly logger = new Logger(RemindersProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(EMAIL_PROVIDER) private readonly emailProvider: EmailProvider,
  ) {
    super();
  }

  async process(job: Job<ReminderJobData>): Promise<void> {
    const { taskId, userId, dueAtIso } = job.data;
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, userId },
      include: {
        user: { select: { email: true, name: true } },
        application: { include: { company: true } },
      },
    });

    if (!task || task.completed || !task.dueAt) {
      this.logger.debug(`Skipping reminder for task=${taskId} (missing, completed, or no dueAt)`);
      return;
    }

    // Guard against stale or already-active jobs from a prior dueAt edit
    if (task.reminderJobId && job.id && job.id !== task.reminderJobId) {
      this.logger.debug(`Skipping stale reminder job=${job.id} (current=${task.reminderJobId})`);
      return;
    }
    if (dueAtIso && task.dueAt.toISOString() !== dueAtIso) {
      this.logger.debug(`Skipping stale reminder for task=${taskId} (dueAt changed)`);
      return;
    }
    if (task.dueAt.getTime() - Date.now() > THIRTY_MINUTES_MS + EARLY_TOLERANCE_MS) {
      this.logger.debug(`Skipping premature reminder for task=${taskId} (more than 30m before dueAt)`);
      return;
    }

    const companyLabel = task.application?.company?.name
      ? ` (${task.application.company.name})`
      : '';

    await this.emailProvider.sendReminder({
      to: task.user.email,
      subject: `Reminder in 30m: ${task.title}${companyLabel}`,
      text: `Hi ${task.user.name}, your task "${task.title}"${companyLabel} is due at ${task.dueAt.toISOString()}.`,
    });

    await this.prisma.task.update({
      where: { id: task.id },
      data: { reminderSentAt: new Date() },
    });
  }
}
