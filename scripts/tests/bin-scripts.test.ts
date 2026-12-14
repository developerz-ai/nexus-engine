// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Nexus Engine contributors
//
// scripts/tests/bin-scripts.test.ts — the repo gate entry points (bin/setup,
// bin/check, bin/dev) as black boxes. A fake $HOME holds stub cargo, bun,
// rustup and curl binaries that record their argv, and the PATH handed to the
// scripts omits every real tool: the only way a script can find one is the
// $HOME/.cargo/bin and $HOME/.bun/bin it puts on PATH itself. No network, no
// Rust toolchain, no node_modules.

import { describe, expect, it } from 'bun:test';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { REPO_ROOT } from './helpers';

const BIN_DIR = join(REPO_ROOT, 'bin');

// A PATH without cargo, bun or rustup in it. The scripts under test have to
// find those tools in the fake $HOME on their own.
const BARE_PATH = '/usr/bin:/bin';

// The JSON packages/nexus-cli prints (packages/nexus-cli/src/main.rs).
const NEXUS_CLI_JSON =
  '{"tool":"nexus","version":"0.1.0","status":"stub","spec":"docs/game-template/cli.md"}';

// stub cargo — records its argv, then behaves like cargo: a subcommand goes to
// the matching cargo-<sub> binary, and the one command bin/dev runs prints
// the nexus CLI stub.
const STUB_CARGO = `#!/bin/sh
if [ -n "$STUB_CARGO_FAIL" ] && [ "$*" = "$STUB_CARGO_FAIL" ]; then
  printf 'cargo %s\\n' "$*" >> "$STUB_LOG"
  exit 1
fi
if [ -n "$STUB_REPO" ] && [ "$PWD" != "$STUB_REPO" ]; then exit 90; fi
case "$1" in
  audit)
    printf 'cargo %s\\n' "$*" >> "$STUB_LOG"
    if [ ! -x "$HOME/.cargo/bin/cargo-audit" ]; then
      echo 'error: no such command: audit' >&2
      exit 101
    fi
    exec "$HOME/.cargo/bin/cargo-audit" ;;
  nextest | deny)
    sub="$1"
    shift
    exec "$HOME/.cargo/bin/cargo-$sub" "$@"
    ;;
esac
printf 'cargo %s\\n' "$*" >> "$STUB_LOG"
if [ "$*" = "run -p nexus-cli --" ]; then
  printf '%s\\n' '${NEXUS_CLI_JSON}'
fi
exit 0
`;

const STUB_NEXTTEST = `#!/bin/sh
printf 'cargo-nextest %s\\n' "$*" >> "$STUB_LOG"
printf 'cargo-nextest 0.9.85\\n'
exit 0
`;

const STUB_DENY = `#!/bin/sh
printf 'cargo-deny %s\\n' "$*" >> "$STUB_LOG"
printf 'cargo-deny 0.16.2\\n'
exit 0
`;

// Real `shellcheck --version` output: banner on line 1, number on line 2.
const STUB_SHELLCHECK = `#!/bin/sh
printf 'shellcheck %s\\n' "$*" >> "$STUB_LOG"
printf 'ShellCheck - shell script analysis tool\\nversion: 0.10.0\\n'
exit 0
`;

// stub shellcheck v0.9.0 — used to test version mismatch on PATH
const STUB_SHELLCHECK_OLD = `#!/bin/sh
printf 'shellcheck %s\\n' "$*" >> "$STUB_LOG"
printf 'ShellCheck - shell script analysis tool\\nversion: 0.9.0\\n'
exit 0
`;

// stub shellcheck with unparseable --version output — used to test that
// garbage banners are rejected and pinned version is installed instead
const STUB_SHELLCHECK_BAD = `#!/bin/sh
printf 'shellcheck %s\\n' "$*" >> "$STUB_LOG"
printf 'unparseable banner\\n'
exit 0
`;

const STUB_RUFF = `#!/bin/sh
printf 'ruff %s\\n' "$*" >> "$STUB_LOG"
printf 'ruff 0.14.10\\n'
exit 0
`;

const STUB_AUDIT = `#!/bin/sh
printf 'audit stub diagnostic\\n' >&2
exit "$STUB_AUDIT_STATUS"
`;

// Only fixture data is enumerated; the real repository/index is never queried.
const STUB_GIT = `#!/bin/bash
printf 'git %s\\n' "$*" >> "$STUB_LOG"
if [[ "$PWD" != "$STUB_REPO" || "$*" != 'ls-files -z -- crates/** packages/** scripts/** docs/** .github/**' ]]; then
  echo 'unexpected enumeration scope' >&2
  exit 90
fi
cat "$STUB_TRACKED"
if [[ "$STUB_GIT_STATUS" != 0 ]]; then echo 'fixture enumeration failed' >&2; fi
exit "$STUB_GIT_STATUS"
`;

const STUB_BUN = `#!/bin/sh
printf 'bun %s\\n' "$*" >> "$STUB_LOG"
if [ -n "$STUB_REPO" ] && [ "$PWD" != "$STUB_REPO/scripts" ]; then exit 90; fi
if [ "$*" = "$STUB_BUN_FAIL" ]; then exit 1; fi
case "$1" in
  --version) printf '1.4.4\\n' ;;
esac
exit 0
`;

// stub rustup — reports the pinned toolchain with both components installed,
// so bin/setup never reaches for the network.
const STUB_RUSTUP = `#!/bin/sh
printf 'rustup %s\\n' "$*" >> "$STUB_LOG"
case "$1" in
  toolchain)
    if [ "$2" = "list" ]; then
      printf '1.95-x86_64-unknown-linux-gnu (default)\\n'
    fi
    ;;
  component)
    if [ "$2" = "list" ]; then
      printf 'rustfmt-x86_64-unknown-linux-gnu (installed)\\n'
      printf 'clippy-x86_64-unknown-linux-gnu (installed)\\n'
    fi
    ;;
esac
exit 0
`;

