#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const TAR_BLOCK = 512;
const FIXED_MTIME = 1577836800;
const MAX_BUFFER = 4 * 1024 * 1024 * 1024;
const ZSTD_ARGS = ['-19', '--zstd=wlog=21', '-T0', '--rsyncable', '-q', '-c'];

export const MIN_CHUNK = 16 * 1024;
export const MAX_CHUNK = 256 * 1024;
export const BOUNDARY_MASK = 0xffff0000;

export const gearTable = () => {
  const table = new Uint32Array(256);
  let state = 2463534242;
  for (let index = 0; index < 256; index++) {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    table[index] = state;
  }
  return table;
};

export const chunkLengths = (buffer) => {
  const table = gearTable();
  const lengths = [];
  let start = 0;
  let hash = 0;
  for (let offset = 0; offset < buffer.length; offset++) {
    hash = ((hash << 1) + table[buffer[offset]]) >>> 0;
    const length = offset + 1 - start;
    if (
      (length >= MIN_CHUNK && (hash & BOUNDARY_MASK) === 0) ||
      length >= MAX_CHUNK
    ) {
      lengths.push(length);
      start = offset + 1;
      hash = 0;
    }
  }
  if (start < buffer.length) {
    lengths.push(buffer.length - start);
  }
  return lengths;
};

const sha256 = (data) => createHash('sha256').update(data).digest('hex');

export const buildBlockmap = (buffer) => {
  let offset = 0;
  const chunks = chunkLengths(buffer).map((length) => {
    const hash = sha256(buffer.subarray(offset, offset + length)).slice(0, 32);
    offset += length;
    return [length, hash];
  });
  return { version: 1, size: buffer.length, sha256: sha256(buffer), chunks };
};

const readAr = (buffer) => {
  if (buffer.toString('latin1', 0, 8) !== '!<arch>\n') {
    throw new Error('Not an ar archive');
  }
  const members = [];
  let offset = 8;
  while (offset < buffer.length) {
    const header = buffer.toString('latin1', offset, offset + 60);
    const name = header.slice(0, 16).trim().replace(/\/$/, '');
    const size = Number.parseInt(header.slice(48, 58).trim(), 10);
    const start = offset + 60;
    members.push({ name, data: buffer.subarray(start, start + size) });
    offset = start + size + (size % 2);
  }
  return members;
};

const writeAr = (members) => {
  const parts = [Buffer.from('!<arch>\n', 'latin1')];
  for (const { name, data } of members) {
    const header =
      name.padEnd(16) +
      String(FIXED_MTIME).padEnd(12) +
      '0'.padEnd(6) +
      '0'.padEnd(6) +
      '100644'.padEnd(8) +
      String(data.length).padEnd(10) +
      '`\n';
    parts.push(Buffer.from(header, 'latin1'), data);
    if (data.length % 2) {
      parts.push(Buffer.from('\n', 'latin1'));
    }
  }
  return Buffer.concat(parts);
};

const field = (block, start, length) =>
  block.toString('latin1', start, start + length).replace(/\0.*$/s, '');
const octal = (block, start, length) =>
  Number.parseInt(field(block, start, length).trim() || '0', 8);

const setMtime = (block) => {
  block.write(
    FIXED_MTIME.toString(8).padStart(11, '0') + '\0',
    136,
    12,
    'latin1',
  );
  block.fill(0x20, 148, 156);
  let sum = 0;
  for (const byte of block) {
    sum += byte;
  }
  block.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'latin1');
};

const paxPath = (data) =>
  /(?:^|\n)\d+ path=([^\n]*)\n/.exec(data.toString('utf8'))?.[1];

const readTarEntries = (buffer) => {
  const entries = [];
  let pending = [];
  let longName = null;
  let offset = 0;
  while (offset + TAR_BLOCK <= buffer.length) {
    const header = buffer.subarray(offset, offset + TAR_BLOCK);
    if (header.every((byte) => byte === 0)) {
      break;
    }
    const size = octal(header, 124, 12);
    const type = field(header, 156, 1) || '0';
    const end = offset + TAR_BLOCK + Math.ceil(size / TAR_BLOCK) * TAR_BLOCK;
    const blocks = [Buffer.from(buffer.subarray(offset, end))];
    const body = buffer.subarray(offset + TAR_BLOCK, offset + TAR_BLOCK + size);
    offset = end;
    if (type === 'L') {
      longName = field(body, 0, body.length);
    }
    if (type === 'x') {
      longName = paxPath(body) ?? longName;
    }
    if (type === 'L' || type === 'K' || type === 'x') {
      pending.push(...blocks);
      continue;
    }
    const prefix =
      field(header, 257, 6) === 'ustar' ? field(header, 345, 155) : '';
    const name =
      longName ??
      (prefix ? `${prefix}/${field(header, 0, 100)}` : field(header, 0, 100));
    entries.push({ name, type, blocks: [...pending, ...blocks] });
    pending = [];
    longName = null;
  }
  return entries;
};

const normalizeTar = (buffer) => {
  const entries = readTarEntries(buffer);
  if (entries.some((entry) => entry.type === '1')) {
    throw new Error('Hard links in data.tar would break when reordered');
  }
  entries.sort((left, right) =>
    left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
  );
  const archive = Buffer.concat([
    ...entries.flatMap((entry) => entry.blocks),
    Buffer.alloc(TAR_BLOCK * 2),
  ]);
  let offset = 0;
  while (offset + TAR_BLOCK <= archive.length) {
    const header = archive.subarray(offset, offset + TAR_BLOCK);
    if (header.every((byte) => byte === 0)) {
      break;
    }
    const size = octal(header, 124, 12);
    setMtime(header);
    offset += TAR_BLOCK + Math.ceil(size / TAR_BLOCK) * TAR_BLOCK;
  }
  return archive;
};

const decompress = (name, data) => {
  if (name.endsWith('.zst')) {
    return execFileSync('zstd', ['-dcq'], {
      input: data,
      maxBuffer: MAX_BUFFER,
    });
  }
  if (name.endsWith('.xz')) {
    return execFileSync('xz', ['-dc'], { input: data, maxBuffer: MAX_BUFFER });
  }
  if (name.endsWith('.gz')) {
    return execFileSync('gzip', ['-dc'], {
      input: data,
      maxBuffer: MAX_BUFFER,
    });
  }
  if (name === 'data.tar') {
    return data;
  }
  throw new Error(`Unsupported member ${name}`);
};

const prepare = (debPath) => {
  const members = readAr(readFileSync(debPath));
  const data = members.find((member) => member.name.startsWith('data.tar'));
  if (!data) {
    throw new Error(`${debPath} has no data.tar`);
  }
  const tar = normalizeTar(decompress(data.name, data.data));
  const compressed = execFileSync('zstd', ZSTD_ARGS, {
    input: tar,
    maxBuffer: MAX_BUFFER,
  });
  const repacked = writeAr(
    members.map((member) =>
      member === data ? { name: 'data.tar.zst', data: compressed } : member,
    ),
  );
  writeFileSync(debPath, repacked);
  const blockmap = buildBlockmap(repacked);
  writeFileSync(`${debPath}.blockmap`, JSON.stringify(blockmap));
  console.log(
    `${basename(debPath)}: ${repacked.length} bytes in ${blockmap.chunks.length} blocks`,
  );
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [debPath] = process.argv.slice(2);
  if (!debPath) {
    console.error('Usage: deb-differential.mjs <file.deb>');
    process.exit(2);
  }
  prepare(debPath);
}
