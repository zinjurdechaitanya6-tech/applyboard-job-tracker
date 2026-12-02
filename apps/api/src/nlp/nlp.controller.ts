import {
  BadRequestException,
  Body,
  Controller,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { inflateRawSync } from 'node:zlib';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RateLimit } from '../common/guards/rate-limit.guard';

class ExtractKeywordsDto {
  @ApiProperty({ minLength: 20 })
  @IsString()
  @MinLength(20)
  @MaxLength(30000)
  text!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30000)
  resumeText?: string;
}

class TailorResumeDto {
  @ApiProperty({ minLength: 20 })
  @IsString()
  @MinLength(20)
  @MaxLength(30000)
  text!: string;

  @ApiProperty({ minLength: 20 })
  @IsString()
  @MinLength(20)
  @MaxLength(30000)
  resumeText!: string;
}

const FALLBACK_VOCABULARY = [
  'javascript', 'typescript', 'react', 'next.js', 'node.js', 'nestjs', 'python',
  'fastapi', 'postgresql', 'prisma', 'redis', 'bullmq', 'docker', 'kubernetes',
  'aws', 'gcp', 'azure', 'graphql', 'rest api', 'sql', 'tailwind', 'ci/cd',
  'git', 'testing', 'jest', 'playwright', 'figma', 'product strategy',
  'system design', 'microservices', 'leadership', 'agile', 'communication',
];

const STOPWORDS = new Set(
  'with your the and for will are our you can this that have from role team their they into about what who how all not but use using work working experience years ability strong skills knowledge including required preferred'.split(
    ' ',
  ),
);

const DISCLAIMER =
  'Heuristic keyword overlap score only — not an ATS guarantee or hiring prediction.';

const MAX_RESUME_BYTES = Number(process.env.MAX_UPLOAD_SIZE_BYTES || 5 * 1024 * 1024);

function extractDocxXmlText(buffer: Buffer): string {
  // Minimal ZIP local-file-header scan to extract word/document.xml
  let offset = 0;
  while (offset + 30 < buffer.length) {
    if (
      buffer[offset] !== 0x50 ||
      buffer[offset + 1] !== 0x4b ||
      buffer[offset + 2] !== 0x03 ||
      buffer[offset + 3] !== 0x04
    ) {
      break;
    }
    const compression = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const entryName = buffer.subarray(nameStart, nameStart + nameLen).toString('utf8');
    const dataEnd = dataStart + compressedSize;

    if (entryName === 'word/document.xml' && compressedSize > 0 && dataEnd <= buffer.length) {
      const rawEntry = buffer.subarray(dataStart, dataEnd);
      const xml =
        compression === 8
          ? inflateRawSync(rawEntry).toString('utf8')
          : rawEntry.toString('utf8');
      return xml
        .replace(/<\/w:p>/g, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+\n/g, '\n')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();
    }
    if (compressedSize === 0) break;
    offset = dataEnd;
  }
  return '';
}

function extractPdfText(buffer: Buffer): string {
  // Extract readable literal text strings from PDF content streams
  const latin = buffer.toString('latin1');
  const chunks: string[] = [];
  const matches = latin.matchAll(/\(([^()\\]{2,200})\)\s*Tj/g);
  for (const m of matches) {
    chunks.push(m[1]);
  }
  const arrayMatches = latin.matchAll(/\[((?:[^[\]]|\([^)]*\))*)\]\s*TJ/g);
  for (const m of arrayMatches) {
    const inner = m[1].matchAll(/\(([^()\\]{1,200})\)/g);
    for (const part of inner) {
      chunks.push(part[1]);
    }
  }
  return chunks.join(' ').replace(/\s+/g, ' ').trim();
}

@ApiTags('nlp')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@RateLimit(20, 60_000)
@Controller('nlp')
export class NlpController {
  constructor(private readonly config: ConfigService) {}

