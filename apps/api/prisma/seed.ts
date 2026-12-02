import { ApplicationStage, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const email = process.env.SEED_DEMO_EMAIL || 'demo@applyboard.local';
  const password = process.env.SEED_DEMO_PASSWORD || 'DemoPass123!';
  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      name: 'Demo Candidate',
      passwordHash,
      weeklyGoal: 5,
    },
  });

  const companies = [
    { name: 'Linear', normalizedName: 'linear', website: 'https://linear.app' },
    { name: 'Vercel', normalizedName: 'vercel', website: 'https://vercel.com' },
    { name: 'Stripe', normalizedName: 'stripe', website: 'https://stripe.com' },
  ];

  const companyMap: Record<string, string> = {};
  for (const c of companies) {
    const record = await prisma.company.upsert({
      where: { userId_normalizedName: { userId: user.id, normalizedName: c.normalizedName } },
      update: { name: c.name },
      create: { userId: user.id, ...c },
    });
    companyMap[c.normalizedName] = record.id;
  }

  const existingCount = await prisma.application.count({ where: { userId: user.id } });
  if (existingCount === 0) {
    const now = Date.now();
    const daysAgo = (d: number) => new Date(now - d * 86400000);
    const daysAhead = (d: number) => new Date(now + d * 86400000);

    const linearApp = await prisma.application.create({
      data: {
        userId: user.id,
        companyId: companyMap.linear,
        role: 'Senior Full-Stack Engineer',
        stage: ApplicationStage.TECH,
        statusNote: 'System design round scheduled',
        location: 'Remote',
        source: 'Careers page',
        url: 'https://linear.app/careers',
        tags: ['priority', 'typescript'],
        extractedSkills: ['typescript', 'react', 'postgresql', 'system design'],
        appliedAt: daysAgo(10),
        respondedAt: daysAgo(6),
        followUpAt: daysAhead(2),
      },
    });

    await prisma.application.create({
      data: {
        userId: user.id,
        companyId: companyMap.vercel,
        role: 'Software Engineer, Next.js',
        stage: ApplicationStage.APPLIED,
        location: 'Remote (US)',
        source: 'LinkedIn',
        url: 'https://vercel.com/careers',
        tags: ['nextjs'],
        appliedAt: daysAgo(3),
      },
    });

    await prisma.application.create({
      data: {
        userId: user.id,
        companyId: companyMap.stripe,
        role: 'Backend Engineer',
        stage: ApplicationStage.OA,
        statusNote: 'HackerRank assessment received',
        location: 'San Francisco / Hybrid',
        source: 'Referral',
        tags: ['referral'],
        appliedAt: daysAgo(14),
        respondedAt: daysAgo(11),
      },
    });

    await prisma.task.create({
      data: {
        userId: user.id,
        applicationId: linearApp.id,
        title: 'Prepare architecture notes for Linear interview',
        kind: 'Prep',
        dueAt: daysAhead(1),
      },
    });

    await prisma.note.create({
      data: {
        userId: user.id,
        applicationId: linearApp.id,
        content: 'Recruiter emphasized real-time sync performance and TypeScript rigor.',
      },
    });
  }

  console.log(`Seed complete. Demo user: ${email}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
