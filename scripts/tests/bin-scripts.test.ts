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
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { REPO_ROOT } from './helpers';

const BIN_DIR = join(REPO_ROOT, 'bin');

// The pinned digest for this box's shellcheck asset, read from the same pin
// bin/setup uses. Tests stay good if the pin is rotated with the release.
const VERSIONS = readFileSync(join(REPO_ROOT, 'scripts', 'lib', 'versions.toml'), 'utf8');
const SHELLCHECK_VERSION = /^\s*shellcheck\s*=\s*"([^"]+)"/m.exec(VERSIONS)?.[1] ?? '';
const SHELLCHECK_PINS = {
  linux_x86_64: /^\s*shellcheck_sha256_linux_x86_64\s*=\s*"([^"]+)"/m.exec(VERSIONS)?.[1] ?? '',
  linux_aarch64: /^\s*shellcheck_sha256_linux_aarch64\s*=\s*"([^"]+)"/m.exec(VERSIONS)?.[1] ?? '',
  darwin_x86_64: /^\s*shellcheck_sha256_darwin_x86_64\s*=\s*"([^"]+)"/m.exec(VERSIONS)?.[1] ?? '',
  darwin_aarch64: /^\s*shellcheck_sha256_darwin_aarch64\s*=\s*"([^"]+)"/m.exec(VERSIONS)?.[1] ?? '',
} as const;
const SHELLCHECK_PIN = SHELLCHECK_PINS.linux_x86_64;
const DENY_PIN = /^\s*cargo_deny_sha256_linux_x86_64\s*=\s*"([^"]+)"/m.exec(VERSIONS)?.[1] ?? '';
const DENY_VERSION = /^\s*cargo-deny\s*=\s*"([^"]+)"/m.exec(VERSIONS)?.[1] ?? '';
const SHELLCHECK_SHA = SHELLCHECK_PIN;

// The success fixture stubs sha256sum to echo the pin. Without these guards a
// missing or malformed pin would make that fixture pass vacuously.
const SHA256_HEX = /^[0-9a-f]{64}$/;
describe('shellcheck version pins', () => {
  it('declares the exact shellcheck release used by bin/setup', () => {
    expect(SHELLCHECK_VERSION).toBe('0.10.0');
  });

  for (const [asset, digest] of Object.entries(SHELLCHECK_PINS)) {
    it(`pins a verified SHA-256 for ${asset}`, () => {
      expect(SHA256_HEX.test(digest)).toBe(true);
    });
  }

  it('matches the v0.10.0 upstream release archive digests', () => {
    // Independently hashed release archives: https://github.com/koalaman/shellcheck/releases/tag/v0.10.0
    expect(SHELLCHECK_PINS).toEqual({
      linux_x86_64: '6c881ab0698e4e6ea235245f22832860544f17ba386442fe7e9d629f8cbedf87',
      linux_aarch64: '324a7e89de8fa2aed0d0c28f3dab59cf84c6d74264022c00c22af665ed1a09bb',
      darwin_x86_64: 'ef27684f23279d112d8ad84e0823642e43f838993bbb8c0963db9b58a90464c2',
      darwin_aarch64: 'bbd2f14826328eee7679da7221f2bc3afb011f6a928b848c80c321f6046ddf81',
    });
  });
});

// Offline fixture for the .tar.xz payload. sha256sum is stubbed to report
// the same pin as the real release, so setup's verification path is exercised
// end to end without shipping the upstream binary in the test tree.
const SHELLCHECK_TAR_PAYLOAD = '#!/bin/sh\nexit 0\n';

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
    exec "cargo-$sub" "$@"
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

// The reported version is configurable so a stale binary already on PATH or
// at the install destination can be simulated. It defaults to the configured
// pin so every other setup fixture keeps exercising the happy path.
const STUB_DENY = `#!/bin/sh
printf 'cargo-deny %s\\n' "$*" >> "$STUB_LOG"
printf 'cargo-deny %s\\n' "\${STUB_DENY_VERSION:-0.19.0}"
exit 0
`;

const STALE_STUB_DENY = `#!/bin/sh
printf 'cargo-deny %s\\n' "$*" >> "$STUB_LOG"
printf 'cargo-deny 0.16.2\\n'
exit 0
`;

const STUB_SHELLCHECK = `#!/bin/sh
printf 'shellcheck %s\\n' "$*" >> "$STUB_LOG"
printf 'ShellCheck - shell script analysis tool\\n'
exit 0
`;

