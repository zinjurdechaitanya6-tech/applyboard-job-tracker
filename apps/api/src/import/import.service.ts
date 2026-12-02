import { Injectable } from '@nestjs/common';
import { ApplicationStage } from '@prisma/client';
import { ApplicationsService } from '../applications/applications.service';
import { ImportCsvDto, QuickAddDto } from './dto/import.dto';

export interface CsvRowError {
  row: number;
  reason: string;
}

const STAGE_ALIASES: Record<string, ApplicationStage> = {
  SAVED: ApplicationStage.SAVED,
  APPLIED: ApplicationStage.APPLIED,
  OA: ApplicationStage.OA,
  SCREEN: ApplicationStage.SCREEN,
  'PHONE SCREEN': ApplicationStage.SCREEN,
  TECH: ApplicationStage.TECH,
  TECHNICAL: ApplicationStage.TECH,
  HM: ApplicationStage.HM,
  'HIRING MANAGER': ApplicationStage.HM,
  INTERVIEW: ApplicationStage.TECH,
  OFFER: ApplicationStage.OFFER,
  REJECT: ApplicationStage.REJECT,
  REJECTED: ApplicationStage.REJECT,
  WITHDRAWN: ApplicationStage.WITHDRAWN,
  ACCEPTED: ApplicationStage.ACCEPTED,
};

@Injectable()
export class ImportService {
  constructor(private readonly applicationsService: ApplicationsService) {}

  parseCsv(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let quoted = false;

    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"' && quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        quoted = !quoted;
      } else if (c === ',' && !quoted) {
        row.push(cell);
        cell = '';
      } else if ((c === '\n' || c === '\r') && !quoted) {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell);
        if (row.some((v) => v.trim())) rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += c;
      }
    }
    row.push(cell);
    if (row.some((v) => v.trim())) rows.push(row);
    return rows;
  }

  async importCsv(userId: string, dto: ImportCsvDto) {
    const rows = this.parseCsv(dto.csv);
    if (rows.length < 2) {
      return {
        imported: 0,
        rejected: 0,
        errors: [{ row: 1, reason: 'CSV must include a header row and at least one data row.' }],
      };
    }

    const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/[ _-]/g, ''));
    const errors: CsvRowError[] = [];
    let imported = 0;

    for (let idx = 1; idx < rows.length; idx++) {
      const values = rows[idx];
      const record = Object.fromEntries(
        headers.map((h, colIdx) => [h, (values[colIdx] ?? '').trim()]),
      );

      const companyName = record.company || record.companyname || '';
      const role = record.role || record.roletitle || record.title || '';
      const rawStage = (record.stage || 'APPLIED').toUpperCase();
      const stage = STAGE_ALIASES[rawStage];
      const rawUrl = record.url || record.joburl || '';
      const rawDate = record.applieddate || record.appliedat || record.date || '';

      if (!companyName || !role) {
        errors.push({ row: idx + 1, reason: 'Missing required company or role.' });
        continue;
      }
      if (!stage) {
        errors.push({ row: idx + 1, reason: `Invalid stage "${record.stage}".` });
        continue;
      }
      if (rawUrl && !/^https?:\/\//i.test(rawUrl)) {
        errors.push({ row: idx + 1, reason: `Invalid URL "${rawUrl}" (must start with http:// or https://).` });
        continue;
      }
      if (rawDate && Number.isNaN(Date.parse(rawDate))) {
        errors.push({ row: idx + 1, reason: `Invalid date "${rawDate}".` });
        continue;
      }

      await this.applicationsService.create(userId, {
        companyName,
        role,
        stage,
        url: rawUrl || undefined,
        location: record.location || undefined,
        source: record.source || 'CSV Import',
        appliedAt: rawDate ? new Date(rawDate).toISOString() : undefined,
      });
      imported++;
    }

    return {
      imported,
      rejected: errors.length,
      errors,
    };
  }

  async quickAdd(userId: string, dto: QuickAddDto) {
    // Intentionally does NOT fetch/scrape third-party URLs server-side.
    const parsedUrl = new URL(dto.url);
    const derivedHost = parsedUrl.hostname.replace(/^www\./, '').split('.')[0] || 'Unknown Company';
    const companyName =
      dto.companyName?.trim() ||
      derivedHost.charAt(0).toUpperCase() + derivedHost.slice(1);
    const role = dto.role?.trim() || 'Imported Role';

    return this.applicationsService.create(userId, {
      companyName,
      role,
      url: dto.url,
      jobDescription: dto.jobDescription,
      location: dto.location,
      source: dto.source || parsedUrl.hostname,
      stage: ApplicationStage.SAVED,
    });
  }
}
