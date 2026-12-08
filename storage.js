const name = 'dartsPractice.history.v1';
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const bytes = length => crypto.getRandomValues(new Uint8Array(length));
const encode = data => btoa(Array.from(new Uint8Array(data), byte => String.fromCharCode(byte)).join(''));
const decode = data => Uint8Array.from(atob(data), character => character.charCodeAt(0));

export function readHistory() {
  const saved = localStorage.getItem(name);
  return saved === null ? { version: 1, results: [] } : JSON.parse(saved);
}

export async function deriveKey(passphrase, salt) {
  const secret = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600_000, hash: 'SHA-256' },
    secret, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

export async function protect(results, passphrase, previous) {
  const salt = bytes(16);
  const key = await deriveKey(passphrase, salt);
  const record = await saveHistory(results, key, previous, encode(salt));
  return { key, record };
}

export async function unlock(record, passphrase) {
  const key = await deriveKey(passphrase, decode(record.salt));
  const clear = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decode(record.iv) }, key, decode(record.ciphertext),
  );
  return { key, results: JSON.parse(decoder.decode(clear)) };
}

export async function saveHistory(results, key, previous, salt = previous.salt) {
  let record = { version: 1, results };
  if (key) {
    const iv = bytes(12);
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv }, key, encoder.encode(JSON.stringify(results)),
    );
    record = { version: 1, salt, iv: encode(iv), ciphertext: encode(ciphertext) };
  }
  if (JSON.stringify(readHistory()) !== JSON.stringify(previous)) {
    throw new Error('History changed in another tab. Reload to continue.');
  }
  localStorage.setItem(name, JSON.stringify(record));
  return record;
}
