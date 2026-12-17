#!/usr/bin/env node
/**
 * build-zip.mjs — stage this plugin into an uploadable store ZIP.
 *
 *     npm run package                      # → out/<id>-<version>.zip
 *
 * ## Origin
 *
 * Copied from `idaria-llm-mistral/scripts/build-zip.mjs`, which in turn was
 * adapted from `idaria-channel-teams/scripts/build-zip.mjs`, simplified for a
 * purely declarative model-provider manifest (no `appPackage/`, `assets/` or
 * `skills/`, no runtime provider code).
 *
 * ## Archive layout: FLAT, on purpose
 *
 * The archive root holds `manifest.yaml`, `package.json`, `README.md` and
 * `dist/` directly — no wrapping `<id>-<version>-package/` directory.
 * `package.json` is written without `devDependencies` and `scripts` (ADR 0405 §7).
 */

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const pkgRoot = process.cwd();

/** Everything the host needs at runtime. `node_modules` must never be in here. */
const REQUIRED_FILES = ['manifest.yaml', 'package.json'];
const REQUIRED_DIRS = ['dist'];
const OPTIONAL_FILES = ['README.md', 'README.de.md', 'LICENSE'];

/** The manifest's `lifecycle.entry`. Its absence means `tsc` did not finish. */
const REQUIRED_IN_DIST = ['plugin.js'];

const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8'));
if (!pkg.name || !pkg.version) {
  throw new Error('package.json: "name" and "version" are required');
}