// stub curl — every download fails, so bin/setup cannot reach the network.
const STUB_CURL = `#!/bin/sh
printf 'curl %s\\n' "$*" >> "$STUB_LOG"
exit 1
`;

// stub curl — serves a real tar.gz holding an executable named after the gate
// tool in the requested URL, so the prebuilt path runs end to end offline.
// Its checksum sidecar is available only when the fixture requests one.
const OK_CURL = `#!/bin/sh
printf 'curl %s\\n' "$*" >> "$STUB_LOG"
case "$*" in
  *sha256*)
    if [ "$STUB_CHECKSUM" != 1 ]; then exit 1; fi
    out=""
    prev=""
    for a in "$@"; do
      if [ "$prev" = "-o" ]; then out="$a"; fi
      prev="$a"
    done
    archive="$(find "$(dirname "$out")" -maxdepth 1 -type f -name '*.tar.*' -print -quit)"
    if [ -z "$archive" ]; then exit 1; fi
    if command -v sha256sum >/dev/null 2>&1; then
      sha256sum "$archive" > "$out"
    else
      shasum -a 256 "$archive" > "$out"
    fi
    exit 0
    ;;
esac
out=""
prev=""
for a in "$@"; do
  if [ "$prev" = "-o" ]; then out="$a"; fi
  prev="$a"
done
if [ -z "$out" ]; then exit 1; fi
name="\${out##*/}"
name="\${name%.tar.gz}"
name="\${name%%-[0-9]*}"
dir="$(dirname "$out")"
mkdir -p "$dir/pkg"
printf '#!/bin/sh\\nexit 0\\n' > "$dir/pkg/$name"
chmod 755 "$dir/pkg/$name"
tar czf "$out" -C "$dir" "pkg/$name"
rm -rf "$dir/pkg"
exit 0
`;

// stub curl for shellcheck: copies a prebuilt .tar.xz fixture into the
// requested output path. The fixture is created by the test with `tar cJf`
// (GNU tar detects xz), so a real xz-compressed archive is verified end to end
// offline. No checksum sidecar is served: koalaman publishes none.
const SHELLCHECK_CURL = `#!/bin/sh
printf 'curl %s\\n' "$*" >> "$STUB_LOG"
case "$*" in
  *sha256*) exit 1 ;;
esac
out=""
prev=""
for a in "$@"; do
  if [ "$prev" = "-o" ]; then out="$a"; fi
  prev="$a"
done
[ -n "$out" ] || exit 1
cp "$STUB_SHELLCHECK_ARCHIVE" "$out"
exit 0
`;

/** Build a real xz tar holding a shellcheck stub that reports $version. */
function makeShellcheckArchive(root: string, version: string): string {
  const stage = join(root, 'xz-stage');
  const archive = join(root, 'shellcheck-fixture.tar.xz');
  mkdirSync(stage, { recursive: true });
  writeFileSync(
    join(stage, 'shellcheck'),
    `#!/bin/sh\nprintf 'ShellCheck - shell script analysis tool\\nversion: ${version}\\n'\nexit 0\n`,
  );
  chmodSync(join(stage, 'shellcheck'), 0o755);
  const result = Bun.spawnSync(['tar', 'cJf', archive, '-C', stage, 'shellcheck']);
  if (result.exitCode !== 0) throw new Error(`tar cJf failed: ${result.stderr.toString()}`);
  return archive;
}

/** The sha256 of a file, as lowercase hex. */
function sha256File(path: string): string {
  return new Bun.CryptoHasher('sha256').update(readFileSync(path)).digest('hex');
}

/** Copy bin/setup plus a rewritten versions.toml into an isolated repo root. */
function setupRepoWithPins(sandbox: Sandbox, pins: string): string {
  const repo = join(sandbox.root, 'repo');
  mkdirSync(join(repo, 'bin'), { recursive: true });
  mkdirSync(join(repo, 'scripts', 'lib'), { recursive: true });
  const setup = join(repo, 'bin', 'setup');
  writeFileSync(setup, readFileSync(join(BIN_DIR, 'setup'), 'utf8'));
  chmodSync(setup, 0o755);
  writeFileSync(join(repo, 'scripts', 'lib', 'versions.toml'), pins);
  sandbox.env.SETUP_CWD = repo;
  sandbox.env.SETUP_SCRIPT = setup;
  return repo;
}

/** The real pins file, used as the baseline for negative cases. */
function realPins(): string {
  return readFileSync(join(REPO_ROOT, 'scripts', 'lib', 'versions.toml'), 'utf8');
}

/** Where bin/setup would install shellcheck in a sandbox. */
function installedShellcheck(sandbox: Sandbox): string {
  return join(sandbox.home, '.cargo', 'bin', 'shellcheck');
}

/** Install an uname stub so bin/setup resolves the requested OS and CPU. */
function stubUname(sandbox: Sandbox, os: 'linux' | 'darwin', cpu: string): void {
  // Search through PATH directories to find where to place the uname stub
  const pathDirs = (sandbox.env.PATH ?? '').split(':');
  let target = '';
  for (const dir of pathDirs) {
    const candidate = join(dir, 'uname');
    if (existsSync(candidate)) {
      target = candidate;
      break;
    }
    // If the directory exists, we can create the stub there
    if (existsSync(dir)) {
      target = candidate;
      break;
    }
  }
  if (!target) {
    // Fallback: create in first PATH directory
    const firstDir = pathDirs[0] ?? '/tmp';
    target = join(firstDir, 'uname');
  }
  if (existsSync(target)) unlinkSync(target);
  const osName = os === 'linux' ? 'Linux' : 'Darwin';
  writeStub(
    target,
    `#!/bin/sh\n[ "$1" = "-s" ] && printf '%s\\n' "${osName}" || printf '%s\\n' "${cpu}"\n`,
  );
  if (!existsSync(target)) {
    throw new Error(`stubUname: failed to create ${target}`);
  }
}

