import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NlpController } from './nlp.controller';

describe('NlpController', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('uses Gemini when GEMINI_API_KEY is configured and returns structured keywords', async () => {
    const config = {
      get: jest.fn((key: string, fallback = '') => {
        if (key === 'GEMINI_API_KEY') return 'test-key-from-env';
        if (key === 'GEMINI_MODEL') return 'gemini-3.5-flash-lite';
        return fallback;
      }),
    } as unknown as ConfigService;

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    keywords: ['TypeScript', 'NestJS', 'PostgreSQL'],
                    matchedKeywords: ['TypeScript', 'PostgreSQL'],
                    matchScore: 67,
                  }),
                },
              ],
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const controller = new NlpController(config);
    const result = await controller.extract({
      text: 'Seeking TypeScript, NestJS, and PostgreSQL engineer for backend APIs.',
      resumeText: 'Built backend APIs in TypeScript and PostgreSQL.',
    });

    expect(result.source).toBe('gemini');
    expect(result.keywords).toEqual(['TypeScript', 'NestJS', 'PostgreSQL']);
    expect(result.matchedKeywords).toEqual(['TypeScript', 'PostgreSQL']);
    expect(result.matchScore).toBe(67);
    expect(result.disclaimer).toContain('Heuristic');
  });

  it('falls back to local-fallback when Gemini fails and NLP service is unavailable', async () => {
    const config = {
      get: jest.fn((key: string, fallback = '') => {
        if (key === 'GEMINI_API_KEY') return 'test-key-from-env';
        return fallback;
      }),
    } as unknown as ConfigService;

    global.fetch = jest.fn().mockRejectedValue(new Error('network error')) as unknown as typeof fetch;

    const controller = new NlpController(config);
    const result = await controller.extract({
      text: 'Seeking TypeScript and PostgreSQL engineer for backend APIs.',
      resumeText: 'Experienced in TypeScript.',
    });

    expect(result.source).toBe('local-fallback');
    expect(result.keywords).toContain('typescript');
    expect(result.matchedKeywords).toContain('typescript');
    expect(typeof result.matchScore).toBe('number');
  });

  it('extracts text from a valid TXT resume and rejects spoofed PDF signatures', () => {
    const config = { get: jest.fn().mockReturnValue('') } as unknown as ConfigService;
    const controller = new NlpController(config);

    const extracted = controller.extractResume({
      originalname: 'resume.txt',
      mimetype: 'text/plain',
      size: 28,
      buffer: Buffer.from('Alex Rivera\nTypeScript, SQL'),
    } as Express.Multer.File);

    expect(extracted.filename).toBe('resume.txt');
    expect(extracted.text).toContain('Alex Rivera');

    expect(() =>
      controller.extractResume({
        originalname: 'fake.pdf',
        mimetype: 'application/pdf',
        size: 16,
        buffer: Buffer.from('NOT-A-PDF-HEADER'),
      } as Express.Multer.File),
    ).toThrow(BadRequestException);
  });

  it('generates a local-fallback tailored resume preserving original sections and keeping missing keywords in suggestions only', async () => {
    const config = { get: jest.fn().mockReturnValue('') } as unknown as ConfigService;
    const controller = new NlpController(config);

    const resumeText = [
      'Alex Rivera | alex@example.com',
      'Education: B.S. Computer Science',
      'Experience: Acme Corp — Built TypeScript and React dashboards.',
      'Projects: ApplyBoard — Job tracker built with PostgreSQL.',
    ].join('\n');

    const tailored = await controller.tailor({
      text: 'Seeking TypeScript, React, Docker, and Kubernetes engineer for cloud apps.',
      resumeText,
    });

    expect(tailored.source).toBe('local-fallback');
    expect(tailored.tailoredResume).toContain('alex@example.com');
    expect(tailored.tailoredResume).toContain('B.S. Computer Science');
    expect(tailored.tailoredResume).toContain('ApplyBoard — Job tracker built with PostgreSQL.');
    expect(tailored.tailoredResume).not.toContain('Kubernetes');
    expect(tailored.suggestions.some((s) => s.includes('docker') || s.includes('kubernetes'))).toBe(
      true,
    );
  });
});