const STUB_RUFF = `#!/bin/sh
printf 'ruff %s\\n' "$*" >> "$STUB_LOG"
printf 'ruff 0.14.10\\n'
exit 0
`;

const STUB_AUDIT = `#!/bin/sh
printf 'audit stub diagnostic\\n' >&2
exit "\${STUB_AUDIT_STATUS:-0}"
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
if [ -n "$STUB_REPO" ] && [ "$PWD" != "$STUB_REPO/scripts" ] && [ "$PWD" != "$STUB_REPO" ]; then exit 90; fi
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
// Its checksum sidecar is available only when the fixture requests one;
// By default no sidecar is served, so setup uses the pin when available.
const OK_CURL = `#!/bin/sh
printf 'curl %s\\n' "$*" >> "$STUB_LOG"
case "$*" in
  *sha256*)
    if [ "$STUB_SIDECAR_ERROR" = 1 ]; then printf '503'; exit 22; fi
    if [ "$STUB_SIDECAR_ERROR" = 2 ]; then printf '000'; exit 7; fi
    if [ "$STUB_SIDECAR_ERROR" = 3 ]; then printf '404'; exit 18; fi
    if [ "$STUB_CHECKSUM" != 1 ]; then printf '404'; exit 22; fi
    out=""
    prev=""
    for a in "$@"; do
      if [ "$prev" = "-o" ]; then out="$a"; fi
      prev="$a"
    done
    if [ "$STUB_EMPTY_SIDECAR" = 1 ]; then
      : > "$out"
    elif [ "$STUB_BAD_SIDECAR" = 1 ]; then
      printf '%064d  archive\n' 0 > "$out"
    else
      for archive in "$(dirname "$out")"/*.tar.*; do
        [ -f "$archive" ] || continue
        if command -v sha256sum >/dev/null 2>&1; then sha256sum "$archive" > "$out"; else shasum -a 256 "$archive" > "$out"; fi
        printf '200'; exit 0
      done
      exit 1
    fi
    printf '200'; exit 0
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
case "$name" in
  *.tar.gz) name="\${name%.tar.gz}" ;;
  *.tar.xz) name="shellcheck" ;;
esac
case "$name" in
  *-x86_64-unknown-linux-gnu) name="cargo-nextest" ;;
  cargo-deny-*) name="cargo-deny" ;;
  *shellcheck*) name="shellcheck" ;;
  *) name="\${name%%-*}" ;;
esac
dir="$(dirname "$out")"
mkdir -p "$dir/pkg"
if [ "$name" = "cargo-deny" ]; then
  printf '#!/bin/sh\\nprintf "cargo-deny %%s\\\\n" "%s"\\nexit 0\\n' "\${STUB_DENY_VERSION:-0.19.0}" > "$dir/pkg/$name"
else
  printf '#!/bin/sh\\nexit 0\\n' > "$dir/pkg/$name"
fi
chmod 755 "$dir/pkg/$name"
if [ "\${out##*.}" = xz ]; then
  # The fixture bytes are supplied by the test; the digest comparison is
  # stubbed because a stand-in archive cannot match the release pin.
  printf '%s\n' "$STUB_SHELLCHECK_ARCHIVE" > "$dir/pkg/$name"
  chmod 755 "$dir/pkg/$name"
  tar cJf "$out" -C "$dir" "pkg/$name"
else
  tar czf "$out" -C "$dir" "pkg/$name"
fi
if [ "\${out##*.}" = xz ] && [ "$STUB_BAD_SHELLCHECK" = 1 ]; then
  printf 'tampered' >> "$out"
fi
rm -rf "$dir/pkg"
exit 0
`;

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
  badSidecar?: boolean;
  emptySidecar?: boolean;
  /** serve a shellcheck archive whose digest does not match its pinned digest */
  badShellcheckDigest?: boolean;
  /** payload for the served .tar.xz fixture */
  shellcheckArchive?: string;
  /** replace sha256sum with a stub that reports the fixture's pinned digest */
  fakeHash?: boolean;
  /** make the isolated sha256sum stub report a wrong digest for shellcheck */
  mismatchDigest?: boolean;
  /** isolate PATH so the host shellcheck cannot satisfy the gate tool check */
  isolatePath?: boolean;
  /** install an `install` stub that always fails — a full disk */
  failInstall?: boolean;
  /** version string the cargo-deny stub (on PATH and in archives) reports */
  denyVersion?: string;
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
  // The archive stub wraps the real coreutils install so the test can assert
  // the destination; the failing-install fixture keeps its own stub.
  if (options.okCurl && !options.failInstall) {
    writeStub(
      join(cargoBin, 'install'),
      `#!/bin/sh\nif [ "$1" = '-m' ]; then printf 'install %s\\n' "$*" >> "$STUB_LOG"; fi\nexec ${existsSync('/usr/bin/install') ? '/usr/bin/install' : '/bin/install'} "$@"\n`,
    );
  }
  if (options.fakeHash) {
    writeStub(
      join(cargoBin, 'sha256sum'),
      '#!/bin/sh\nprintf \'%s  %s\\n\' "$STUB_FAKE_DIGEST" "$1"\n',
    );
  }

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
    STUB_BAD_SIDECAR: options.badSidecar ? '1' : '0',
    STUB_EMPTY_SIDECAR: options.emptySidecar ? '1' : '0',
    STUB_BAD_SHELLCHECK: options.badShellcheckDigest ? '1' : '0',
    STUB_SHELLCHECK_ARCHIVE: options.shellcheckArchive ?? SHELLCHECK_TAR_PAYLOAD,
    STUB_FAKE_DIGEST: options.fakeHash ? SHELLCHECK_PIN : '',
    STUB_DENY_VERSION: options.denyVersion ?? DENY_VERSION,
    STUB_REPO: '',
    STUB_TRACKED: join(root, 'tracked'),
  };
  const sandbox = { root, home, log, env };
  if (options.isolatePath) sandbox.env.PATH = isolatedPath(sandbox);
  if (options.mismatchDigest) sandbox.env.STUB_FAKE_DIGEST = '0'.repeat(64);
  return sandbox;
}