// stub install — always fails, the stand-in for a full disk or a read-only
// target directory. bin/setup must report the failure, never swallow it.
const FAIL_INSTALL = `#!/bin/sh
printf 'install %s\\n' "$*" >> "$STUB_LOG"
echo 'install: stub: no space left on device' >&2
exit 1
`;

interface Sandbox {
  root: string;
  home: string;
  log: string;
  env: Record<string, string>;
}

interface FixtureOptions {
  /** stub names to leave out of the fake $HOME ('cargo-nextest', 'bun', ...) */
  omit?: readonly string[];
  /** exact argv the cargo stub fails on, e.g. 'fmt --version' */
  cargoFail?: string;
  bunFail?: string;
  auditStatus?: number;
  gitStatus?: number;
  /** install a curl stub whose downloads always fail */
  failCurl?: boolean;
  /** install a curl stub that serves a real archive for the requested tool */
  okCurl?: boolean;
  /** make the archive-serving curl stub publish a matching checksum sidecar */
  checksum?: boolean;
  /** install an `install` stub that always fails — a full disk */
  failInstall?: boolean;
  /** serve a real .tar.xz shellcheck archive with a configurable payload digest */
  shellcheckCurl?: { digest: string; version?: string };
  /** hide any system shellcheck: a fresh setup box has none on PATH */
  noShellcheckPath?: boolean;
  /** run bin/setup from a copied repo root, so versions.toml can be rewritten */
  setupRepo?: string;
}

interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

function writeStub(path: string, body: string): void {
  writeFileSync(path, body);
  chmodSync(path, 0o755);
}

/** A fake $HOME plus a PATH without any tool in it — the shared fixture. */
function sharedContext(options: FixtureOptions = {}): Sandbox {
  const root = mkdtempSync(join(tmpdir(), 'nexus-bin-'));
  const home = join(root, 'home');
  const cargoBin = join(home, '.cargo', 'bin');
  const bunBin = join(home, '.bun', 'bin');
  mkdirSync(cargoBin, { recursive: true });
  mkdirSync(bunBin, { recursive: true });
  const log = join(root, 'stub.log');
  writeFileSync(log, '');
  writeFileSync(join(root, 'tracked'), '');

  const omit = options.omit ?? [];
  if (!omit.includes('cargo')) writeStub(join(cargoBin, 'cargo'), STUB_CARGO);
  if (!omit.includes('rustup')) writeStub(join(cargoBin, 'rustup'), STUB_RUSTUP);
  if (!omit.includes('cargo-nextest')) {
    writeStub(join(cargoBin, 'cargo-nextest'), STUB_NEXTTEST);
  }
  if (!omit.includes('cargo-deny')) writeStub(join(cargoBin, 'cargo-deny'), STUB_DENY);
  if (!omit.includes('cargo-audit')) writeStub(join(cargoBin, 'cargo-audit'), STUB_AUDIT);
  if (!omit.includes('shellcheck')) writeStub(join(cargoBin, 'shellcheck'), STUB_SHELLCHECK);
  if (!omit.includes('ruff')) writeStub(join(cargoBin, 'ruff'), STUB_RUFF);
  writeStub(join(cargoBin, 'git'), STUB_GIT);
  if (!omit.includes('bun')) writeStub(join(bunBin, 'bun'), STUB_BUN);
  if (options.failCurl) writeStub(join(cargoBin, 'curl'), STUB_CURL);
  if (options.okCurl) writeStub(join(cargoBin, 'curl'), OK_CURL);
  if (options.failInstall) writeStub(join(cargoBin, 'install'), FAIL_INSTALL);

  const env: Record<string, string> = {
    ...(process.env as Record<string, string>),
    HOME: home,
    PATH: BARE_PATH,
    STUB_LOG: log,
    STUB_CARGO_FAIL: options.cargoFail ?? '',
    STUB_BUN_FAIL: options.bunFail ?? '',
    STUB_AUDIT_STATUS: String(options.auditStatus ?? 0),
    STUB_GIT_STATUS: String(options.gitStatus ?? 0),
    STUB_CHECKSUM: options.checksum ? '1' : '0',
    STUB_REPO: '',
    STUB_TRACKED: join(root, 'tracked'),
    STUB_SHELLCHECK_ARCHIVE: options.shellcheckCurl
      ? makeShellcheckArchive(root, options.shellcheckCurl.version ?? '0.10.0')
      : '',
  };

  if (options.shellcheckCurl) {
    writeStub(join(cargoBin, 'curl'), SHELLCHECK_CURL);
  }

  if (options.noShellcheckPath) {
    // Rebuild the whole PATH in a private directory, symlinking every utility
    // bin/setup needs except shellcheck. A fresh CI box has no system
    // shellcheck; this box does, so the simulation has to remove it. Keeping
    // BARE_PATH here would leave /usr/bin and /bin searchable, and a system
    // shellcheck there would let the PATH fast path bypass provisioning.
    const pathDir = join(root, 'bare-path');
    mkdirSync(pathDir, { recursive: true });
    for (const tool of [
      'sh',
      'bash',
      'awk',
      'basename',
      'cat',
      'cp',
      'dirname',
      'find',
      'grep',
      'head',
      'install',
      'mkdir',
      'mktemp',
      'rm',
      'sed',
      'sha256sum',
      'shasum',
      'tar',
      'tr',
      'uname',
      'unzip',
      'xz',
    ]) {
      for (const base of ['/usr/bin', '/bin']) {
        const source = join(base, tool);
        if (existsSync(source)) {
          symlinkSync(source, join(pathDir, tool));
          break;
        }
      }
    }
    // The private directory is the entire PATH: every needed utility was
    // symlinked above, and shellcheck is deliberately absent.
    env.PATH = pathDir;
  }

  return { root, home, log, env };
}

