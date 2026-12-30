import crypto from 'crypto';
import { config } from '../config';
import { AppError } from '../shared/errors';

const ENVELOPE_VERSION = 'v1';

export class MfaConfigurationError extends AppError {
  constructor(message = 'MFA şifreleme yapılandırması eksik veya geçersiz') {
    super(500, message, 'MFA_CONFIGURATION_ERROR');
  }
}

function encryptionKey(): Buffer {
  const raw = (process.env.MFA_ENCRYPTION_KEY || config.mfaEncryptionKey || '').trim();
  if (!raw) throw new MfaConfigurationError('MFA şifreleme anahtarı yapılandırılmamış.');

  let key: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    key = Buffer.from(raw, 'hex');
  } else {
    try {
      key = Buffer.from(raw, 'base64');
    } catch {
      throw new MfaConfigurationError('MFA şifreleme anahtarı geçersiz.');
    }
  }
  if (key.length !== 32) throw new MfaConfigurationError('MFA şifreleme anahtarı geçersiz.');
  return key;
}

export function assertMfaEncryptionConfigured(): void {
  encryptionKey();
}

export function isEncryptedMfaSecret(value: string): boolean {
  return value.startsWith(`${ENVELOPE_VERSION}.`);
}

export function encryptMfaSecret(secret: string): string {
  const key = encryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [ENVELOPE_VERSION, iv.toString('base64'), tag.toString('base64'), encrypted.toString('base64')].join('.');
}

export function decryptMfaSecret(value: string): string {
  // Anahtar yoksa eski düz metin kayıtlar dahil fail-closed davranılır.
  const key = encryptionKey();
  if (!isEncryptedMfaSecret(value)) {
    // Eski sürümlerden kalan düz metin TOTP secret'larıyla geriye uyumluluk.
    if (/^[A-Z2-7]+=*$/i.test(value)) return value.toUpperCase();
    throw new MfaConfigurationError('MFA şifreleme verisi geçersiz.');
  }

  const parts = value.split('.');
  if (parts.length !== 4 || parts[0] !== ENVELOPE_VERSION) {
    throw new MfaConfigurationError('MFA şifreleme verisi geçersiz.');
  }

  try {
    const iv = Buffer.from(parts[1], 'base64');
    const tag = Buffer.from(parts[2], 'base64');
    const encrypted = Buffer.from(parts[3], 'base64');
    if (iv.length !== 12 || tag.length !== 16) throw new Error('Invalid envelope');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    throw new MfaConfigurationError('MFA şifreleme verisi çözülemedi.');
  }
}
