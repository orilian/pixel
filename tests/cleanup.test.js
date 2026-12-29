const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const path = require('node:path')
const source = ['pixel', 'cleanup']
  .map((name) =>
    fs.readFileSync(
      path.resolve(__dirname, '../src/core/' + name + '.js'),
      'utf8',
    ),
  )
  .join('\n')
const clean = vm.runInNewContext(source + '\ncleanupPixels')
function fixture(width = 9, height = 9) {
  const size = width * height
  const data = new Uint8ClampedArray(size * 4)
  const ink = new Uint8Array(size)
  const plan = {
    w: width,
    h: height,
    keep: new Uint8Array(size),
    features: new Uint8Array(size),
    eyeLights: new Uint8Array(size),
  }
  function put(i, v, alpha = 255) {
    data.set([v, v, v, alpha], 4 * i)
  }
  for (let i = 0; i < size; i++) put(i, 140)
  function run() {
    plan.rgb = data.slice()
    return clean(data, plan, ink)
  }
  return { put, run, plan, ink, data }
}
test('remove similar rare shades without changing a highlight, protected features or alpha', () => {
  const { put, run, plan, data } = fixture()
  put(10, 146)
  put(11, 255)
  put(12, 141, 0)
  put(13, 147, 125)
  put(14, 142)
  plan.keep[14] = 1
  put(15, 143)
  plan.eyeLights[15] = 1
  put(16, 144)
  plan.features[16] = 1
  const before = data.slice()
  const stats = run()
  assert.equal(stats.after, stats.before - 1)
  before[40] = before[41] = before[42] = 140
  assert.deepEqual(data, before)
})
test('bridge only a supported one-cell gap, never transparent space or a protected eye', () => {
  for (const skip of ['none', 'hole', 'feature', 'short', 'contrast']) {
    const { put, run, plan, data, ink } = fixture()
    for (const i of [38, 39, 41, 42]) {
      put(i, 44)
      ink[i] = 1
    }
    put(40, skip === 'contrast' ? 200 : 68, skip === 'hole' ? 0 : 255)
    if (skip === 'feature') plan.keep[40] = 1
    if (skip === 'short') ink[38] = ink[42] = 0
    const result = run()
    assert.equal(result.repaired, skip === 'none' ? 1 : 0, skip)
    if (skip === 'none') assert.equal(data[160], 44)
  }
})
test('a narrow canvas never wraps across rows or creates new colors', () => {
  for (const w of [1, 2, 3, 16, 128]) {
    const { put, run, data } = fixture(w, 32)
    for (let i = 0; i < 32 * w; i++)
      if (i % 3 === 0) put(i, 240, i % 2 ? 80 : 255)
    const before = data.slice()
    run()
    assert.deepEqual(data, before)
  }
})

test('closing one outline cannot strand an adjacent two-cell detail', () => {
  const { put, run, data, ink } = fixture()
  for (const i of [38, 39, 41, 42]) {
    put(i, 44)
    ink[i] = 1
  }
  put(40, 68)
  put(49, 68)
  assert.equal(run().repaired, 0)
  assert.equal(data[160], 68)
})
