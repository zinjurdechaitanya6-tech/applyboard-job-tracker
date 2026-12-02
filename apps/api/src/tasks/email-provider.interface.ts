import { Injectable, Logger } from '@nestjs/common';

export interface ReminderEmailPayload {
  to: string;
  subject: string;
  text: string;
}

export interface EmailProvider {
  sendReminder(payload: ReminderEmailPayload): Promise<void>;
}

export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');

/**
 * Default no-op email provider for local development and environments without SMTP/API credentials.
 * Replace with an SMTP, Resend, or SendGrid implementation via EMAIL_PROVIDER in TasksModule.
 */
@Injectable()
export class NoopEmailProvider implements EmailProvider {
  private readonly logger = new Logger(NoopEmailProvider.name);

  async sendReminder(payload: ReminderEmailPayload): Promise<void> {
    this.logger.log(
      `[Email Integration Stub] Would send reminder to=${payload.to} subject="${payload.subject}"`,
    );
  }
}
