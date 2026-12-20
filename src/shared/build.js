// Build metadata stamped at deploy time by tools/stamp-build.cjs (never committed with real numbers).
// Local checkouts and file:// runs fall back to this placeholder.
globalThis.BUILD = { number: null, sha: 'local', pr: null, url: null, dirty: false, builtAt: null }
