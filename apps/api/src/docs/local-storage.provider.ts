import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import { StorageProvider, StoredObject } from './storage.interface';

@Injectable()
export class LocalStorageProvider implements StorageProvider {
  readonly providerName = 'local';
  private readonly baseDir: string;

  constructor(config: ConfigService) {
    this.baseDir = path.resolve(config.get<string>('UPLOAD_DIR', './uploads'));
  }

  private resolveSafe(key: string): string {
    const resolved = path.resolve(this.baseDir, key);
    if (!resolved.startsWith(this.baseDir + path.sep)) {
      throw new Error('Invalid storage key');
    }
    return resolved;
  }

  async save(buffer: Buffer, key: string): Promise<StoredObject> {
    const target = this.resolveSafe(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, buffer);
    return { provider: this.providerName, key };
  }

  async read(key: string): Promise<Buffer> {
    const target = this.resolveSafe(key);
    try {
      return await readFile(target);
    } catch {
      throw new NotFoundException('Document file not found on disk.');
    }
  }

  async delete(key: string): Promise<void> {
    const target = this.resolveSafe(key);
    try {
      await unlink(target);
    } catch {
      // Ignore missing files on delete
    }
  }
}
