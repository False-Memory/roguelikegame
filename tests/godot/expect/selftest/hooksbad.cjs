// Self-test: the Godot side of this suite is right and its verify() still gives a reason. The runner must then
// fail: a runner that called verify() and dropped what it said would pass this suite.
const good = require('./hooks.cjs')
exports.prepare = good.prepare
exports.expect = good.expect
exports.verify = dir => {
  const r = good.verify(dir)
  return r.length ? r : ['out.txt holds what Godot was asked for, and this suite refuses it on purpose']
}
