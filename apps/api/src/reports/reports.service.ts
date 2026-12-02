import { Injectable } from '@nestjs/common';
import { ApplicationStage } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const ALL_STAGES = Object.values(ApplicationStage);
const RESPONDED_STAGES = new Set<ApplicationStage>([
  ApplicationStage.OA,
  ApplicationStage.SCREEN,
  ApplicationStage.TECH,
  ApplicationStage.HM,
  ApplicationStage.OFFER,
  ApplicationStage.REJECT,
  ApplicationStage.ACCEPTED,
]);

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(userId: string) {
    const apps = await this.prisma.application.findMany({
      where: { userId },
      select: {
        stage: true,
        appliedAt: true,
        respondedAt: true,
        createdAt: true,
      },
    });

    const funnel = Object.fromEntries(
      ALL_STAGES.map((stage) => [
        stage,
        apps.filter((a) => a.stage === stage).length,
      ]),
    ) as Record<ApplicationStage, number>;

    const total = apps.length;
    const appliedOrLater = apps.filter((a) => a.stage !== ApplicationStage.SAVED);
    const responded = apps.filter((a) => RESPONDED_STAGES.has(a.stage));
    const offers = apps.filter(
      (a) => a.stage === ApplicationStage.OFFER || a.stage === ApplicationStage.ACCEPTED,
    );

    const responseRate = appliedOrLater.length
      ? Math.round((responded.length / appliedOrLater.length) * 100)
      : 0;
    const offerRate = appliedOrLater.length
      ? Math.round((offers.length / appliedOrLater.length) * 100)
      : 0;

    // Average time to response (in days) when both appliedAt and respondedAt exist
    const responseDurations = apps
      .filter((a) => a.appliedAt && a.respondedAt && a.respondedAt >= a.appliedAt)
      .map(
        (a) =>
          (a.respondedAt!.getTime() - a.appliedAt!.getTime()) / (1000 * 60 * 60 * 24),
      );
    const avgTimeToResponseDays = responseDurations.length
      ? Number(
          (
            responseDurations.reduce((sum, d) => sum + d, 0) /
            responseDurations.length
          ).toFixed(1),
        )
      : null;

    // Applications per week (Monday-start, last 8 weeks)
    const weeklyMap: Record<string, number> = {};
    for (const app of apps) {
      const base = new Date(app.appliedAt ?? app.createdAt);
      const day = base.getUTCDay();
      const diffToMonday = (day + 6) % 7;
      const monday = new Date(base);
      monday.setUTCDate(base.getUTCDate() - diffToMonday);
      const key = monday.toISOString().slice(0, 10);
      weeklyMap[key] = (weeklyMap[key] ?? 0) + 1;
    }

    const perWeek = Object.entries(weeklyMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8)
      .map(([week, count]) => ({ week, count }));

    return {
      total,
      funnel,
      responseRate,
      offerRate,
      avgTimeToResponseDays,
      perWeek,
    };
  }
}