/** A PATH with coreutils only, plus the fake $HOME: no host shellcheck. */
function isolatedPath(sandbox: Sandbox, omitHash = false): string {
  const bin = join(sandbox.root, 'bin');
  mkdirSync(bin, { recursive: true });
  for (const tool of [
    'awk',
    'basename',
    'bash',
    'cat',
    'chmod',
    'date',
    'dirname',
    'env',
    'find',
    'gzip',
    'grep',
    'head',
    'install',
    'mkdir',
    'mktemp',
    'printf',
    'rm',
    'sed',
    'sha256sum',
    'shasum',
    'tar',
    'tr',
    'uname',
    'xz',
  ]) {
    if (omitHash && (tool === 'sha256sum' || tool === 'shasum')) continue;
    const source = [`/usr/bin/${tool}`, `/bin/${tool}`].find((path) => existsSync(path));
    if (source) symlinkSync(source, join(bin, tool));
  }
  // The fake digest is the Linux x86_64 pin, independently of the host.
  writeStub(
    join(sandbox.home, '.cargo', 'bin', 'uname'),
    '#!/bin/sh\ncase "$1" in -s) echo Linux;; -m) echo x86_64;; esac\n',
  );
  return `${join(sandbox.home, '.cargo', 'bin')}:${join(sandbox.home, '.bun', 'bin')}:${bin}`;
}

