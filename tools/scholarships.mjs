#!/usr/bin/env node
// Encrypt / decrypt the password-protected scholarship table shown on /phd/.
//
// The plaintext table lives in private/scholarships.json, which is git-ignored and
// must never be committed (this repository is public). Only the encrypted file
// phd/scholarships.enc.json is published. The page decrypts it in the browser with
// the Web Crypto API: PBKDF2-SHA256 (600,000 iterations) -> AES-256-GCM.
//
// Usage (Node 18+, no dependencies):
//   node tools/scholarships.mjs encrypt    # private/scholarships.json -> phd/scholarships.enc.json
//   node tools/scholarships.mjs decrypt    # phd/scholarships.enc.json -> private/scholarships.json
//   node tools/scholarships.mjs decrypt --force   # overwrite an existing private/scholarships.json
//
// The password is read from the SCHOLARSHIP_PASSWORD environment variable if set,
// otherwise it is asked for on the terminal (input hidden).

import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PLAIN = join(ROOT, 'private', 'scholarships.json');
const ENC = join(ROOT, 'phd', 'scholarships.enc.json');
const ITERATIONS = 600000;
const { subtle } = globalThis.crypto;

const b64 = (buf) => Buffer.from(buf).toString('base64');
const unb64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));

async function deriveKey(password, salt, iterations) {
  const base = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.stdoutMuted = false;
    rl._writeToOutput = function (s) { if (!rl.stdoutMuted) rl.output.write(s); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
    rl.stdoutMuted = true;
  });
}

async function getPassword(confirm) {
  if (process.env.SCHOLARSHIP_PASSWORD) return process.env.SCHOLARSHIP_PASSWORD;
  const p1 = await ask('Password: ');
  if (confirm) {
    const p2 = await ask('Repeat password: ');
    if (p1 !== p2) throw new Error('Passwords do not match.');
  }
  return p1;
}

async function encrypt() {
  const text = await readFile(PLAIN, 'utf8');
  JSON.parse(text); // fail early on invalid JSON
  const password = await getPassword(true);
  if (password.length < 10) throw new Error('Use a password of at least 10 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITERATIONS);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
  const out = { v: 1, kdf: 'PBKDF2-SHA256', iter: ITERATIONS, cipher: 'AES-256-GCM', salt: b64(salt), iv: b64(iv), ct: b64(ct) };
  await writeFile(ENC, JSON.stringify(out, null, 2) + '\n', 'utf8');
  // Round-trip check
  const back = await decryptFile(password);
  if (back !== text) throw new Error('Round-trip check failed.');
  console.log(`Encrypted ${PLAIN} -> ${ENC}`);
}

async function decryptFile(password) {
  const enc = JSON.parse(await readFile(ENC, 'utf8'));
  const key = await deriveKey(password, unb64(enc.salt), enc.iter);
  try {
    const pt = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(enc.iv) }, key, unb64(enc.ct));
    return new TextDecoder().decode(pt);
  } catch {
    throw new Error('Wrong password (or the encrypted file is damaged).');
  }
}

async function decrypt(force) {
  const exists = await access(PLAIN).then(() => true, () => false);
  if (exists && !force) throw new Error(`${PLAIN} already exists. Use --force to overwrite it.`);
  const text = await decryptFile(await getPassword(false));
  await mkdir(dirname(PLAIN), { recursive: true });
  await writeFile(PLAIN, text, 'utf8');
  console.log(`Decrypted ${ENC} -> ${PLAIN}`);
}

const [cmd, flag] = process.argv.slice(2);
try {
  if (cmd === 'encrypt') await encrypt();
  else if (cmd === 'decrypt') await decrypt(flag === '--force');
  else {
    console.log('Usage: node tools/scholarships.mjs encrypt | decrypt [--force]');
    process.exitCode = 1;
  }
} catch (e) {
  console.error('Error:', e.message);
  process.exitCode = 1;
}
