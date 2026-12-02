export interface StoredObject {
  provider: string;
  key: string;
}

export interface StorageProvider {
  readonly providerName: string;
  save(buffer: Buffer, key: string): Promise<StoredObject>;
  read(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}

export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');
