#!/usr/bin/env node
// Stamps git-derived build metadata into a deployed runtime directory:
//   <target-dir>/src/shared/build.js   (sets globalThis.BUILD for the browser)
//   <target-dir>/version.json          (JSON endpoint for CLI/ops checks)
//
// Usage:
//   node tools/stamp-build.cjs <target-dir> [options]
//
// Options:
//   --repo <dir>        Git checkout to inspect (default: repository root)
//   --ref <git-ref>     Git revision to stamp (default: HEAD)
//   --repo-url <url>    Override web URL for GitHub commit/PR links
//   --pr <number>       Override PR number (default: parsed from commit subject)
//   --first-parent      Count only first-parent commits (merges to main)
//   --dirty             Force dirty=true
//   --no-dirty          Force dirty=false (default: auto-detect for HEAD)
//   --built-at <iso>    Override UTC build timestamp (default: now)
//   --dry-run           Print build metadata JSON without writing files
//   --allow-in-place    Allow writing directly into the git checkout itself
//   -h, --help          Show this help message
'use strict';

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const DEFAULT_REPO = path.resolve(__dirname, '..');

function runGit(repoDir, args) {
  return execFileSync('git', args, {
    cwd: repoDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function normalizeRepoUrl(raw) {
  if (typeof raw !== 'string') return null;
  let s = raw.trim();
  if (!s) return null;
  // Convert SSH remotes (git@github.com:Owner/Repo.git or ssh://git@github.com/Owner/Repo.git) to HTTPS.
  const scp = /^[^@/\s]+@([^:/\s]+):(.+)$/.exec(s);
  if (scp) {
    s = `https://${scp[1]}/${scp[2]}`;
  } else if (/^ssh:\/\//i.test(s)) {
    s = s.replace(/^ssh:\/\//i, 'https://');
  }
  let parsed;
  try {
    parsed = new URL(s);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  // Strip any embedded credentials from the remote URL.
  parsed.username = '';
  parsed.password = '';
  parsed.search = '';
  parsed.hash = '';
  parsed.pathname = parsed.pathname.replace(/\.git\/?$/, '').replace(/\/+$/, '');
  if (!parsed.pathname || parsed.pathname === '/') return null;
  return parsed.origin + parsed.pathname;
}

function detectPrNumber(subject) {
  if (typeof subject !== 'string') return null;
  const mergeMatch = /^Merge pull request #(\d+)\b/.exec(subject);
  if (mergeMatch) return Number.parseInt(mergeMatch[1], 10);
  const squashMatch = /\(#(\d+)\)\s*$/.exec(subject);
  if (squashMatch) return Number.parseInt(squashMatch[1], 10);
  return null;
}

function readGitBuild(opts = {}) {
  const repoDir = path.resolve(opts.repo || DEFAULT_REPO);
  const ref = opts.ref || 'HEAD';
  const firstParent = !!opts.firstParent;
  const builtAt = opts.builtAt || new Date().toISOString();

  let topLevel;
  try {
    topLevel = runGit(repoDir, ['rev-parse', '--show-toplevel']);
  } catch (err) {
    const detail = err.stderr ? String(err.stderr).trim() : err.message;
    throw new Error(`Not a git repository: ${repoDir}${detail ? ' (' + detail + ')' : ''}`);
  }

  let isShallow = false;
  try {
    isShallow = runGit(repoDir, ['rev-parse', '--is-shallow-repository']) === 'true';
  } catch {
    // Older git without --is-shallow-repository
  }
  if (isShallow && opts.warn !== false) {
    process.stderr.write(
      'stamp-build: warning: git repository is shallow; commit count may be inaccurate (run "git fetch --unshallow")\n'
    );
  }

  const countArgs = ['rev-list', '--count'];
  if (firstParent) countArgs.push('--first-parent');
  countArgs.push(ref);
  const countStr = runGit(repoDir, countArgs);
  const number = Number.parseInt(countStr, 10);
  if (!Number.isInteger(number) || number <= 0) {
    throw new Error(`Unexpected commit count for ${ref}: ${JSON.stringify(countStr)}`);
  }

  const sha = runGit(repoDir, ['rev-parse', '--short', ref]);
  const fullSha = runGit(repoDir, ['rev-parse', ref]);
  if (!sha) throw new Error(`Unable to resolve short SHA for ${ref}`);

  let pr = null;
  if (opts.pr !== undefined && opts.pr !== null) {
    const n = Number.parseInt(String(opts.pr), 10);
    if (!Number.isInteger(n) || n <= 0) throw new Error(`Invalid --pr value: ${opts.pr}`);
    pr = n;
  } else {
    try {
      const subject = runGit(repoDir, ['log', '-1', '--format=%s', ref]);
      pr = detectPrNumber(subject);
    } catch {
      pr = null;
    }
  }

  let repoUrl = null;
  if (opts.repoUrl) {
    repoUrl = normalizeRepoUrl(opts.repoUrl);
    if (!repoUrl) throw new Error(`Invalid --repo-url value: ${opts.repoUrl}`);
  } else {
    try {
      repoUrl = normalizeRepoUrl(runGit(repoDir, ['remote', 'get-url', 'origin']));
    } catch {
      repoUrl = null;
    }
  }

  const url = repoUrl
    ? (pr ? `${repoUrl}/pull/${pr}` : (fullSha ? `${repoUrl}/commit/${fullSha}` : null))
    : null;

  let dirty;
  if (typeof opts.dirty === 'boolean') {
    dirty = opts.dirty;
  } else if (ref === 'HEAD') {
    dirty = runGit(repoDir, ['status', '--porcelain']).length > 0;
  } else {
    dirty = false;
  }

  return {
    meta: { number, sha, pr, url, dirty, builtAt },
    topLevel: path.resolve(topLevel),
    isShallow,
  };
}

function formatBuildScript(meta) {
  return (
    '// Generated by tools/stamp-build.cjs — do not edit by hand.\n' +
    'globalThis.BUILD = ' + JSON.stringify(meta) + '\n'
  );
}

function writeAtomic(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try { fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

function stampBuild(targetDir, opts = {}) {
  const { meta, topLevel, isShallow } = readGitBuild(opts);
  if (opts.dryRun) {
    return { meta, isShallow, written: [] };
  }
  if (!targetDir) {
    throw new Error('Missing <target-dir> argument');
  }
  const absTarget = path.resolve(targetDir);
  if (!fs.existsSync(absTarget) || !fs.statSync(absTarget).isDirectory()) {
    throw new Error(`Target directory does not exist: ${absTarget}`);
  }
  const realTarget = fs.realpathSync(absTarget);
  const realTop = fs.realpathSync(topLevel);
  if (!opts.allowInPlace && realTarget === realTop) {
    throw new Error(
      `Refusing to stamp directly inside the git checkout (${realTarget}). ` +
      'Pass a deployed runtime directory, or pass --allow-in-place to override.'
    );
  }

  const buildJsPath = path.join(absTarget, 'src', 'shared', 'build.js');
  const versionJsonPath = path.join(absTarget, 'version.json');
  writeAtomic(buildJsPath, formatBuildScript(meta));
  writeAtomic(versionJsonPath, JSON.stringify(meta, null, 2) + '\n');
  return { meta, isShallow, written: [buildJsPath, versionJsonPath] };
}

function parseArgs(argv) {
  const opts = {
    targetDir: null,
    repo: DEFAULT_REPO,
    ref: 'HEAD',
    repoUrl: undefined,
    pr: undefined,
    firstParent: false,
    dirty: undefined,
    builtAt: undefined,
    dryRun: false,
    allowInPlace: false,
    help: false,
  };
  const takeValue = (flag, i) => {
    if (i + 1 >= argv.length) throw new Error(`Missing value for ${flag}`);
    return argv[i + 1];
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { opts.help = true; }
    else if (a === '--repo') { opts.repo = takeValue(a, i++); }
    else if (a === '--ref') { opts.ref = takeValue(a, i++); }
    else if (a === '--repo-url') { opts.repoUrl = takeValue(a, i++); }
    else if (a === '--pr') { opts.pr = takeValue(a, i++); }
    else if (a === '--first-parent') { opts.firstParent = true; }
    else if (a === '--dirty') { opts.dirty = true; }
    else if (a === '--no-dirty') { opts.dirty = false; }
    else if (a === '--built-at') { opts.builtAt = takeValue(a, i++); }
    else if (a === '--dry-run') { opts.dryRun = true; }
    else if (a === '--allow-in-place') { opts.allowInPlace = true; }
    else if (a.startsWith('-')) { throw new Error(`Unknown option: ${a}`); }
    else if (!opts.targetDir) { opts.targetDir = a; }
    else { throw new Error(`Unexpected argument: ${a}`); }
  }
  return opts;
}

function printHelp() {
  process.stdout.write(
    'Usage: node tools/stamp-build.cjs <target-dir> [options]\n\n' +
    'Writes <target-dir>/src/shared/build.js and <target-dir>/version.json from git.\n\n' +
    'Options:\n' +
    '  --repo <dir>        Git checkout to inspect (default: repository root)\n' +
    '  --ref <git-ref>     Git revision to stamp (default: HEAD)\n' +
    '  --repo-url <url>    Override web URL for GitHub commit/PR links\n' +
    '  --pr <number>       Override PR number (default: parsed from commit subject)\n' +
    '  --first-parent      Count only first-parent commits\n' +
    '  --dirty             Force dirty=true\n' +
    '  --no-dirty          Force dirty=false (default: auto-detect for HEAD)\n' +
    '  --built-at <iso>    Override UTC build timestamp (default: now)\n' +
    '  --dry-run           Print build metadata JSON without writing files\n' +
    '  --allow-in-place    Allow writing into the git checkout itself\n' +
    '  -h, --help          Show this help message\n'
  );
}

if (require.main === module) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      printHelp();
      process.exit(0);
    }
    const result = stampBuild(opts.targetDir, opts);
    const prTag = result.meta.pr ? ` (PR #${result.meta.pr})` : '';
    const label = `b${result.meta.number} · ${result.meta.sha}${result.meta.dirty ? '-dirty' : ''}${prTag}`;
    if (opts.dryRun) {
      process.stdout.write(JSON.stringify(result.meta, null, 2) + '\n');
    } else {
      process.stdout.write(`Stamped ${label} into ${path.resolve(opts.targetDir)}\n`);
    }
  } catch (err) {
    process.stderr.write(`stamp-build: ${err.message}\n`);
    process.exit(1);
  }
}

module.exports = {
  readGitBuild,
  formatBuildScript,
  stampBuild,
  parseArgs,
  normalizeRepoUrl,
  detectPrNumber,
};
