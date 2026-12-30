const { test } = require('node:test');
const assert = require('node:assert/strict');
const { generateMfaSecret, generateTotp, verifyTotp } = require('../dist/security/totp');
const { config } = require('../dist/config');
const {
  MfaConfigurationError,
  decryptMfaSecret,
  encryptMfaSecret,
  isEncryptedMfaSecret,
} = require('../dist/security/mfaSecret');

test('MFA TOTP kodu üretilir ve doğrulanır', () => {
  const secret = generateMfaSecret();
  const now = Date.now();
  const code = generateTotp(secret, now);
  assert.match(code, /^\d{6}$/);
  assert.equal(verifyTotp(secret, code, now), true);
  assert.equal(verifyTotp(secret, '000000', now) && code !== '000000', false);
});

test('MFA secret AES-256-GCM ile şifrelenir ve düz metin kayıt geriye uyumlu okunur', () => {
  const previous = process.env.MFA_ENCRYPTION_KEY;
  try {
    process.env.MFA_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const secret = generateMfaSecret();
    const encrypted = encryptMfaSecret(secret);
    assert.equal(isEncryptedMfaSecret(encrypted), true);
    assert.notEqual(encrypted, secret);
    assert.equal(decryptMfaSecret(encrypted), secret);
    assert.equal(decryptMfaSecret(secret), secret);
    assert.throws(() => decryptMfaSecret(`${encrypted.slice(0, -2)}${encrypted.endsWith('AA') ? 'BB' : 'AA'}`), MfaConfigurationError);
  } finally {
    if (previous === undefined) delete process.env.MFA_ENCRYPTION_KEY;
    else process.env.MFA_ENCRYPTION_KEY = previous;
  }
});

test('MFA_ENCRYPTION_KEY yoksa şifreleme ve çözme fail-closed davranır', () => {
  const previousEnv = process.env.MFA_ENCRYPTION_KEY;
  const previousConfig = config.mfaEncryptionKey;
  try {
    delete process.env.MFA_ENCRYPTION_KEY;
    config.mfaEncryptionKey = undefined;
    assert.throws(() => encryptMfaSecret(generateMfaSecret()), MfaConfigurationError);
    assert.throws(() => decryptMfaSecret('JBSWY3DPEHPK3PXP'), MfaConfigurationError);
  } finally {
    if (previousEnv === undefined) delete process.env.MFA_ENCRYPTION_KEY;
    else process.env.MFA_ENCRYPTION_KEY = previousEnv;
    config.mfaEncryptionKey = previousConfig;
  }
});
