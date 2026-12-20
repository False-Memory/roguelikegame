'use strict'
// What Node computes for the CHECK lines of the suite "content": the constants of godot/core/content/content_ids.gd,
// read as text. godot/tests/content/test_content_ids.gd prints what Godot made of the same file.
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const IDS = path.join(__dirname, '..', '..', '..', 'godot', 'core', 'content', 'content_ids.gd')

exports.expect = () => {
  const pairs = [...fs.readFileSync(IDS, 'utf8').matchAll(/^const (\w+): int = (-?\d+)$/gm)].map(m => [m[1], m[2]])
  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  const text = pairs.map(([name, value]) => `${name}=${value}\n`).join('')
  return { 'ids.count': String(pairs.length), 'ids.sha256': crypto.createHash('sha256').update(text, 'utf8').digest('hex') }
}
