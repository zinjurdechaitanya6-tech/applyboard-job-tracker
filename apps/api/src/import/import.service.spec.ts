import { ApplicationStage } from '@prisma/client';
import { ApplicationsService } from '../applications/applications.service';
import { ImportService } from './import.service';

describe('ImportService', () => {
  const mockCreate = jest.fn();
  const mockAppsService = { create: mockCreate } as unknown as ApplicationsService;
  let service: ImportService;

  beforeEach(() => {
    mockCreate.mockReset();
    service = new ImportService(mockAppsService);
  });

  it('imports valid CSV rows and rejects invalid ones with row numbers', async () => {
    const csv = [
      'company,role,stage,url,location,source,appliedDate',
      'Linear,Staff Engineer,APPLIED,https://linear.app/jobs,Remote,LinkedIn,2026-11-20',
      'Acme,,APPLIED,https://acme.com,NYC,Referral,2026-11-21',
      'Stripe,Backend Engineer,BAD_STAGE,https://stripe.com,Remote,Direct,2026-11-22',
    ].join('\n');

    const result = await service.importCsv('user-1', { csv });

    expect(result.imported).toBe(1);
    expect(result.rejected).toBe(2);
    expect(result.errors).toEqual([
      { row: 3, reason: 'Missing required company or role.' },
      { row: 4, reason: 'Invalid stage "BAD_STAGE".' },
    ]);
    expect(mockCreate).toHaveBeenCalledWith('user-1', {
      companyName: 'Linear',
      role: 'Staff Engineer',
      stage: ApplicationStage.APPLIED,
      url: 'https://linear.app/jobs',
      location: 'Remote',
      source: 'LinkedIn',
      appliedAt: new Date('2026-11-20').toISOString(),
    });
  });
});
