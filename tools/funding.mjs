#!/usr/bin/env node
// Encrypt / decrypt the password-protected funding file offered for download on /phd/.
//
// Keep the original file (e.g. an Excel workbook) in private/, which is git-ignored and
// must never be committed (this repository is public). Only the encrypted file
// phd/funding.enc.json is published. The page decrypts it in the browser with the
// Web Crypto API — PBKDF2-SHA256 (600,000 iterations) -> AES-256-GCM — and downloads it
// under its original file name.
//
// Usage (Node 18+, no dependencies):
//   node tools/funding.mjs encrypt private/Nagoya_University_PhD_Funding_2027.xlsx
//   node tools/funding.mjs decrypt            # restore the original file into private/
//   node tools/funding.mjs decrypt --force    # overwrite an existing file in private/
//
// The password is read from the FUNDING_PASSWORD environment variable if set,
// otherwise it is asked for on the terminal (input hidden). Using a new password
// in "encrypt" changes the password.

import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENC = join(ROOT, 'phd', 'funding.enc.json');
const PRIVATE = join(ROOT, 'private');
const ITERATIONS = 600000;
const MIME = {
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.csv': 'text/csv',
  '.zip': 'application/zip',
};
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
  return new Promise((resolvePromise) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.stdoutMuted = false;
    rl._writeToOutput = function (s) { if (!rl.stdoutMuted) rl.output.write(s); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write('\n'); resolvePromise(answer); });
    rl.stdoutMuted = true;
  });
}

async function getPassword(confirm) {
  if (process.env.FUNDING_PASSWORD) return process.env.FUNDING_PASSWORD;
  const p1 = await ask('Password: ');
  if (confirm) {
    const p2 = await ask('Repeat password: ');
    if (p1 !== p2) throw new Error('Passwords do not match.');
  }
  return p1;
}

async function decryptBytes(password) {
  const enc = JSON.parse(await readFile(ENC, 'utf8'));
  const key = await deriveKey(password, unb64(enc.salt), enc.iter);
  try {
    const pt = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(enc.iv) }, key, unb64(enc.ct));
    return { enc, bytes: new Uint8Array(pt) };
  } catch {
    throw new Error('Wrong password (or the encrypted file is damaged).');
  }
}

async function encrypt(file) {
  if (!file) throw new Error('Give the file to encrypt, e.g. node tools/funding.mjs encrypt private/Funding.xlsx');
  const path = resolve(file);
  const bytes = new Uint8Array(await readFile(path));
  const password = await getPassword(true);
  if (password.length < 10) throw new Error('Use a password of at least 10 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITERATIONS);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  const name = basename(path);
  const out = {
    v: 2, kdf: 'PBKDF2-SHA256', iter: ITERATIONS, cipher: 'AES-256-GCM',
    name, type: MIME[extname(name).toLowerCase()] || 'application/octet-stream', size: bytes.length,
    salt: b64(salt), iv: b64(iv), ct: b64(ct),
  };
  await writeFile(ENC, JSON.stringify(out, null, 2) + '\n', 'utf8');
  const back = await decryptBytes(password); // round-trip check
  if (Buffer.compare(Buffer.from(back.bytes), Buffer.from(bytes)) !== 0) throw new Error('Round-trip check failed.');
  console.log(`Encrypted ${name} (${bytes.length} bytes) -> ${ENC}`);
}

async function decrypt(force) {
  const { enc, bytes } = await decryptBytes(await getPassword(false));
  const out = join(PRIVATE, enc.name);
  const exists = await access(out).then(() => true, () => false);
  if (exists && !force) throw new Error(`${out} already exists. Use --force to overwrite it.`);
  await mkdir(PRIVATE, { recursive: true });
  await writeFile(out, bytes);
  console.log(`Decrypted ${ENC} -> ${out}`);
}

const [cmd, arg] = process.argv.slice(2);
try {
  if (cmd === 'encrypt') await encrypt(arg);
  else if (cmd === 'decrypt') await decrypt(arg === '--force');
  else {
    console.log('Usage: node tools/funding.mjs encrypt <file> | decrypt [--force]');
    process.exitCode = 1;
  }
} catch (e) {
  console.error('Error:', e.message);
  process.exitCode = 1;
}
