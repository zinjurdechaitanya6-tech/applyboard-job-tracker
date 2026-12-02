import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { EmailProvider } from './email-provider.interface';
import { ReminderJobData, RemindersProcessor } from './reminders.processor';

describe('RemindersProcessor stale & timing guards', () => {
  const mockPrisma = {
    task: { findFirst: jest.fn(), update: jest.fn() },
  };
  const mockEmail: EmailProvider = {
    sendReminder: jest.fn(),
  };
  let processor: RemindersProcessor;

  beforeEach(() => {
    jest.clearAllMocks();
    processor = new RemindersProcessor(
      mockPrisma as unknown as PrismaService,
      mockEmail,
    );
  });

  it('skips sending when job.id does not match current task.reminderJobId (stale job)', async () => {
    const dueSoon = new Date(Date.now() + 15 * 60 * 1000);
    mockPrisma.task.findFirst.mockResolvedValue({
      id: 'task-1',
      userId: 'user-1',
      title: 'Follow up',
      completed: false,
      dueAt: dueSoon,
      reminderJobId: 'task-reminder-task-1-new',
      user: { email: 'demo@applyboard.local', name: 'Demo' },
      application: null,
    });

    await processor.process({
      id: 'task-reminder-task-1-old',
      data: { taskId: 'task-1', userId: 'user-1' },
    } as Job<ReminderJobData>);

    expect(mockEmail.sendReminder).not.toHaveBeenCalled();
    expect(mockPrisma.task.update).not.toHaveBeenCalled();
  });

  it('skips sending when task was rescheduled to more than 30 minutes in the future', async () => {
    const dueLater = new Date(Date.now() + 2 * 60 * 60 * 1000);
    mockPrisma.task.findFirst.mockResolvedValue({
      id: 'task-1',
      userId: 'user-1',
      title: 'Follow up',
      completed: false,
      dueAt: dueLater,
      reminderJobId: 'job-1',
      user: { email: 'demo@applyboard.local', name: 'Demo' },
      application: null,
    });

    await processor.process({
      id: 'job-1',
      data: { taskId: 'task-1', userId: 'user-1', dueAtIso: dueLater.toISOString() },
    } as Job<ReminderJobData>);

    expect(mockEmail.sendReminder).not.toHaveBeenCalled();
  });

  it('sends reminder when within 30 minutes of dueAt and job matches', async () => {
    const dueSoon = new Date(Date.now() + 20 * 60 * 1000);
    mockPrisma.task.findFirst.mockResolvedValue({
      id: 'task-1',
      userId: 'user-1',
      title: 'Follow up',
      completed: false,
      dueAt: dueSoon,
      reminderJobId: 'job-1',
      user: { email: 'demo@applyboard.local', name: 'Demo' },
      application: null,
    });

    await processor.process({
      id: 'job-1',
      data: { taskId: 'task-1', userId: 'user-1', dueAtIso: dueSoon.toISOString() },
    } as Job<ReminderJobData>);

    expect(mockEmail.sendReminder).toHaveBeenCalledTimes(1);
    expect(mockPrisma.task.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'task-1' } }),
    );
  });
});
