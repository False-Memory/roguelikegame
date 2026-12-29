// Self-test of the runner's two hooks: prepare() hands Godot a file before the run, verify() reads Godot's answer
// after it. The text changes with every run, so an answer left over from an earlier run cannot pass.
const fs = require('fs'), path = require('path')
let text = ''
exports.prepare = dir => {
  text = 'seven\nrun ' + Date.now() + ' of process ' + process.pid
  fs.mkdirSync(dir, { recursive: true })
  fs.rmSync(path.join(dir, 'out.txt'), { force: true })
  fs.writeFileSync(path.join(dir, 'in.txt'), text)
}
exports.expect = () => ({ lines: '2' })
exports.verify = dir => {
  const f = path.join(dir, 'out.txt')
  if (!fs.existsSync(f)) return ['Godot wrote no out.txt']
  const got = fs.readFileSync(f, 'utf8'), want = text.toUpperCase()
  return got === want ? [] : [`out.txt holds ${JSON.stringify(got)}, and ${JSON.stringify(want)} was asked for`]
}