// --- version drift guard ---------------------------------------------------
// The version lives in two files and the idaria Hub reads the MANIFEST, not
// package.json. When they disagree, the published artifact carries a
// different version than the repository believes it cut.
const manifestText = readFileSync(join(pkgRoot, 'manifest.yaml'), 'utf8');
const manifestVersion = manifestText.match(/^\s{2}version:\s*["']?([^"'\s]+)/m)?.[1];
if (!manifestVersion) {
  throw new Error('manifest.yaml: could not read identity.version');
}
if (manifestVersion !== pkg.version) {
  throw new Error(
    `version drift: package.json says ${pkg.version}, manifest.yaml says ${manifestVersion}. ` +
      'The idaria Hub reads the manifest — bump both.',
  );
}

// --- SDK version = compat.core floor (ADR 0405) ----------------------------
const sdkVersion = pkg.devDependencies?.['@idaria/plugin-api'];
if (!/^\d+\.\d+\.\d+$/.test(sdkVersion ?? '')) {
  throw new Error(`package.json: devDependencies["@idaria/plugin-api"] must be an exact x.y.z version, got ${JSON.stringify(sdkVersion)}`);
}
const coreRange = manifestText.match(/^compat:[ \t]*(?:#[^\r\n]*)?\r?\n(?:[ \t]*(?:#[^\r\n]*)?\r?\n|[ \t]+[^\r\n]*\r?\n)*?[ \t]+core:[ \t]*["']?([^"'\r\n]+)/m)?.[1];
if (coreRange === undefined) throw new Error('manifest.yaml: compat.core not found (expected a `core:` line inside the top-level `compat:` block)');
const floor = coreRange.match(/^>=\s*(\d+)\.(\d+)(?:\.(\d+))?(?:\s|$)/);
if (!floor) throw new Error(`manifest.yaml: compat.core must start with ">=x.y.z", got ${JSON.stringify(coreRange)}`);
const floorVersion = `${floor[1]}.${floor[2]}.${floor[3] ?? '0'}`;
if (floorVersion !== sdkVersion) {
  throw new Error(`SDK drift: the build uses @idaria/plugin-api ${sdkVersion}, but compat.core promises hosts from ${floorVersion}. Make them equal (ADR 0405 §8): raise both to use a newer API.`);
}

// --- clean build (idaria-plugin-starter#15) -------------------------------
// The ZIP must hold exactly what this run compiled. `tsc` never deletes
// output, and a leftover *.tsbuildinfo makes it skip files it believes are
// already emitted: the ZIP would miss a module (the plugin then fails to load
// on the host) or carry files of deleted sources. So every run empties dist/,
// drops the build-info files and runs the steps of `npm run build` before
// anything is staged; a type error stops it. The ZIP of this version goes
// first, so a failed run cannot leave the previous one looking current.
const BUILD_STEPS = ['node_modules/typescript/bin/tsc'];
for (const step of BUILD_STEPS) assertBuildStepInstalled(step);
rmSync(join(pkgRoot, 'out', `${pkg.name.replace(/^@/, '').replace(/\//g, '-')}-${pkg.version}.zip`), { force: true });
rmSync(join(pkgRoot, 'dist'), { recursive: true, force: true });
for (const file of readdirSync(pkgRoot)) {
  if (file.endsWith('.tsbuildinfo')) rmSync(join(pkgRoot, file), { force: true });
}
for (const step of BUILD_STEPS) runBuildStep(step);

// --- stage -------------------------------------------------------------
const safeName = pkg.name.replace(/^@/, '').replace(/\//g, '-');
const outDir = join(pkgRoot, 'out');
const stageDir = join(outDir, `${safeName}-${pkg.version}-stage`);
rmSync(stageDir, { recursive: true, force: true });
mkdirSync(stageDir, { recursive: true });

for (const rel of REQUIRED_FILES) {
  const src = join(pkgRoot, rel);
  if (!existsSync(src)) throw new Error(`missing required file: ${rel}`);
  cpSync(src, join(stageDir, rel));
  console.log(`  + ${rel}`);
}

// --- package.json for the ZIP: runtime fields only (ADR 0405 §7) ------------
// Nothing installs from a plugin ZIP; devDependencies and the repo's build/test
// scripts stay out of the artefact.
const { devDependencies: _dev, scripts: _scripts, ...runtimePkg } = pkg;
writeFileSync(join(stageDir, 'package.json'), `${JSON.stringify(runtimePkg, null, 2)}\n`);

for (const rel of REQUIRED_DIRS) {
  const src = join(pkgRoot, rel);
  if (!existsSync(src)) {
    const hint = rel === 'dist' ? ' — `tsc` emitted no dist/, check outDir/noEmit in tsconfig.json' : '';
    throw new Error(`missing required dir: ${rel}/${hint}`);
  }
  cpSync(src, join(stageDir, rel), { recursive: true });
  console.log(`  + ${rel}/`);
}

for (const rel of OPTIONAL_FILES) {
  const src = join(pkgRoot, rel);
  if (!existsSync(src)) continue;
  cpSync(src, join(stageDir, rel), { recursive: true });
  console.log(`  + ${rel}`);
}

for (const rel of REQUIRED_IN_DIST) {
  if (!existsSync(join(stageDir, 'dist', rel))) {
    throw new Error(`staged dist/ is missing ${rel} — the build artefact is incomplete`);
  }
}

// --- zip -----------------------------------------------------------------
const zipPath = join(outDir, `${safeName}-${pkg.version}.zip`);
rmSync(zipPath, { force: true });
createFlatZip({ zipPath, stageDir });

console.log(`✓ built ${zipPath} (${statSync(zipPath).size} bytes)`);

/**
 * Archive the CONTENTS of `stageDir` at the archive root, using whichever
 * zipper this machine has.
 */
function createFlatZip({ zipPath, stageDir }) {
  const EXCLUDES = ['*.DS_Store', 'node_modules/*', '*.tsbuildinfo'];
  const strategies = [
    {
      label: 'zip',
      cmd: 'zip',
      args: ['-r', '-q', zipPath, '.', ...EXCLUDES.flatMap((p) => ['-x', p])],
      opts: { cwd: stageDir, stdio: 'inherit' },
    },
    {
      label: '7z',
      cmd: '7z',
      args: ['a', '-tzip', '-bd', '-bso0', zipPath, '.'],
      opts: { cwd: stageDir, stdio: 'inherit' },
    },
    {
      label: 'Compress-Archive',
      cmd: process.platform === 'win32' ? 'powershell' : 'pwsh',
      args: [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `Compress-Archive -Path '${stageDir.replace(/'/g, "''")}/*' -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force`,
      ],
      opts: { stdio: 'inherit' },
    },
  ];

  const attempted = [];
  for (const s of strategies) {
    const res = spawnSync(s.cmd, s.args, s.opts);
    if (res.error?.code === 'ENOENT') {
      attempted.push(`${s.label} (not found)`);
      continue;
    }
    if (res.error) {
      attempted.push(`${s.label} (${res.error.message})`);
      continue;
    }
    if (res.status === 0 && existsSync(zipPath)) return;
    attempted.push(`${s.label} (exit ${res.status})`);
  }

  throw new Error(
    `could not create ${zipPath} — no working zip tool. Tried: ${attempted.join(', ')}. ` +
      'Install `zip`, install 7-Zip (`7z`), or ensure PowerShell (Compress-Archive) is available.',
  );
}

/** Checked before anything is deleted, so a missing `npm ci` costs nothing. */
function assertBuildStepInstalled(script) {
  if (!existsSync(join(pkgRoot, script))) {
    console.error(`✗ no ZIP built: ${script} not found — run \`npm ci\` first.`);
    process.exit(1);
  }
}

/**
 * Run one build step (a Node script, relative to the package root) with this
 * Node, without a shell. Exits instead of throwing: the step has printed its
 * own errors, a stack trace would only bury them.
 */
function runBuildStep(script) {
  const res = spawnSync(process.execPath, [join(pkgRoot, script)], { cwd: pkgRoot, stdio: 'inherit' });
  if (res.status !== 0) {
    const why = res.error?.message ?? (res.signal ? `signal ${res.signal}` : `exit ${res.status}`);
    console.error(`✗ no ZIP built: ${script} failed (${why}) — fix the errors above.`);
    process.exit(1);
  }
}