/** Run one of the repo's bin/ scripts against the sandbox. */
async function runScript(name: string, sandbox: Sandbox): Promise<RunResult> {
  const script = name === 'check' ? join(sandbox.root, 'repo', 'bin', name) : join(BIN_DIR, name);
  const target = sandbox.env.SETUP_SCRIPT ?? script;
  if (name === 'check') {
    sandbox.env.STUB_REPO = join(sandbox.root, 'repo');
    sandbox.env.SETUP_CWD = join(sandbox.root, 'repo');
    mkdirSync(dirname(script), { recursive: true });
    mkdirSync(join(sandbox.env.STUB_REPO, 'scripts'), { recursive: true });
    writeStub(script, readFileSync(join(BIN_DIR, name), 'utf8'));
  }
  const proc = Bun.spawn({
    cmd: [target],
    cwd: sandbox.env.SETUP_CWD ?? REPO_ROOT,
    env: sandbox.env,
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { exitCode, stdout, stderr };
}

/** Every stubbed call, in the order the script made them. */
function calls(sandbox: Sandbox): string[] {
  return readFileSync(sandbox.log, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

const HARD_CALLS = [
  'cargo fmt --all -- --check',
  'cargo clippy --workspace --all-targets -- -D warnings',
  'cargo check --workspace --all-targets',
  'cargo-nextest run --workspace --profile ci',
  'cargo-deny check',
  'bun test',
  'bun x biome check .',
];
const ROOTS = ['crates', 'packages', 'scripts', 'docs', '.github'];

function scanFiles(sandbox: Sandbox, files: Record<string, string>): void {
  for (const [name, content] of Object.entries(files)) {
    const path = join(sandbox.root, 'repo', name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  const tracked = sandbox.env.STUB_TRACKED ?? join(sandbox.root, 'tracked');
  writeFileSync(tracked, Object.keys(files).join('\0') + '\0');
}

describe('bin scripts', () => {
  it('bin/check finds the gate tools in $HOME and runs the whole gate list', async () => {
    const sandbox = sharedContext();
    try {
      const r = await runScript('check', sandbox);
      expect(r.exitCode).toBe(0);
      const probes = ['cargo fmt --version', 'cargo clippy --version'];
      expect(calls(sandbox).filter((call) => !probes.includes(call))).toEqual([
        ...HARD_CALLS,
        'git ls-files -z -- crates/** packages/** scripts/** docs/** .github/**',
        'cargo audit',
      ]);
      expect(r.stdout).toContain('SPDX headers OK');
      expect(r.stderr).toContain('audit stub diagnostic');
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/check command and scope expectations match CI', () => {
    const ci = readFileSync(join(REPO_ROOT, '.github/workflows/ci.yml'), 'utf8');
    for (const call of HARD_CALLS) {
      const command = call
        .replace('cargo-nextest ', 'cargo nextest ')
        .replace('cargo-deny ', 'cargo deny ');
      expect(ci).toContain(`run: ${command}`);
    }
    expect(ci).toContain('working-directory: scripts\n        run: bun test');
    expect(ci).toContain('working-directory: scripts\n        run: bun x biome check .');
    expect(ci).toContain('run: cargo audit');
    expect(ci).toMatch(/rust-audit:[\s\S]*?continue-on-error: true/);
    expect(ci).toContain(
      "git ls-files -z -- 'crates/**' 'packages/**' 'scripts/**' 'docs/**' '.github/**'",
    );
  });

  for (const [index, call] of HARD_CALLS.entries()) {
    it(`bin/check fails fast on ${call}, never reaching advisory success`, async () => {
      const command = call
        .replace('cargo-nextest ', 'cargo nextest ')
        .replace('cargo-deny ', 'cargo deny ');
      const sandbox = sharedContext(
        command.startsWith('cargo ')
          ? { cargoFail: command.slice(6) }
          : { bunFail: command.slice(4) },
      );
      try {
        const r = await runScript('check', sandbox);
        expect(r.exitCode).toBe(1);
        // cargo records a failing subcommand before dispatching to its stub.
        expect(calls(sandbox).slice(2)).toEqual([...HARD_CALLS.slice(0, index), command]);
      } finally {
        rmSync(sandbox.root, { recursive: true, force: true });
      }
    });
  }

  for (const unavailable of [false, true]) {
    it(`bin/check reports ${unavailable ? 'unavailable' : 'failing'} audit without blocking`, async () => {
      const sandbox = sharedContext(unavailable ? { omit: ['cargo-audit'] } : { auditStatus: 17 });
      try {
        const r = await runScript('check', sandbox);
        expect(r.exitCode).toBe(0);
        expect(calls(sandbox)).toContain('cargo audit');
        expect(r.stderr).toContain(
          unavailable ? 'no such command: audit' : 'audit stub diagnostic',
        );
        expect(r.stderr).toContain('advisory');
        expect(r.stderr).toContain(unavailable ? '101' : '17');
      } finally {
        rmSync(sandbox.root, { recursive: true, force: true });
      }
    });
  }

  for (const root of ROOTS) {
    it(`bin/check rejects missing SPDX under ${root}, including spaces`, async () => {
      const sandbox = sharedContext();
      const name = `${root}/nested/missing header.txt`;
      try {
        scanFiles(sandbox, { [name]: 'no header\n' });
        const r = await runScript('check', sandbox);
        expect(r.exitCode).toBe(1);
        expect(r.stderr).toContain(name);
        expect(calls(sandbox)).not.toContain('cargo audit');
      } finally {
        rmSync(sandbox.root, { recursive: true, force: true });
      }
    });
  }

  for (const line of [15, 16]) {
    it(`bin/check ${line === 15 ? 'accepts' : 'rejects'} SPDX on line ${line}`, async () => {
      const sandbox = sharedContext();
      try {
        scanFiles(sandbox, {
          'docs/header with spaces\nand newline.md': `${'line\n'.repeat(line - 1)}SPDX-License-Identifier: MIT\n`,
        });
        const r = await runScript('check', sandbox);
        expect(r.exitCode).toBe(line === 15 ? 0 : 1);
        expect(r.stdout.includes('SPDX headers OK')).toBe(line === 15);
      } finally {
        rmSync(sandbox.root, { recursive: true, force: true });
      }
    });
  }

  it('bin/check accepts markers without tightening CI policy, even with long lines', async () => {
    const sandbox = sharedContext();
    try {
      scanFiles(sandbox, {
        'docs/long.md': `SPDX-License-Identifier: Apache-2.0\n${'x'.repeat(100_000)}\n`,
      });
      const r = await runScript('check', sandbox);
      expect(r.exitCode).toBe(0);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/check applies all CI exemptions across all five roots', async () => {
    const sandbox = sharedContext();
    const exempt = [
      ...[
        'lock',
        'png',
        'jpg',
        'jpeg',
        'webp',
        'ico',
        'gif',
        'svg',
        'wasm',
        'bin',
        'json',
        'snap',
      ].map((ext) => `fixture.${ext}`),
      'bun.lock',
      'Cargo.lock',
      'package-lock.json',
      'node_modules/nested/file.ts',
      'target/nested/file.rs',
      '.git/nested/file',
      'snapshots/file.txt',
      '.placeholder',
      '.keep',
      '.nvmrc',
      '.bun-version',
    ];
    try {
      const files = Object.fromEntries(
        ROOTS.flatMap((root) => exempt.map((name) => [`${root}/${name}`, 'no header\n'])),
      );
      scanFiles(sandbox, files);
      const r = await runScript('check', sandbox);
      expect(r.exitCode).toBe(0);
      expect(r.stdout).toContain('SPDX headers OK');
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  for (const partial of [false, true]) {
    it(`bin/check propagates enumeration failure (${partial ? 'partial output' : 'empty output'})`, async () => {
      const sandbox = sharedContext({ gitStatus: 42 });
      try {
        if (partial) scanFiles(sandbox, { 'docs/valid.md': 'SPDX-License-Identifier: MIT\n' });
        const r = await runScript('check', sandbox);
        expect(r.exitCode).toBe(42);
        expect(r.stderr).toContain('fixture enumeration failed');
        expect(r.stdout).not.toContain('SPDX headers OK');
        expect(calls(sandbox)).not.toContain('cargo audit');
      } finally {
        rmSync(sandbox.root, { recursive: true, force: true });
      }
    });
  }

  it('bin/check exits 69 with a setup hint when a gate tool is missing', async () => {
    const sandbox = sharedContext({ omit: ['cargo-nextest'] });
    try {
      const r = await runScript('check', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain('cargo-nextest');
      expect(r.stderr).toContain('run ./bin/setup');
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/check exits 69 when the rustfmt component is missing', async () => {
    const sandbox = sharedContext({ cargoFail: 'fmt --version' });
    try {
      const r = await runScript('check', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain('rustfmt');
      expect(r.stderr).toContain('run ./bin/setup');
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/check exits 69 when the clippy component is missing', async () => {
    const sandbox = sharedContext({ cargoFail: 'clippy --version' });
    try {
      const r = await runScript('check', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain('clippy');
      expect(r.stderr).toContain('run ./bin/setup');
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/dev finds cargo in $HOME/.cargo/bin and prints the nexus CLI stub', async () => {
    const sandbox = sharedContext();
    try {
      const r = await runScript('dev', sandbox);
      expect(r.exitCode).toBe(0);
      expect(calls(sandbox)).toContain('cargo run -p nexus-cli --');
      const cli = JSON.parse(r.stdout.trim()) as { tool?: string; status?: string };
      expect(cli.tool).toBe('nexus');
      expect(cli.status).toBe('stub');
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup skips gate tools that are already installed and exits 0', async () => {
    const sandbox = sharedContext();
    try {
      const first = await runScript('setup', sandbox);
      expect(first.exitCode).toBe(0);
      expect(first.stderr).toContain('cargo-nextest already installed');
      expect(first.stderr).toContain('cargo-deny already installed');
      const second = await runScript('setup', sandbox);
      expect(second.exitCode).toBe(0);
      expect(second.stderr).toContain('cargo-nextest already installed');
      expect(second.stderr).toContain('cargo-deny already installed');
      const seen = calls(sandbox);
      expect(seen.some((call) => call.startsWith('cargo install'))).toBe(false);
      expect(seen.some((call) => call.startsWith('curl '))).toBe(false);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup continues when optional ruff cannot be provisioned', async () => {
    const sandbox = sharedContext({ omit: ['ruff'], failCurl: true });
    try {
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(0);
      expect(r.stderr).toContain(
        'ruff is unavailable; install it to use scripts/check --only ruff',
      );
      expect(calls(sandbox)).toContain('bun install --frozen-lockfile');
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup exits 69 when a prebuilt gate tool cannot be downloaded', async () => {
    const sandbox = sharedContext({
      omit: ['cargo-nextest', 'cargo-deny'],
      failCurl: true,
    });
    try {
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain('cargo-nextest');
      expect(r.stderr).toContain('0.9.85');
      expect(r.stderr).toContain('github.com/nextest-rs/nextest');
      expect(calls(sandbox).some((call) => call.startsWith('cargo install'))).toBe(false);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup exits 69 when writing a downloaded gate tool fails', async () => {
    const sandbox = sharedContext({
      omit: ['cargo-nextest', 'cargo-deny'],
      okCurl: true,
      checksum: true,
      failInstall: true,
    });
    try {
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain('could not write');
      expect(r.stderr).toContain('could not install cargo-nextest');
      expect(r.stderr).not.toContain('installed cargo-nextest');
      expect(calls(sandbox).some((call) => call.startsWith('install '))).toBe(true);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup refuses a downloaded gate tool without a checksum', async () => {
    const sandbox = sharedContext({
      omit: ['cargo-nextest', 'cargo-deny'],
      okCurl: true,
    });
    try {
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain('no checksum available for cargo-nextest');
      expect(r.stderr).not.toContain('installed cargo-nextest');
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup exits 69 when copying a PATH tool next to the cargo shims fails', async () => {
    const sandbox = sharedContext({ omit: ['cargo-nextest'], failInstall: true });
    try {
      // A plain (non-symlink) cargo-nextest elsewhere on PATH sends
      // ensure_gate_tool down its copy branch — with the failing install
      // stub as the disk that cannot take the copy.
      writeStub(join(sandbox.home, '.bun', 'bin', 'cargo-nextest'), STUB_NEXTTEST);
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain('already on PATH');
      expect(r.stderr).toContain('could not write');
      expect(r.stderr).not.toContain('installed cargo-nextest');
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup never builds a gate tool from source and never calls mise', () => {
    const source = readFileSync(join(BIN_DIR, 'setup'), 'utf8');
    expect(source).not.toMatch(/cargo install/);
    expect(source).not.toMatch(/\bmise\b/);
    expect(source).not.toMatch(/naga/);
  });

  // ── ShellCheck: pinned SHA-256 verification in place of release sidecars ──
  // A well-formed but wrong pin passes setup's shape checks and the fixture
  // tests above, yet breaks provisioning on a fresh box. These are the real
  // SHA-256 digests of koalaman/shellcheck v0.10.0's four release archives.
  const REAL_SHELLCHECK_V0_10_0_SHA256 = {
    shellcheck_sha256_linux_x86_64:
      '6c881ab0698e4e6ea235245f22832860544f17ba386442fe7e9d629f8cbedf87',
    shellcheck_sha256_linux_aarch64:
      '324a7e89de8fa2aed0d0c28f3dab59cf84c6d74264022c00c22af665ed1a09bb',
    shellcheck_sha256_darwin_x86_64:
      'ef27684f23279d112d8ad84e0823642e43f838993bbb8c0963db9b58a90464c2',
    shellcheck_sha256_darwin_aarch64:
      'bbd2f14826328eee7679da7221f2bc3afb011f6a928b848c80c321f6046ddf81',
  } as const;

  it('scripts/lib/versions.toml pins the real ShellCheck v0.10.0 archive digests', () => {
    // bin/setup resolves these keys from the [bash] table, so scope the
    // assertion there too: a same-named key in another table is irrelevant.
    const pins = realPins();
    const bashTable =
      pins.match(/\[bash\][ \t]*\n([\s\S]*?)(?=\n\[[A-Za-z0-9_.-]+\]|$)/)?.[1] ?? '';
    expect(bashTable, 'versions.toml must contain a [bash] table').not.toBe('');
    for (const [key, digest] of Object.entries(REAL_SHELLCHECK_V0_10_0_SHA256)) {
      // Count every assignment, not only well-formed ones: a second bad entry
      // is still a duplicate and must fail this check too.
      const assignments = bashTable.match(new RegExp(`^[ \t]*${key}[ \t]*=.*$`, 'gm'));
      expect(assignments?.length, `${key} must be assigned exactly once`).toBe(1);
      const pin = bashTable.match(
        new RegExp(`^[ \t]*${key}[ \t]*=[ \t]*"([0-9a-f]{64})"[ \t]*(?:#.*)?$`, 'm'),
      );
      expect(pin, `${key} must be one lowercase 64-hex digest`).not.toBeNull();
      expect(pin?.[1], `${key} must match the upstream v0.10.0 archive`).toBe(digest);
    }
  });

  // Every case below omits the preinstalled shellcheck stub, so setup must
  // provision it from the archive. curl serves a real .tar.xz and no checksum
  // sidecar, exactly like koalaman/shellcheck v0.10.0.
  it('bin/setup verifies and installs pinned ShellCheck v0.10.0 on every release platform', async () => {
    const pins = realPins();
    for (const [os, cpu] of [
      ['linux', 'x86_64'],
      ['linux', 'aarch64'],
      ['darwin', 'x86_64'],
      ['darwin', 'aarch64'],
    ] as const) {
      const sandbox = sharedContext({
        omit: ['shellcheck'],
        noShellcheckPath: true,
        shellcheckCurl: { digest: 'unused', version: `0.10.0-${os}-${cpu}` },
      });
      try {
        // A fresh checkout has no system shellcheck. Assert the fixture really
        // removed it, so the PATH fast path cannot mask a provisioning failure.
        const discovery = Bun.spawnSync({
          cmd: ['sh', '-c', 'command -v shellcheck'],
          env: sandbox.env,
          stdout: 'pipe',
          stderr: 'pipe',
        });
        expect(discovery.exitCode).not.toBe(0);
        expect(discovery.stdout.toString().trim()).toBe('');

        // The digest of the exact bytes curl serves is the trusted pin for
        // this fixture; the checked-in Pins file is separately shape-checked.
        const digest = sha256File(sandbox.env.STUB_SHELLCHECK_ARCHIVE ?? '');
        expect(digest).toMatch(/^[0-9a-f]{64}$/);
        const pinKey = `shellcheck_sha256_${os}_${cpu}`;
        expect(pins).toMatch(new RegExp(`^${pinKey}\\s*=\\s*"[0-9a-f]{64}"`, 'm'));
        setupRepoWithPins(sandbox, `[bash]\nshellcheck = "0.10.0"\n${pinKey} = "${digest}"\n`);
        stubUname(sandbox, os, cpu);
        const r = await runScript('setup', sandbox);
        expect(r.exitCode).toBe(0);
        expect(r.stderr).toContain('installed shellcheck 0.10.0');
        // No sidecar exists; the archive is fetched from the exact koalaman URL.
        const url =
          'https://github.com/koalaman/shellcheck/releases/download/v0.10.0/' +
          `shellcheck-v0.10.0.${os}.${cpu}.tar.xz`;
        expect(calls(sandbox).some((call) => call.endsWith(` ${url}`))).toBe(true);
        expect(calls(sandbox).some((call) => call.includes('sha256'))).toBe(false);
        const installed = installedShellcheck(sandbox);
        expect(existsSync(installed)).toBe(true);
        expect(Bun.spawnSync([installed, '--version']).stdout.toString()).toContain(
          `0.10.0-${os}-${cpu}`,
        );
      } finally {
        rmSync(sandbox.root, { recursive: true, force: true });
      }
    }
  });

  it('bin/setup refuses a ShellCheck archive whose digest does not match the pin', async () => {
    const sandbox = sharedContext({
      omit: ['shellcheck'],
      noShellcheckPath: true,
      shellcheckCurl: { digest: 'unused' },
    });
    try {
      writeStub(
        join(sandbox.home, '.cargo', 'bin', 'tar'),
        '#!/bin/sh\nprintf "tar %s\\n" "$*" >> "$STUB_LOG"\nexit 1\n',
      );
      const archive = makeShellcheckArchive(sandbox.root, '0.10.0');
      sandbox.env.STUB_SHELLCHECK_ARCHIVE = archive;
      stubUname(sandbox, 'linux', 'x86_64');
      setupRepoWithPins(
        sandbox,
        '[bash]\nshellcheck = "0.10.0"\nshellcheck_sha256_linux_x86_64 = "' +
          '0'.repeat(64) +
          '"\n',
      );
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain('checksum mismatch for shellcheck');
      expect(existsSync(installedShellcheck(sandbox))).toBe(false);
      expect(calls(sandbox).some((call) => call.startsWith('tar '))).toBe(false);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  for (const [label, pinLine] of [
    ['missing', ''],
    ['malformed', 'shellcheck_sha256_linux_x86_64 = "abcdef"\n'],
    [
      'duplicated',
      'shellcheck_sha256_linux_x86_64 = "' +
        'a'.repeat(64) +
        '"\nshellcheck_sha256_linux_x86_64 = "' +
        'b'.repeat(64) +
        '"\n',
    ],
    [
      'duplicated with a malformed second entry',
      'shellcheck_sha256_linux_x86_64 = "' +
        'a'.repeat(64) +
        '"\nshellcheck_sha256_linux_x86_64 = "short"\n',
    ],
    ['wrong-case digest', 'shellcheck_sha256_linux_x86_64 = "' + 'A'.repeat(64) + '"\n'],
    ['missing closing quote', 'shellcheck_sha256_linux_x86_64 = "' + 'a'.repeat(64) + '\n'],
  ] as const) {
    it(`bin/setup blocks ShellCheck installation on a ${label} SHA-256 pin`, async () => {
      const sandbox = sharedContext({
        omit: ['shellcheck'],
        noShellcheckPath: true,
        shellcheckCurl: { digest: 'unused' },
      });
      try {
        setupRepoWithPins(sandbox, `[bash]\nshellcheck = "0.10.0"\n${pinLine}`);
        stubUname(sandbox, 'linux', 'x86_64');
        const r = await runScript('setup', sandbox);
        expect(r.exitCode).toBe(69);
        expect(r.stderr).toContain('shellcheck pin');
        expect(r.stderr).toContain('refusing unverified install');
        // The pin is resolved before any download: no archive was requested.
        expect(calls(sandbox).some((call) => call.startsWith('curl '))).toBe(false);
        expect(existsSync(installedShellcheck(sandbox))).toBe(false);
      } finally {
        rmSync(sandbox.root, { recursive: true, force: true });
      }
    });
  }

  for (const suffix of ['#comment', ' #comment']) {
    it(`bin/setup accepts inline comments and unrelated table pins (${suffix})`, async () => {
      const sandbox = sharedContext({
        omit: ['shellcheck'],
        noShellcheckPath: true,
        shellcheckCurl: { digest: 'unused' },
      });
      try {
        const digest = sha256File(sandbox.env.STUB_SHELLCHECK_ARCHIVE ?? '');
        const key = 'shellcheck_sha256_linux_x86_64';
        setupRepoWithPins(
          sandbox,
          `[bash]\nshellcheck = "0.10.0"\n${key} = "${digest}"${suffix}\n[utility]\n${key} = "other"\n`,
        );
        stubUname(sandbox, 'linux', 'x86_64');
        const r = await runScript('setup', sandbox);
        expect(r.exitCode).toBe(0);
        expect(existsSync(installedShellcheck(sandbox))).toBe(true);
      } finally {
        rmSync(sandbox.root, { recursive: true, force: true });
      }
    });
  }

  it('bin/setup keeps a ShellCheck that is already on PATH without a pin', async () => {
    const sandbox = sharedContext({
      noShellcheckPath: true,
      omit: ['shellcheck'],
    });
    try {
      const found = join(sandbox.home, '.bun', 'bin', 'shellcheck');
      writeStub(found, STUB_SHELLCHECK);
      setupRepoWithPins(sandbox, '[bash]\nshellcheck = "0.10.0"\n');
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(0);
      expect(r.stderr).toContain('shellcheck already on PATH');
      expect(calls(sandbox).some((call) => call.startsWith('curl '))).toBe(false);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup keeps a pinned-version ShellCheck on PATH without downloading', async () => {
    const sandbox = sharedContext({
      noShellcheckPath: true,
      omit: ['shellcheck'],
      shellcheckCurl: { digest: 'unused' },
    });
    try {
      // The real binary reports its version on the `version:` line. A correct
      // version must be accepted even with pins present, with no archive fetch.
      const found = join(sandbox.home, '.bun', 'bin', 'shellcheck');
      writeStub(found, STUB_SHELLCHECK);
      const pins = realPins();
      const pinKey = 'shellcheck_sha256_linux_x86_64';
      const pinMatch = pins.match(new RegExp(`^${pinKey}\\s*=\\s*"([0-9a-f]{64})"`, 'm'));
      expect(pinMatch).not.toBeNull();
      setupRepoWithPins(sandbox, `[bash]\nshellcheck = "0.10.0"\n${pinKey} = "${pinMatch![1]}"\n`);
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(0);
      expect(r.stderr).toContain('shellcheck already on PATH');
      expect(r.stderr).not.toContain('does not match pinned');
      expect(calls(sandbox).some((call) => call.startsWith('curl '))).toBe(false);
      // No archive was fetched, so the on-PATH 0.10.0 stub was accepted as-is;
      // the mismatch path would have logged a version difference.
      expect(readFileSync(found, 'utf8')).toContain('version: 0.10.0');
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup installs pinned ShellCheck when system shellcheck on PATH has wrong version', async () => {
    const sandbox = sharedContext({
      noShellcheckPath: true,
      omit: ['shellcheck'],
      // Serve the .tar.xz fixture so the reinstall is fully offline.
      shellcheckCurl: { digest: 'unused' },
    });
    try {
      // Place a shellcheck v0.9.0 on PATH (in .bun/bin which comes before
      // .cargo/bin in PATH set by setup)
      const found = join(sandbox.home, '.bun', 'bin', 'shellcheck');
      writeStub(found, STUB_SHELLCHECK_OLD);
      // The pin must match the exact bytes curl serves, so the success path
      // exercises real SHA-256 verification, not the production network.
      const pinKey = 'shellcheck_sha256_linux_x86_64';
      const pinDigest = sha256File(sandbox.env.STUB_SHELLCHECK_ARCHIVE ?? '');
      expect(pinDigest).toMatch(/^[0-9a-f]{64}$/);
      setupRepoWithPins(sandbox, `[bash]\nshellcheck = "0.10.0"\n${pinKey} = "${pinDigest}"\n`);
      stubUname(sandbox, 'linux', 'x86_64');
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(0);
      expect(r.stderr).toContain('shellcheck already on PATH');
      expect(r.stderr).toContain(
        'shellcheck version 0.9.0 on PATH does not match pinned 0.10.0; will install pinned version',
      );
      expect(r.stderr).toContain('installed shellcheck 0.10.0');
      const callsSeen = calls(sandbox);
      expect(callsSeen.some((call) => call.startsWith('curl ') && call.endsWith('.tar.xz'))).toBe(
        true,
      );
      expect(callsSeen.some((call) => call.includes('sha256'))).toBe(false);
      // Verify the pinned version was installed in $CARGO_BIN_DIR
      const installed = installedShellcheck(sandbox);
      expect(existsSync(installed)).toBe(true);
      expect(Bun.spawnSync([installed, '--version']).stdout.toString()).toContain('0.10.0');
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup rejects unparseable shellcheck --version banner and installs pinned version', async () => {
    const sandbox = sharedContext({
      omit: ['shellcheck'],
      noShellcheckPath: true,
      shellcheckCurl: { digest: 'unused' },
    });
    try {
      const found = join(sandbox.home, '.bun', 'bin', 'shellcheck');
      writeStub(found, STUB_SHELLCHECK_BAD);
      const pinKey = 'shellcheck_sha256_linux_x86_64';
      const pinDigest = sha256File(sandbox.env.STUB_SHELLCHECK_ARCHIVE ?? '');
      expect(pinDigest).toMatch(/^[0-9a-f]{64}$/);
      setupRepoWithPins(sandbox, `[bash]\nshellcheck = "0.10.0"\n${pinKey} = "${pinDigest}"\n`);
      stubUname(sandbox, 'linux', 'x86_64');
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(0);
      expect(r.stderr).toContain('shellcheck already on PATH');
      expect(r.stderr).not.toContain('shellcheck version unparseable');
      expect(r.stderr).toContain('installed shellcheck 0.10.0');
      const callsSeen = calls(sandbox);
      expect(callsSeen.some((call) => call.startsWith('curl ') && call.endsWith('.tar.xz'))).toBe(
        true,
      );
      expect(callsSeen.some((call) => call.includes('sha256'))).toBe(false);
      const installed = installedShellcheck(sandbox);
      expect(existsSync(installed)).toBe(true);
      expect(Bun.spawnSync([installed, '--version']).stdout.toString()).toContain('0.10.0');
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });
});
