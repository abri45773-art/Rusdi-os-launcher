#!/usr/bin/env node
/**
 * Ambil toolchain build APK (tanpa Android Studio / Gradle).
 *
 * Semua komponen diunduh dari npm registry supaya build tetap jalan di mesin
 * yang tidak punya JDK atau Android SDK terpasang:
 *
 *   - JDK 17 (java, javac)        → paket npm `javajre-linux-64`
 *   - aapt2 (Linux x64)           → paket npm `aaptjs3`
 *   - android.jar, d8.jar,
 *     apksigner.jar, ecj, keystore → paket npm `@drxiaozhi/minapk`
 *
 * Hasilnya ditaruh di cache pengguna (~/.cache/rusdi-os-toolchain), bukan di repo.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, cpSync, chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const ROOT = process.cwd();
// Disimpan di luar repository supaya tidak ikut ter-commit (ukurannya besar).
export const TOOLCHAIN_DIR =
  process.env.RUSDI_TOOLCHAIN_DIR || join(homedir(), '.cache', 'rusdi-os-toolchain');
const OUT = TOOLCHAIN_DIR;
const CACHE = join(OUT, 'cache');
const STAMP = join(OUT, 'toolchain.json');
const VERSION = 1;

const PACKAGES = [
  {
    name: '@drxiaozhi/minapk',
    version: '0.5.1',
    files: {
      'package/tools/android.jar': 'android.jar',
      'package/tools/d8.jar': 'd8.jar',
      'package/tools/apksigner.jar': 'apksigner.jar',
      'package/tools/ecj-3.45.0.jar': 'ecj.jar',
      'package/tools/debug.keystore': 'debug.keystore'
    }
  },
  {
    name: 'aaptjs3',
    version: '2.0.2',
    files: { 'package/bin/x64/linux/aapt2': 'aapt2' }
  },
  { name: 'javajre-linux-64', version: '17.0.8', dir: { 'package/jre': 'jre' } }
];

function log(msg) { console.log(`[toolchain] ${msg}`); }

function alreadyReady() {
  if (!existsSync(STAMP)) return false;
  try {
    const stamp = JSON.parse(readFileSync(STAMP, 'utf8'));
    if (stamp.version !== VERSION) return false;
    return ['aapt2', 'android.jar', 'd8.jar', 'apksigner.jar', 'ecj.jar', 'debug.keystore', 'jre/bin/java', 'jre/bin/javac']
      .every((f) => existsSync(join(OUT, f)));
  } catch {
    return false;
  }
}

function pack(pkg) {
  mkdirSync(CACHE, { recursive: true });
  const spec = `${pkg.name}@${pkg.version}`;
  log(`mengunduh ${spec}`);
  const out = execFileSync('npm', ['pack', spec, '--silent', '--pack-destination', CACHE], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit']
  }).trim().split('\n').pop();
  const tarball = join(CACHE, out);
  if (!existsSync(tarball)) throw new Error(`Gagal mengunduh ${spec}`);
  return tarball;
}

function extract(tarball) {
  const dir = join(OUT, 'tmp');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  execFileSync('tar', ['-xzf', tarball, '-C', dir], { stdio: 'inherit' });
  return dir;
}

function main() {
  if (alreadyReady()) {
    log('toolchain sudah siap (lewati unduhan)');
    return;
  }
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  for (const pkg of PACKAGES) {
    const extracted = extract(pack(pkg));
    if (pkg.files) {
      for (const [from, to] of Object.entries(pkg.files)) {
        const src = join(extracted, from);
        if (!existsSync(src)) throw new Error(`File ${from} tidak ada di ${pkg.name}`);
        cpSync(src, join(OUT, to));
      }
    }
    if (pkg.dir) {
      for (const [from, to] of Object.entries(pkg.dir)) {
        cpSync(join(extracted, from), join(OUT, to), { recursive: true });
      }
    }
    rmSync(extracted, { recursive: true, force: true });
    log(`✓ ${pkg.name}`);
  }

  chmodSync(join(OUT, 'aapt2'), 0o755);
  chmodSync(join(OUT, 'jre/bin/java'), 0o755);
  chmodSync(join(OUT, 'jre/bin/javac'), 0o755);

  writeFileSync(STAMP, JSON.stringify({ version: VERSION, packages: PACKAGES.map((p) => `${p.name}@${p.version}`) }, null, 2));
  log(`toolchain siap di ${OUT}`);
}

try {
  main();
} catch (err) {
  console.error(`\n❌ Toolchain gagal disiapkan: ${err.message}\n`);
  process.exit(1);
}