  @Post('extract-resume')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_RESUME_BYTES } }))
  extractResume(@UploadedFile() file: Express.Multer.File | undefined) {
    if (!file || file.size <= 0) {
      throw new BadRequestException('A non-empty resume file is required.');
    }
    const name = file.originalname.toLowerCase();
    let extracted = '';

    if (
      file.mimetype === 'text/plain' ||
      file.mimetype === 'text/markdown' ||
      name.endsWith('.txt') ||
      name.endsWith('.md')
    ) {
      if (file.buffer.includes(0x00)) {
        throw new BadRequestException('Invalid text file contents.');
      }
      extracted = file.buffer.toString('utf8').trim();
    } else if (
      file.mimetype ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      name.endsWith('.docx')
    ) {
      if (
        file.buffer.length < 4 ||
        file.buffer[0] !== 0x50 ||
        file.buffer[1] !== 0x4b
      ) {
        throw new BadRequestException('Invalid DOCX file signature.');
      }
      extracted = extractDocxXmlText(file.buffer);
    } else if (file.mimetype === 'application/pdf' || name.endsWith('.pdf')) {
      if (file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        throw new BadRequestException('Invalid PDF file signature.');
      }
      extracted = extractPdfText(file.buffer);
    } else {
      throw new BadRequestException(
        'Unsupported resume format. Please upload TXT, MD, PDF, or DOCX.',
      );
    }

    if (!extracted) {
      throw new BadRequestException(
        'Could not extract readable text from this file. Try a TXT, MD, DOCX, or text-based PDF, or paste your resume text.',
      );
    }

    return {
      filename: file.originalname,
      text: extracted.slice(0, 30000),
    };
  }

  @Post('keywords')
  async extract(@Body() dto: ExtractKeywordsDto) {
    const geminiKey = this.config.get<string>('GEMINI_API_KEY', '').trim();
    if (geminiKey) {
      const geminiResult = await this.tryGemini(
        geminiKey,
        dto.text,
        dto.resumeText,
      );
      if (geminiResult) {
        return geminiResult;
      }
    }

    const nlpUrl = this.config.get<string>('NLP_SERVICE_URL', 'http://localhost:8000');

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const response = await fetch(`${nlpUrl}/nlp/keywords`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: dto.text, resume_text: dto.resumeText ?? '' }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (response.ok) {
        const data = (await response.json()) as {
          keywords: string[];
          match_score: number | null;
          matched_keywords: string[];
          disclaimer: string;
        };
        const matchedSet = new Set(data.matched_keywords.map((k) => k.toLowerCase()));
        return {
          source: 'nlp-service',
          keywords: data.keywords,
          matchScore: data.match_score,
          matchedKeywords: data.matched_keywords,
          missingKeywords: data.keywords.filter((k) => !matchedSet.has(k.toLowerCase())),
          disclaimer: data.disclaimer,
        };
      }
    } catch {
      // Fall back to deterministic local extraction when NLP service is unavailable.
    }

    return this.fallbackExtract(dto.text, dto.resumeText);
  }

  @Post('tailor')
  async tailor(@Body() dto: TailorResumeDto) {
    const geminiKey = this.config.get<string>('GEMINI_API_KEY', '').trim();
    if (geminiKey) {
      const model = this.config.get<string>('GEMINI_MODEL', 'gemini-3.5-flash-lite');
      const prompt = [
        'You are an expert technical resume editor. Produce a complete, well-structured Markdown resume tailored to the target job description.',
        'STRICT RULES:',
        '1. Preserve ALL relevant original resume information: contact details, education, every work experience role/date/achievement, all project names and their descriptions, and all existing technical skills.',
        '2. Never remove relevant technical skills, projects, or experience without a clear reason.',
        '3. Improve the Professional Summary to align with the job description using only truthful experience from the source resume.',
        '4. Organize Technical Skills into meaningful categories (e.g., Languages, Frontend, Backend, Databases, DevOps/Tools) and prioritize JD keywords that genuinely appear in the source resume.',
        '5. Improve grammar, clarity, and active-voice professional wording across bullets.',
        '6. NEVER fabricate work experience, degrees, projects, metrics, or skills. NEVER claim the candidate knows a technology unless it appears in the source resume.',
        '7. Put missing job-description keywords ONLY in the `suggestions` array as recommendations—never add unverified missing skills to the tailored resume.',
        'Return strict JSON with keys: tailoredResume (string, complete structured Markdown resume), suggestions (string[], 3-6 actionable recommendations including any missing JD keywords to consider if applicable).',
        `\nJOB DESCRIPTION:\n${dto.text.slice(0, 12000)}`,
        `\nCANDIDATE RESUME:\n${dto.resumeText.slice(0, 12000)}`,
      ].join('\n');

      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 20000);
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': geminiKey,
            },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.2,
              },
            }),
            signal: controller.signal,
          },
        );
        clearTimeout(timeout);

        if (response.ok) {
          const body = (await response.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const raw = body.candidates?.[0]?.content?.parts?.[0]?.text;
          if (raw) {
            const parsed = JSON.parse(raw) as {
              tailoredResume?: unknown;
              suggestions?: unknown;
            };
            if (typeof parsed.tailoredResume === 'string' && parsed.tailoredResume.trim()) {
              return {
                source: 'gemini',
                tailoredResume: parsed.tailoredResume.trim(),
                suggestions: Array.isArray(parsed.suggestions)
                  ? parsed.suggestions.map((s) => String(s).trim()).filter(Boolean)
                  : [],
                disclaimer:
                  'AI-generated draft grounded in your resume text. Review carefully before sending.',
              };
            }
          }
        }
      } catch {
        // Fall back to deterministic tailoring template
      }
    }

    const analysis = this.fallbackExtract(dto.text, dto.resumeText);
    return {
      source: 'local-fallback',
      tailoredResume: [
        '# Tailored Resume Draft',
        '',
        '## Priority Matched Skills (Verified in Resume)',
        analysis.matchedKeywords.length
          ? analysis.matchedKeywords.join(', ')
          : 'See skills section below',
        '',
        '## Preserved Resume Content',
        dto.resumeText.trim(),
      ].join('\n'),
      suggestions: [
        ...analysis.missingKeywords
          .slice(0, 5)
          .map(
            (kw) =>
              `Recommendation: If you have experience with "${kw}", highlight it in your summary or project bullets.`,
          ),
      ],
      disclaimer:
        'Local fallback draft generated without external AI. Original resume content is preserved; review and refine before sending.',
    };
  }

  private async tryGemini(
    apiKey: string,
    text: string,
    resumeText?: string,
  ) {
    const model = this.config.get<string>('GEMINI_MODEL', 'gemini-3.5-flash-lite');
    const prompt = [
      'Extract up to 18 concise technical/domain skills or key phrases from the job description.',
      resumeText?.trim()
        ? 'Also list which of those extracted keywords appear (or are clearly evidenced) in the resume text, and compute an integer matchScore from 0 to 100.'
        : 'No resume text was provided, so set matchedKeywords to [] and matchScore to null.',
      'Return strict JSON with keys: keywords (string[]), matchedKeywords (string[]), matchScore (number | null).',
      `\nJOB DESCRIPTION:\n${text.slice(0, 12000)}`,
      resumeText?.trim() ? `\nRESUME TEXT:\n${resumeText.slice(0, 12000)}` : '',
    ].join('\n');

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.1,
            },
          }),
          signal: controller.signal,
        },
      );
      clearTimeout(timeout);

      if (!response.ok) return null;
      const body = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const raw = body.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) return null;

      const parsed = JSON.parse(raw) as {
        keywords?: unknown;
        matchedKeywords?: unknown;
        matchScore?: unknown;
      };
      if (!Array.isArray(parsed.keywords)) return null;

      const keywords = parsed.keywords
        .map((k) => String(k).trim())
        .filter(Boolean)
        .slice(0, 18);
      const matchedKeywords = Array.isArray(parsed.matchedKeywords)
        ? parsed.matchedKeywords.map((k) => String(k).trim()).filter(Boolean)
        : [];
      const matchedSet = new Set(matchedKeywords.map((k) => k.toLowerCase()));
      const missingKeywords = resumeText?.trim()
        ? keywords.filter((k) => !matchedSet.has(k.toLowerCase()))
        : keywords;
      const matchScore =
        typeof parsed.matchScore === 'number' && Number.isFinite(parsed.matchScore)
          ? Math.max(0, Math.min(100, Math.round(parsed.matchScore)))
          : null;

      return {
        source: 'gemini',
        keywords,
        matchScore,
        matchedKeywords,
        missingKeywords,
        disclaimer: DISCLAIMER,
      };
    } catch {
      return null;
    }
  }

  private fallbackExtract(text: string, resumeText?: string) {
    const lower = text.toLowerCase();
    const vocabHits = FALLBACK_VOCABULARY.filter((term) => lower.includes(term));

    const tokens = lower.match(/[a-z][a-z+#./-]{2,}/g) ?? [];
    const freq: Record<string, number> = {};
    for (const token of tokens) {
      if (!STOPWORDS.has(token)) {
        freq[token] = (freq[token] ?? 0) + 1;
      }
    }
    const repeated = Object.entries(freq)
      .filter(([, count]) => count > 1)
      .sort((a, b) => b[1] - a[1])
      .map(([word]) => word)
      .filter((w) => !vocabHits.includes(w));

    const keywords = Array.from(new Set([...vocabHits, ...repeated])).slice(0, 18);

    let matchScore: number | null = null;
    let matchedKeywords: string[] = [];
    if (resumeText?.trim()) {
      const resumeLower = resumeText.toLowerCase();
      matchedKeywords = keywords.filter((k) => resumeLower.includes(k));
      matchScore = keywords.length
        ? Math.round((matchedKeywords.length / keywords.length) * 100)
        : 0;
    }
    const matchedSet = new Set(matchedKeywords.map((k) => k.toLowerCase()));
    const missingKeywords = resumeText?.trim()
      ? keywords.filter((k) => !matchedSet.has(k.toLowerCase()))
      : keywords;

    return {
      source: 'local-fallback',
      keywords,
      matchScore,
      matchedKeywords,
      missingKeywords,
      disclaimer: DISCLAIMER,
    };
  }
}