/** Run one of the repo's bin/ scripts against the sandbox. */
async function runScript(name: string, sandbox: Sandbox): Promise<RunResult> {
  const script =
    name === 'check' || name === 'setup'
      ? join(sandbox.root, 'repo', 'bin', name)
      : join(BIN_DIR, name);
  if (name === 'check' || name === 'setup') {
    sandbox.env.STUB_REPO = join(sandbox.root, 'repo');
    mkdirSync(dirname(script), { recursive: true });
    mkdirSync(join(sandbox.env.STUB_REPO, 'scripts'), { recursive: true });
    writeStub(script, readFileSync(join(BIN_DIR, name), 'utf8'));
    if (name === 'setup') {
      mkdirSync(join(sandbox.env.STUB_REPO, 'scripts', 'lib'), { recursive: true });
      writeFileSync(
        join(sandbox.env.STUB_REPO, 'scripts', 'lib', 'versions.toml'),
        sandbox.env.STUB_VERSIONS ?? VERSIONS,
      );
    }
  }
  const proc = Bun.spawn({
    cmd: [script],
    cwd: REPO_ROOT,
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
  writeFileSync(sandbox.env.STUB_TRACKED ?? '', `${Object.keys(files).join('\0')}\0`);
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
      '.bun-version',
      '.keep',
      '.nvmrc',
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

  it('bin/setup provisions shellcheck from a release with no checksum sidecar', async () => {
    const sandbox = sharedContext({
      omit: ['shellcheck'],
      okCurl: true,
      shellcheckArchive: SHELLCHECK_TAR_PAYLOAD,
      fakeHash: true,
      isolatePath: true,
    });
    try {
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(0);
      expect(SHELLCHECK_VERSION).toBe('0.10.0');
      expect(SHELLCHECK_SHA).toMatch(/^[0-9a-f]{64}$/);
      expect(r.stderr).toContain(
        `installed shellcheck ${SHELLCHECK_VERSION} into ${join(sandbox.home, '.cargo', 'bin')}`,
      );
      const archiveCalls = calls(sandbox).filter(
        (call) => call.includes('.tar.xz') && !call.includes('sha256'),
      );
      expect(archiveCalls).toHaveLength(1);
      expect(archiveCalls[0]).toContain(`shellcheck-v${SHELLCHECK_VERSION}.linux.x86_64.tar.xz`);
      expect(r.stderr).not.toContain('no checksum available for shellcheck');
      expect(await Bun.file(join(sandbox.home, '.cargo', 'bin', 'shellcheck')).exists()).toBe(true);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup refuses a shellcheck checksum mismatch with an actionable exit 69', async () => {
    const sandbox = sharedContext({
      omit: ['shellcheck'],
      okCurl: true,
      shellcheckArchive: SHELLCHECK_TAR_PAYLOAD,
      fakeHash: true,
      mismatchDigest: true,
      isolatePath: true,
    });
    try {
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain(
        `checksum mismatch for shellcheck ${SHELLCHECK_VERSION} (expected ${SHELLCHECK_SHA}, got ${'0'.repeat(64)}; https://github.com/koalaman/shellcheck/releases/download/v${SHELLCHECK_VERSION}/shellcheck-v${SHELLCHECK_VERSION}.linux.x86_64.tar.xz)`,
      );
      expect(r.stderr).toContain(
        `could not install shellcheck ${SHELLCHECK_VERSION} from the prebuilt release`,
      );
      expect(r.stderr).toContain('install it manually and re-run');
      expect(r.stderr).not.toContain('installed shellcheck');
      expect(await Bun.file(join(sandbox.home, '.cargo', 'bin', 'shellcheck')).exists()).toBe(
        false,
      );
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup exits 69 with a setup hint when the shellcheck download fails', async () => {
    const sandbox = sharedContext({ omit: ['shellcheck'], failCurl: true, isolatePath: true });
    try {
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain(
        `could not download shellcheck ${SHELLCHECK_VERSION} from https://github.com/koalaman/shellcheck/releases/download/v${SHELLCHECK_VERSION}/shellcheck-v${SHELLCHECK_VERSION}.linux.x86_64.tar.xz; check the network or install it manually and re-run ./bin/setup`,
      );
      expect(r.stderr).toContain(
        `could not install shellcheck ${SHELLCHECK_VERSION} from the prebuilt release (https://github.com/koalaman/shellcheck/releases/download/v${SHELLCHECK_VERSION}/shellcheck-v${SHELLCHECK_VERSION}.linux.x86_64.tar.xz); install it manually and re-run`,
      );
      expect(r.stderr).not.toContain('installed shellcheck');
      expect(await Bun.file(join(sandbox.home, '.cargo', 'bin', 'shellcheck')).exists()).toBe(
        false,
      );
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

  it('bin/setup provisions cargo-deny without a checksum sidecar using its pinned digest', async () => {
    const sandbox = sharedContext({ omit: ['cargo-deny'], okCurl: true, fakeHash: true });
    sandbox.env.PATH = isolatedPath(sandbox);
    sandbox.env.STUB_FAKE_DIGEST = DENY_PIN;
    try {
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(0);
      expect(existsSync(join(sandbox.home, '.cargo/bin/cargo-deny'))).toBe(true);
      const version = Bun.spawnSync([join(sandbox.home, '.cargo/bin/cargo-deny'), '--version']);
      expect(version.exitCode).toBe(0);
      expect(version.stdout.toString()).toBe(`cargo-deny ${DENY_VERSION}\n`);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup replaces a stale cargo-deny already at the install destination', async () => {
    // A fleet box with 0.16.2 at $HOME/.cargo/bin/cargo-deny must not leave it
    // there: bin/check resolves the gate by bare name and cannot parse CVSS 4.0
    // advisory data with that release. The archive payload reports the pin.
    const sandbox = sharedContext({
      okCurl: true,
      fakeHash: true,
      isolatePath: true,
    });
    sandbox.env.STUB_FAKE_DIGEST = DENY_PIN;
    try {
      // At the install destination setup writes its own deny payload; make
      // that one stale while the archive payload keeps reporting the pin.
      const stale = join(sandbox.home, '.cargo', 'bin', 'cargo-deny');
      writeStub(stale, STALE_STUB_DENY);
      expect(readFileSync(stale, 'utf8')).toContain('0.16.2');
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(0);
      expect(r.stderr).toContain('not the pinned cargo-deny');
      expect(r.stderr).toContain(`installed cargo-deny ${DENY_VERSION}`);
      // The file at the destination is now the freshly provisioned payload,
      // which reports the configured pin when the gate queries --version.
      expect(readFileSync(stale, 'utf8')).not.toContain('0.16.2');
      const version = Bun.spawnSync([stale, '--version']);
      expect(version.exitCode).toBe(0);
      expect(version.stdout.toString()).toBe(`cargo-deny ${DENY_VERSION}\n`);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup replaces a stale cargo-deny found earlier on PATH', async () => {
    // The stale tool is the only cargo-deny available, on PATH at
    // $HOME/.bun/bin; setup must reject it rather than copying it into place.
    const sandbox = sharedContext({
      omit: ['cargo-deny'],
      okCurl: true,
      fakeHash: true,
      isolatePath: true,
    });
    sandbox.env.STUB_FAKE_DIGEST = DENY_PIN;
    try {
      // Only this PATH copy is stale; the archive payload reports the pin.
      writeStub(join(sandbox.home, '.bun', 'bin', 'cargo-deny'), STALE_STUB_DENY);
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(0);
      expect(r.stderr).toContain('not the pinned cargo-deny');
      expect(r.stderr).not.toContain('cargo-deny already on PATH');
      expect(r.stderr).toContain(`installed cargo-deny ${DENY_VERSION}`);
      expect(existsSync(join(sandbox.home, '.cargo/bin/cargo-deny'))).toBe(true);
      const version = Bun.spawnSync([join(sandbox.home, '.cargo/bin/cargo-deny'), '--version']);
      expect(version.exitCode).toBe(0);
      expect(version.stdout.toString()).toBe(`cargo-deny ${DENY_VERSION}\n`);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  for (const location of ['.cargo', '.bun']) {
    it(`bin/setup rejects a failing cargo-deny version probe in ${location}`, async () => {
      const sandbox = sharedContext({ omit: ['cargo-deny'], failCurl: true, isolatePath: true });
      try {
        writeStub(
          join(sandbox.home, location, 'bin', 'cargo-deny'),
          `#!/bin/sh\nprintf 'cargo-deny ${DENY_VERSION}\\n'\nexit 1\n`,
        );
        const r = await runScript('setup', sandbox);
        expect(r.exitCode).toBe(69);
        expect(r.stderr).toContain('could not install cargo-deny');
      } finally {
        rmSync(sandbox.root, { recursive: true, force: true });
      }
    });
  }

  it('bin/setup exits 69 rather than accepting a stale cargo-deny it cannot replace', async () => {
    const sandbox = sharedContext({
      denyVersion: '0.16.2',
      failCurl: true,
      isolatePath: true,
    });
    try {
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain('not the pinned cargo-deny');
      expect(r.stderr).toContain('could not install cargo-deny');
      // The stale binary was removed, not silently left for the gate to use.
      expect(existsSync(join(sandbox.home, '.cargo', 'bin', 'cargo-deny'))).toBe(false);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  for (const [label, versions, digest] of [
    ['missing pin', VERSIONS.replace(/^cargo_deny_sha256_linux_x86_64\s*=.*$/m, ''), DENY_PIN],
    ['wrong release', VERSIONS.replace(/^(cargo-deny\s*=\s*)"0\.19\.0"/m, '$1"0.19.1"'), DENY_PIN],
    ['digest mismatch', VERSIONS, 'a'.repeat(64)],
  ]) {
    it(`bin/setup refuses cargo-deny with ${label} without a sidecar`, async () => {
      const sandbox = sharedContext({ omit: ['cargo-deny'], okCurl: true, fakeHash: true });
      sandbox.env.PATH = isolatedPath(sandbox);
      sandbox.env.STUB_VERSIONS = versions;
      sandbox.env.STUB_FAKE_DIGEST = digest;
      try {
        const r = await runScript('setup', sandbox);
        expect(r.exitCode).toBe(69);
        expect(existsSync(join(sandbox.home, '.cargo/bin/cargo-deny'))).toBe(false);
      } finally {
        rmSync(sandbox.root, { recursive: true, force: true });
      }
    });
  }

  it('bin/setup provisions shellcheck without an upstream checksum sidecar using the pinned digest', async () => {
    // A real shellcheck on the host PATH would mask the provisioning path;
    // point PATH at a private bin dir holding only the coreutils setup needs.
    const sandbox = sharedContext({
      omit: ['shellcheck'],
      okCurl: true,
      // A stand-in archive whose digest is the real release pin; computing a
      // preimage of SHA-256 is not possible, so inject a stub sha256sum that
      // mirrors bin/setup's verification against this fixture's digest.
      shellcheckArchive: SHELLCHECK_TAR_PAYLOAD,
      fakeHash: true,
    });
    sandbox.env.PATH = isolatedPath(sandbox);
    try {
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(0);
      expect(r.stderr).toContain(`installed shellcheck ${SHELLCHECK_VERSION}`);
      expect(
        calls(sandbox).some(
          (call) =>
            call.startsWith('install -m 755 ') &&
            call.includes('/pkg/shellcheck ') &&
            call.endsWith('/.cargo/bin/shellcheck'),
        ),
      ).toBe(true);
      const installed = readFileSync(join(sandbox.home, '.cargo', 'bin', 'shellcheck'), 'utf8');
      expect(installed).toContain('exit 0');
      expect(
        calls(sandbox).some((call) => call.startsWith('curl ') && call.includes('sha256')),
      ).toBe(true);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup exits 69 on a shellcheck digest mismatch and installs nothing', async () => {
    const sandbox = sharedContext({
      omit: ['shellcheck'],
      okCurl: true,
      badShellcheckDigest: true,
    });
    sandbox.env.PATH = isolatedPath(sandbox);
    try {
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain('checksum mismatch for shellcheck');
      expect(r.stderr).toContain(SHELLCHECK_VERSION);
      expect(r.stderr).toContain('github.com/koalaman/shellcheck');
      expect(r.stderr).toContain('.tar.xz');
      expect(r.stderr).not.toContain('installed shellcheck');
      expect(() => readFileSync(join(sandbox.home, '.cargo', 'bin', 'shellcheck'))).toThrow();
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  for (const [label, replacement] of [
    ['missing', ''],
    ['malformed digest', 'shellcheck_sha256_linux_x86_64 = "not-a-digest"'],
    ['missing closing quote', `shellcheck_sha256_linux_x86_64 = "${SHELLCHECK_PIN}`],
  ]) {
    it(`bin/setup rejects a ${label} shellcheck pin without a sidecar`, async () => {
      const sandbox = sharedContext({ omit: ['shellcheck'], okCurl: true, fakeHash: true });
      sandbox.env.PATH = isolatedPath(sandbox);
      sandbox.env.STUB_VERSIONS = VERSIONS.replace(
        /^shellcheck_sha256_linux_x86_64\s*=.*$/m,
        replacement ?? '',
      );
      try {
        const r = await runScript('setup', sandbox);
        expect(r.exitCode).toBe(69);
        expect(r.stderr).toContain('shellcheck_sha256_linux_x86_64');
        expect(r.stderr).toContain('no checksum available for shellcheck');
        expect(existsSync(join(sandbox.home, '.cargo', 'bin', 'shellcheck'))).toBe(false);
      } finally {
        rmSync(sandbox.root, { recursive: true, force: true });
      }
    });
  }

  it('bin/setup rejects a mismatching sidecar even when the pin matches', async () => {
    const sandbox = sharedContext({
      omit: ['shellcheck'],
      okCurl: true,
      checksum: true,
      badSidecar: true,
      fakeHash: true,
    });
    sandbox.env.PATH = isolatedPath(sandbox);
    try {
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain('checksum mismatch for shellcheck');
      expect(existsSync(join(sandbox.home, '.cargo', 'bin', 'shellcheck'))).toBe(false);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup refuses shellcheck when no SHA-256 tool is available', async () => {
    const sandbox = sharedContext({ omit: ['shellcheck'], okCurl: true });
    sandbox.env.PATH = isolatedPath(sandbox, true);
    try {
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain('install sha256sum or shasum and re-run ./bin/setup');
      expect(existsSync(join(sandbox.home, '.cargo', 'bin', 'shellcheck'))).toBe(false);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  for (const [label, error] of [
    ['server error', '1'],
    ['network error', '2'],
    ['incomplete response', '3'],
  ] as const) {
    it(`bin/setup refuses a sidecar ${label} even when a pin exists`, async () => {
      const sandbox = sharedContext({ omit: ['shellcheck'], okCurl: true, fakeHash: true });
      sandbox.env.PATH = isolatedPath(sandbox);
      sandbox.env.STUB_SIDECAR_ERROR = error;
      try {
        const r = await runScript('setup', sandbox);
        expect(r.exitCode).toBe(69);
        expect(r.stderr).toContain('could not fetch checksum sidecar');
        expect(existsSync(join(sandbox.home, '.cargo', 'bin', 'shellcheck'))).toBe(false);
      } finally {
        rmSync(sandbox.root, { recursive: true, force: true });
      }
    });
  }

  it('bin/setup rejects an empty published sidecar instead of using the pin', async () => {
    const sandbox = sharedContext({
      omit: ['shellcheck'],
      okCurl: true,
      checksum: true,
      emptySidecar: true,
      fakeHash: true,
    });
    sandbox.env.PATH = isolatedPath(sandbox);
    try {
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(69);
      expect(r.stderr).toContain('empty checksum sidecar');
      expect(existsSync(join(sandbox.home, '.cargo', 'bin', 'shellcheck'))).toBe(false);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup warns but continues when copying a PATH tool to $CARGO_BIN_DIR fails', async () => {
    const sandbox = sharedContext({ omit: ['cargo-nextest'], failInstall: true });
    try {
      // A plain (non-symlink) cargo-nextest elsewhere on PATH sends
      // ensure_gate_tool down its copy branch — with the failing install
      // stub as the disk that cannot take the copy.
      writeStub(join(sandbox.home, '.bun', 'bin', 'cargo-nextest'), STUB_NEXTTEST);
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(0);
      expect(r.stderr).toContain('already on PATH');
      expect(r.stderr).toContain('could not copy');
      expect(r.stderr).toContain('using PATH version');
      expect(r.stderr).not.toContain('installed cargo-nextest');
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/setup falls back without installing when mkdir fails', async () => {
    const sandbox = sharedContext({ omit: ['cargo-nextest'] });
    try {
      writeStub(join(sandbox.home, '.bun', 'bin', 'cargo-nextest'), STUB_NEXTTEST);
      writeStub(join(sandbox.home, '.cargo', 'bin', 'mkdir'), '#!/bin/sh\nexit 1\n');
      writeStub(join(sandbox.home, '.cargo', 'bin', 'install'), FAIL_INSTALL);
      const r = await runScript('setup', sandbox);
      expect(r.exitCode).toBe(0);
      expect(r.stderr).toContain('could not create');
      expect(r.stderr).toContain('using PATH version');
      expect(calls(sandbox).some((call) => call.startsWith('install '))).toBe(false);
    } finally {
      rmSync(sandbox.root, { recursive: true, force: true });
    }
  });

  it('bin/check uses the PATH tool after a failed partial copy', async () => {
    const sandbox = sharedContext({ omit: ['cargo-nextest'] });
    try {
      writeStub(join(sandbox.home, '.bun', 'bin', 'cargo-nextest'), STUB_NEXTTEST);
      writeStub(
        join(sandbox.home, '.cargo', 'bin', 'install'),
        '#!/bin/sh\nprintf "#!/bin/sh\\nexit 42\\n" > "$4"\nchmod 755 "$4"\nexit 1\n',
      );
      const setup = await runScript('setup', sandbox);
      expect(setup.exitCode).toBe(0);
      expect(setup.stderr).toContain('using PATH version');
      const check = await runScript('check', sandbox);
      expect(check.exitCode).toBe(0);
      expect(calls(sandbox)).toContain('cargo-nextest run --workspace --profile ci');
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
});
