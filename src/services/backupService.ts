import {db, type Sinif360Database} from '../db/database';

export interface Sinif360BackupPayload {
  app: 'Sinif360';
  schemaVersion: number;
  exportedAt: string;
  tables: Record<string, unknown[]>;
}

export interface EncryptedBackupEnvelope {
  app: 'Sinif360';
  encrypted: true;
  algorithm: 'AES-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64
  exportedAt: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(password: string, salt: Uint8Array, iterations = 120000): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt', 'decrypt']
  );
}

export async function exportDatabasePayload(
  includeDemo = false,
  targetDb: Sinif360Database = db
): Promise<Sinif360BackupPayload> {
  const tables: Record<string, unknown[]> = {};
  for (const table of targetDb.tables) {
    const rows = await table.toArray();
    tables[table.name] = includeDemo
      ? rows
      : rows.filter((r: {isDemo?: boolean}) => r.isDemo !== true);
  }
  return {
    app: 'Sinif360',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    tables,
  };
}

export async function exportEncryptedBackup(
  password: string,
  includeDemo = false,
  targetDb: Sinif360Database = db
): Promise<EncryptedBackupEnvelope> {
  if (!password || password.length < 4) {
    throw new Error('Şifreli yedekleme için en az 4 karakterlik bir parola belirleyin.');
  }
  const payload = await exportDatabasePayload(includeDemo, targetDb);
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 120000;
  const key = await deriveAesKey(password, salt, iterations);

  const encryptedBuffer = await crypto.subtle.encrypt(
    {name: 'AES-GCM', iv: iv.buffer as ArrayBuffer},
    key,
    plaintext
  );

  return {
    app: 'Sinif360',
    encrypted: true,
    algorithm: 'AES-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
    exportedAt: payload.exportedAt,
  };
}

export async function decryptBackupEnvelope(
  envelope: EncryptedBackupEnvelope,
  password: string
): Promise<Sinif360BackupPayload> {
  if (envelope.app !== 'Sinif360' || !envelope.encrypted) {
    throw new Error('Geçersiz Sınıf360 şifreli yedek dosyası.');
  }
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const key = await deriveAesKey(password, salt, envelope.iterations || 120000);

  try {
    const plainBuffer = await crypto.subtle.decrypt(
      {name: 'AES-GCM', iv: iv.buffer as ArrayBuffer},
      key,
      ciphertext.buffer as ArrayBuffer
    );
    const decoded = new TextDecoder().decode(plainBuffer);
    const parsed = JSON.parse(decoded) as Sinif360BackupPayload;
    if (parsed.app !== 'Sinif360' || typeof parsed.tables !== 'object') {
      throw new Error('Yedek içeriği doğrulanamadı.');
    }
    return parsed;
  } catch {
    throw new Error('Parola hatalı veya yedek dosyası bozulmuş.');
  }
}

export async function restoreDatabasePayload(
  payload: Sinif360BackupPayload,
  mode: 'replace' | 'merge' = 'replace',
  targetDb: Sinif360Database = db
): Promise<{restoredTables: number; restoredRecords: number}> {
  if (!payload || payload.app !== 'Sinif360' || !payload.tables) {
    throw new Error('Geçersiz Sınıf360 yedek formatı.');
  }

  let restoredTables = 0;
  let restoredRecords = 0;

  await targetDb.transaction('rw', targetDb.tables, async () => {
    for (const table of targetDb.tables) {
      const incoming = payload.tables[table.name];
      if (!Array.isArray(incoming)) continue;

      if (mode === 'replace') {
        await table.clear();
      }
      if (incoming.length > 0) {
        await table.bulkPut(incoming);
        restoredRecords += incoming.length;
      }
      restoredTables++;
    }
  });

  return {restoredTables, restoredRecords};
}

export async function hashPin(pin: string): Promise<string> {
  const bytes = new TextEncoder().encode(`sinif360_pin_v1:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return bytesToBase64(new Uint8Array(digest));
}

export function triggerDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
