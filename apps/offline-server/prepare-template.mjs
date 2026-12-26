#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APPS = path.resolve(HERE, '..');
const SOURCE = path.join(HERE, 'source');
const BUILT = path.join(SOURCE, 'windows', 'Doravo-School-Server-template.exe');
const ROOT = path.join(HERE, 'Doravo-School-Server-template.exe');
const DESTINATIONS = [
  ROOT,
  path.join(APPS, 'android', 'assets', 'Doravo-School-Server-template.exe'),
  path.join(APPS, 'windows', 'resources', 'Doravo-School-Server-template.exe'),
  path.join(APPS, 'kiosk', 'resources', 'Doravo-School-Server-template.exe'),
];
const EXPECTED = 'd09d0356d6f82db6af649d028a282be20c24770964fea9a963f63e883777c8ae';
const EXPECTED_SIZE = 39382016;
const mode = process.argv[2] || '--stage';
if (!['--build', '--stage', '--check'].includes(mode)) throw new Error('Usage: node apps/offline-server/prepare-template.mjs [--build|--stage|--check]');

function hash(file) {
  const digest = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(1024 * 1024);
  try { let n; while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) digest.update(buf.subarray(0, n)); }
  finally { fs.closeSync(fd); }
  return digest.digest('hex');
}
function verify(file) {
  if (!fs.existsSync(file)) throw new Error(`Missing ${path.relative(APPS, file)}. Run node apps/offline-server/prepare-template.mjs --build.`);
  const fd = fs.openSync(file, 'r'); const head = Buffer.alloc(2);
  try { fs.readSync(fd, head, 0, 2, 0); } finally { fs.closeSync(fd); }
  const size = fs.statSync(file).size, sha = hash(file);
  if (head.toString() !== 'MZ' || size !== EXPECTED_SIZE || sha !== EXPECTED) throw new Error(`Offline template checksum mismatch for ${file}: ${size} bytes, ${sha}. Expected ${EXPECTED}.`);
  return sha;
}
if (mode === '--build') {
  const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  const args = [path.join(SOURCE, 'launcher', 'build.py')];
  if (process.env.DORAVO_TEMPLATE_CACHE) args.push('--cache', process.env.DORAVO_TEMPLATE_CACHE);
  const child = spawnSync(python, args, { stdio: 'inherit', cwd: HERE });
  if (child.error) throw child.error;
  if (child.status !== 0) process.exit(child.status || 1);
  verify(BUILT);
  fs.copyFileSync(BUILT, ROOT);
}
if (mode !== '--check') {
  const source = mode === '--build' ? BUILT : fs.existsSync(ROOT) ? ROOT : BUILT;
  verify(source);
  for (const file of DESTINATIONS) {
    if (path.resolve(file) === path.resolve(source)) continue;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.existsSync(file) && hash(file) === EXPECTED) continue;
    fs.copyFileSync(source, file);
  }
}
for (const file of DESTINATIONS) verify(file);
console.log(`Offline template verified and staged (${EXPECTED_SIZE} bytes, SHA-256 ${EXPECTED}).`);
