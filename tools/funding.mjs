#!/usr/bin/env node
// Encrypt / decrypt the password-protected files of /phd/.
//
//   phd/funding.enc.json  the Ph.D. scholarship guide (Excel), downloaded after the password
//   phd/postdoc.enc.json  the postdoc fellowship cards (an HTML fragment), shown after the password
//
// Keep the originals in private/, which is git-ignored and must never be committed
// (this repository is public). Only the encrypted files are published. The page decrypts
// them in the browser with the Web Crypto API — PBKDF2-SHA256 (600,000 iterations) ->
// AES-256-GCM.
//
// Usage (Node 18+, no dependencies):
//   node tools/funding.mjs encrypt private/Nagoya_University_PhD_Funding_2027.xlsx
//   node tools/funding.mjs encrypt private/postdoc-funding.html --to phd/postdoc.enc.json
//   node tools/funding.mjs decrypt                               # restore the Excel into private/
//   node tools/funding.mjs decrypt --from phd/postdoc.enc.json   # restore the postdoc fragment
//   add --force to overwrite an existing file in private/
//
// The password is read from the FUNDING_PASSWORD environment variable if set,
// otherwise it is asked for on the terminal (input hidden). Both files use the same
// password: when you change it, encrypt both again.

import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_ENC = join(ROOT, 'phd', 'funding.enc.json');
const PRIVATE = join(ROOT, 'private');
const ITERATIONS = 600000;
const MIME = {
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.csv': 'text/csv',
  '.zip': 'application/zip',
  '.html': 'text/html',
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

async function decryptBytes(password, ENC) {
  const enc = JSON.parse(await readFile(ENC, 'utf8'));
  const key = await deriveKey(password, unb64(enc.salt), enc.iter);
  try {
    const pt = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(enc.iv) }, key, unb64(enc.ct));
    return { enc, bytes: new Uint8Array(pt) };
  } catch {
    throw new Error('Wrong password (or the encrypted file is damaged).');
  }
}

async function encrypt(file, ENC) {
  if (!file) throw new Error('Give the file to encrypt, e.g. node tools/funding.mjs encrypt private/Funding.xlsx');
  const path = resolve(file);
  const bytes = new Uint8Array(await readFile(path));
  const password = await getPassword(true);
  if (password.length < 6) throw new Error('Use a password of at least 6 characters.');
  if (password.length < 10) console.warn('Warning: a password under 10 characters is easy to guess; the encrypted file is public.');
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
  const back = await decryptBytes(password, ENC); // round-trip check
  if (Buffer.compare(Buffer.from(back.bytes), Buffer.from(bytes)) !== 0) throw new Error('Round-trip check failed.');
  console.log(`Encrypted ${name} (${bytes.length} bytes) -> ${ENC}`);
}

async function decrypt(force, ENC) {
  const { enc, bytes } = await decryptBytes(await getPassword(false), ENC);
  const out = join(PRIVATE, enc.name);
  const exists = await access(out).then(() => true, () => false);
  if (exists && !force) throw new Error(`${out} already exists. Use --force to overwrite it.`);
  await mkdir(PRIVATE, { recursive: true });
  await writeFile(out, bytes);
  console.log(`Decrypted ${ENC} -> ${out}`);
}

const [cmd, ...rest] = process.argv.slice(2);
const flag = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };
const positional = rest.filter((a, i) => !a.startsWith('--') && !['--to', '--from'].includes(rest[i - 1]));
try {
  if (cmd === 'encrypt') await encrypt(positional[0], resolve(flag('--to') || DEFAULT_ENC));
  else if (cmd === 'decrypt') await decrypt(rest.includes('--force'), resolve(flag('--from') || DEFAULT_ENC));
  else {
    console.log('Usage: node tools/funding.mjs encrypt <file> [--to <enc.json>] | decrypt [--from <enc.json>] [--force]');
    process.exitCode = 1;
  }
} catch (e) {
  console.error('Error:', e.message);
  process.exitCode = 1;
}
