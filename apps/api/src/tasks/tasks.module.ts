import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { EMAIL_PROVIDER, NoopEmailProvider } from './email-provider.interface';
import { REMINDERS_QUEUE, RemindersProcessor } from './reminders.processor';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';

@Module({
  imports: [BullModule.registerQueue({ name: REMINDERS_QUEUE })],
  controllers: [TasksController],
  providers: [
    TasksService,
    RemindersProcessor,
    {
      provide: EMAIL_PROVIDER,
      useClass: NoopEmailProvider,
    },
  ],
  exports: [TasksService],
})
export class TasksModule {}
