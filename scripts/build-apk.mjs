#!/usr/bin/env node
/**
 * Build APK Rusdi OS Launcher tanpa Gradle / Android Studio.
 *
 * Alur:
 *   1. siapkan toolchain (lihat scripts/fetch-toolchain.mjs)
 *   2. aapt2 compile + link  → resource, manifest, assets
 *   3. javac                 → class Java (MainActivity)
 *   4. d8                    → classes.dex
 *   5. zip ulang             → resources.arsc tidak dikompres & selaras 4 byte
 *   6. apksigner             → APK siap pasang (v1 + v2 + v3)
 *
 * Keluaran: dist/Rusdi-os-launcher.apk
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync, mkdirSync, rmSync, cpSync, readFileSync, writeFileSync, readdirSync, statSync
} from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';

const ROOT = process.cwd();
const TOOLS = process.env.RUSDI_TOOLCHAIN_DIR || join(homedir(), '.cache', 'rusdi-os-toolchain');
const SHELL = join(ROOT, 'android-shell');
const WEB = join(ROOT, 'rusdi-jmk48');
const BUILD = join(ROOT, 'build');
const DIST = join(ROOT, 'dist');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

const JAVA = join(TOOLS, 'jre/bin/java');
const JAVAC = join(TOOLS, 'jre/bin/javac');
const AAPT2 = join(TOOLS, 'aapt2');
const ANDROID_JAR = join(TOOLS, 'android.jar');
const D8_JAR = join(TOOLS, 'd8.jar');
const APKSIGNER = join(TOOLS, 'apksigner.jar');
const KEYSTORE = join(TOOLS, 'debug.keystore');
const KEY_ALIAS = 'androiddebugkey';
const KEY_PASS = 'android';
const APK_NAME = 'Rusdi-os-launcher.apk';

const step = (msg) => console.log(`\n▶ ${msg}`);
const run = (cmd, args, opts = {}) => {
  const out = execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...opts });
  return out ? out.trim() : '';
};

function walk(dir, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

/** Nama file di dalam APK tidak boleh punya path absolut. */
function rel(p) {
  return relative(BUILD, p).split('\\').join('/');
}

/** Ambil teks dari file binary (untuk verifikasi cepat). */
function hasMagic(buf, str, start = 0) {
  const needle = Buffer.from(str, 'utf8');
  return buf.indexOf(needle, start) !== -1;
}

function versionCode(v) {
  const [a = 0, b = 0, c = 0] = String(v).split('.').map((n) => parseInt(n, 10) || 0);
  return a * 10000 + b * 100 + c;
}

