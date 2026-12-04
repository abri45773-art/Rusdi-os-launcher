#!/usr/bin/env node
/**
 * Rusdi OS Launcher — Android project preparation.
 *
 * Dijalankan setelah `npx cap add android` (baik lokal maupun di CI) untuk:
 *  1. Menjadikan aplikasi ini launcher sungguhan (intent-filter HOME),
 *     supaya bisa dipilih sebagai launcher default seperti di README.
 *  2. Mengunci orientasi portrait dan mode fullscreen ala launcher.
 *  3. Menyamakan versi APK dengan versi di package.json.
 *
 * Skrip ini idempoten: aman dijalankan berulang kali.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const MANIFEST = join(ROOT, 'android/app/src/main/AndroidManifest.xml');
const GRADLE = join(ROOT, 'android/app/build.gradle');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

function fail(msg) {
  console.error(`\n❌ ${msg}\n`);
  process.exit(1);
}

if (!existsSync(MANIFEST)) fail('AndroidManifest.xml tidak ditemukan. Jalankan `npx cap add android` lebih dulu.');

/* ---------- 1. AndroidManifest ---------- */
let manifest = readFileSync(MANIFEST, 'utf8');

if (!manifest.includes('android.intent.category.HOME')) {
  const launcherCategory = '<category android:name="android.intent.category.LAUNCHER" />';
  if (!manifest.includes(launcherCategory)) {
    fail('Intent-filter LAUNCHER tidak ditemukan di AndroidManifest.xml.');
  }
  manifest = manifest.replace(
    launcherCategory,
    `${launcherCategory}
            <category android:name="android.intent.category.DEFAULT" />
            <category android:name="android.intent.category.HOME" />`
  );
  console.log('✓ Intent-filter HOME ditambahkan (launcher default).');
} else {
  console.log('• Intent-filter HOME sudah ada.');
}

if (!manifest.includes('android:screenOrientation="portrait"')) {
  manifest = manifest.replace(
    /(<activity\b[^>]*android:name="\.MainActivity")/,
    '$1\n            android:screenOrientation="portrait"'
  );
  console.log('✓ Orientasi portrait dikunci.');
}

if (!manifest.includes('android:windowSoftInputMode')) {
  manifest = manifest.replace(
    /(<activity\b[^>]*android:name="\.MainActivity")/,
    '$1\n            android:windowSoftInputMode="adjustResize"'
  );
}

writeFileSync(MANIFEST, manifest);

/* ---------- 2. Versi APK ---------- */
if (existsSync(GRADLE)) {
  const versionCode = 20000; // 2.0.0
  const versionName = pkg.version;
  let gradle = readFileSync(GRADLE, 'utf8');
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);
  writeFileSync(GRADLE, gradle);
  console.log(`✓ Versi aplikasi diset ke ${versionName} (code ${versionCode}).`);
} else {
  console.log('• build.gradle tidak ditemukan, versi dilewati.');
}

/* ---------- 3. Ringkasan ---------- */
const patched = readFileSync(MANIFEST, 'utf8');
const isLauncher = patched.includes('android.intent.category.HOME');
console.log(`✓ Siap dibangun sebagai ${isLauncher ? 'launcher Android' : 'aplikasi biasa'}.`);