function main() {
  if (!existsSync(TOOLS)) {
    console.log('Toolchain belum ada, menyiapkan...');
    execFileSync('node', [join(ROOT, 'scripts/fetch-toolchain.mjs')], { stdio: 'inherit' });
  }

  rmSync(BUILD, { recursive: true, force: true });
  mkdirSync(BUILD, { recursive: true });
  mkdirSync(DIST, { recursive: true });

  /* ---------- 1. Manifest & versi ---------- */
  step('Menyiapkan manifest');
  let manifest = readFileSync(join(SHELL, 'AndroidManifest.xml'), 'utf8');
  manifest = manifest
    .replace(/android:versionCode="[^"]*"/, `android:versionCode="${versionCode(pkg.version)}"`)
    .replace(/android:versionName="[^"]*"/, `android:versionName="${pkg.version}"`);
  const manifestPath = join(BUILD, 'AndroidManifest.xml');
  writeFileSync(manifestPath, manifest);
  console.log(`   versi ${pkg.version} (code ${versionCode(pkg.version)})`);

  /* ---------- 2. Aset web ---------- */
  step('Menyalin aset web launcher');
  const assetsDir = join(BUILD, 'assets', 'www');
  mkdirSync(dirname(assetsDir), { recursive: true });
  cpSync(WEB, assetsDir, { recursive: true });
  console.log(`   ${walk(assetsDir).length} file → assets/www`);

  /* ---------- 3. aapt2 ---------- */
  step('Kompilasi resource (aapt2)');
  const resZip = join(BUILD, 'res.zip');
  run(AAPT2, ['compile', '--dir', join(SHELL, 'res'), '-o', resZip]);

  step('Link resource + manifest (aapt2)');
  const baseApk = join(BUILD, 'base.apk');
  run(AAPT2, [
    'link',
    '-o', baseApk,
    '-I', ANDROID_JAR,
    '--manifest', manifestPath,
    '-R', resZip,
    '-A', join(BUILD, 'assets'),
    '--auto-add-overlay',
    '--java', join(BUILD, 'gen')
  ]);
  console.log('   base.apk dibuat');

  /* ---------- 4. Java → dex ---------- */
  step('Kompilasi Java (javac)');
  const classesDir = join(BUILD, 'classes');
  mkdirSync(classesDir, { recursive: true });
  const sources = walk(join(SHELL, 'src'));
  if (existsSync(join(BUILD, 'gen'))) sources.push(...walk(join(BUILD, 'gen')));
  run(JAVAC, [
    '-nowarn', '-encoding', 'UTF-8',
    '-source', '8', '-target', '8',
    '-classpath', ANDROID_JAR,
    '-d', classesDir,
    ...sources
  ]);
  console.log(`   ${sources.length} file sumber dikompilasi`);

  step('Dex (d8)');
  const dexDir = join(BUILD, 'dex');
  mkdirSync(dexDir, { recursive: true });
  run(JAVA, ['-cp', D8_JAR, 'com.android.tools.r8.D8', '--min-api', '23', '--lib', ANDROID_JAR, '--output', dexDir, ...walk(classesDir)]);
  console.log('   classes.dex dibuat');

  /* ---------- 5. Paket ulang APK ---------- */
  step('Menyusun APK');
  const staged = join(BUILD, 'staged');
  ioUnzip(baseApk, staged);
  cpSync(join(dexDir, 'classes.dex'), join(staged, 'classes.dex'));

  const unsigned = join(BUILD, 'app-unsigned.apk');
  rmSync(unsigned, { force: true });
  // resources.arsc harus STORED (tidak dikompres) dan data-nya mulai di offset
  // kelipatan 4 → zip local header 30 byte + nama 14 byte = 44 byte.
  run('zip', ['-X', '-0', unsigned, 'resources.arsc'], { cwd: staged });
  const rest = readdirSync(staged).filter((f) => f !== 'resources.arsc');
  for (const f of rest) {
    const isDir = statSync(join(staged, f)).isDirectory();
    run('zip', ['-X', '-9', '-r', unsigned, f], { cwd: staged, ...(isDir ? {} : {}) });
  }
  console.log('   APK belum ditandatangani siap');

  /* ---------- 6. Tanda tangan ---------- */
  step('Menandatangani APK (apksigner)');
  const finalApk = join(DIST, APK_NAME);
  rmSync(finalApk, { force: true });
  run(JAVA, [
    '-jar', APKSIGNER, 'sign',
    '--ks', KEYSTORE,
    '--ks-key-alias', KEY_ALIAS,
    '--ks-pass', `pass:${KEY_PASS}`,
    '--key-pass', `pass:${KEY_PASS}`,
    '--v1-signing-enabled', 'true',
    '--v2-signing-enabled', 'true',
    '--v3-signing-enabled', 'true',
    '--v4-signing-enabled', 'false',
    '--out', finalApk,
    unsigned
  ]);

  /* ---------- 7. Verifikasi ---------- */
  step('Verifikasi APK');
  const verify = run(JAVA, ['-jar', APKSIGNER, 'verify', '--verbose', finalApk]);
  const schemes = verify.split('\n').filter((l) => l.includes('scheme')).map((l) => l.trim());
  schemes.forEach((s) => console.log(`   ${s}`));

  const buf = readFileSync(finalApk);
  if (!hasMagic(buf, 'resources.arsc')) throw new Error('resources.arsc tidak ditemukan di APK');
  if (!hasMagic(buf, 'classes.dex')) throw new Error('classes.dex tidak ditemukan di APK');
  if (!hasMagic(buf, 'assets/www/index.html')) throw new Error('aset web tidak masuk ke APK');
  if (!hasMagic(buf, 'AndroidManifest.xml')) throw new Error('AndroidManifest.xml tidak ada');

  const align = localHeaderDataOffset(buf, 'resources.arsc');
  if (align === null) throw new Error('Tidak bisa membaca local header resources.arsc');
  if (align.offset % 4 !== 0) throw new Error(`resources.arsc tidak selaras 4 byte (offset ${align.offset})`);
  if (align.method !== 0) throw new Error('resources.arsc harus disimpan tanpa kompresi (STORED)');
  console.log(`   resources.arsc: STORED, offset ${align.offset} (selaras 4 byte ✓)`);

  const sha = createHash('sha256').update(buf).digest('hex');
  const size = (buf.length / 1048576).toFixed(2);
  writeFileSync(join(DIST, `${APK_NAME}.sha256`), `${sha}  ${APK_NAME}\n`);

  console.log(`\n✅ APK siap: dist/${APK_NAME}`);
  console.log(`   ukuran : ${size} MB`);
  console.log(`   sha256 : ${sha}\n`);
}

/** Cari local file header untuk sebuah entri dan kembalikan offset datanya. */
function localHeaderDataOffset(buf, name) {
  const sig = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
  let pos = 0;
  while (pos < buf.length - 4) {
    if (buf[pos] === 0x50 && buf[pos + 1] === 0x4b && buf[pos + 2] === 0x03 && buf[pos + 3] === 0x04) {
      const nameLen = buf.readUInt16LE(pos + 26);
      const extraLen = buf.readUInt16LE(pos + 28);
      const method = buf.readUInt16LE(pos + 8);
      const entryName = buf.slice(pos + 30, pos + 30 + nameLen).toString('utf8');
      if (entryName === name) {
        return { offset: pos + 30 + nameLen + extraLen, method, header: pos };
      }
      pos = pos + 30 + nameLen + extraLen;
    } else {
      pos++;
    }
  }
  return null;
}

/** Ekstrak zip memakai `unzip` sistem (tersedia di Linux & macOS). */
function ioUnzip(apk, dest) {
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  run('unzip', ['-q', '-o', apk, '-d', dest]);
}

try {
  main();
} catch (err) {
  console.error(`\n❌ Build APK gagal: ${err.message}\n`);
  process.exit(1);
}
