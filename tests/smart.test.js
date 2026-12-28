const test = require('node:test')
const assert = require('node:assert/strict')
const { reduce, perceptualPalette, quantize } = require('../src/core/pixel.js')
const Smart = require('../src/core/smart.js')

function fixture(w, h, n, fn) {
  const data = new Uint8ClampedArray(w * h * n * n * 4)
  for (let y = 0; y < h * n; y++)
    for (let x = 0; x < w * n; x++) data.set(fn(x, y), (y * w * n + x) * 4)
  return Smart.prepare(data, w, h, n, reduce(data, w, h, n, 0))
}
const red = [240, 30, 20, 255],
  white = [255, 255, 255, 255],
  blank = [0, 0, 0, 0]
test('transparent and solid backgrounds get a one-cell outer stroke, leaving foreground intact', () => {
  for (const bg of [blank, white]) {
    const plan = fixture(7, 7, 4, (x, y) =>
      x >= 8 && x < 20 && y >= 8 && y < 20 ? red : bg,
    )
    const before = plan.rgb.slice()
    const { data, ink, kind } = Smart.stroke(plan, 'auto')
    assert.equal(kind, 'outer')
    assert.equal(
      ink.reduce((a, b) => a + b),
      12,
    )
    for (let i = 0; i < 49; i++) {
      const x = i % 7,
        y = Math.floor(i / 7)
      const dist =
        Math.max(0, Math.abs(x - 3) - 1) + Math.max(0, Math.abs(y - 3) - 1)
      assert.equal(ink[i], Number(dist === 1))
      if (!ink[i])
        assert.deepEqual(
          data.slice(4 * i, 4 * i + 4),
          before.slice(4 * i, 4 * i + 4),
        )
    }
    assert.deepEqual(Smart.stroke(plan, 'off').data, before)
    assert.deepEqual(plan.rgb, before)
  }
})
test('outline never fills an enclosed transparent hole', () => {
  const plan = fixture(7, 7, 1, (x, y) =>
    x === 0 || x === 6 || y === 0 || y === 6 || (x === 3 && y === 3)
      ? blank
      : red,
  )
  assert.equal(Smart.stroke(plan, 'bold').data[24 * 4 + 3], 0)
})
test('thin dark feature along a subcell boundary stays visible', () => {
  const plan = fixture(16, 16, 8, (x, y) => (y === 64 ? [0, 0, 0, 255] : white))
  for (let i = 128; i < 144; i++) {
    assert.equal(plan.keep[i], 1)
    assert.ok(plan.rgb[i * 4] < 130)
  }
})
test('superpixels separate two regions split slightly off the grid', () => {
  const plan = fixture(4, 4, 8, (x) => (x < 18 ? red : white))
  assert.ok(plan.rgb[2 * 4 + 1] > 235)
  assert.ok(plan.rgb[4 + 1] < 45)
})
test('only low contrast isolated colors are merged, protected marks survive', () => {
  const plan = fixture(3, 3, 1, () => white)
  const data = plan.rgb.slice(),
    ink = new Uint8Array(9)
  data[16] = 236
  plan.keep[4] = 1
  Smart.clean(data, plan, ink)
  assert.equal(data[16], 236)
  plan.keep[4] = 0
  Smart.clean(data, plan, ink)
  assert.equal(data[16], 255)
})
test('flat and fully transparent inputs do not acquire a frame', () => {
  for (const color of [blank, red, [32, 65, 89, 127]])
    for (const [w, h] of [
      [1, 1],
      [1, 16],
      [32, 1],
      [16, 16],
    ]) {
      const plan = fixture(w, h, 4, () => color)
      const { data, ink } = Smart.stroke(plan, 'auto')
      assert.ok(!ink.some(Boolean))
      assert.deepEqual(
        [...data],
        Array(w * h)
          .fill(color)
          .flat(),
      )
    }
})
test('complex image shading uses one side of an edge, remains within palette', () => {
  const plan = fixture(16, 16, 2, (x) => (x < 16 ? [88, 80, 70, 255] : white))
  const { data, ink, kind } = Smart.stroke(plan, 'bold')
  assert.equal(kind, 'local')
  assert.equal(
    ink.reduce((a, b) => a + b),
    16,
  )
  assert.ok(data[7 * 4] < 88)
  assert.equal(data[8 * 4], 255)
  const colors = perceptualPalette(data, 2)
  quantize(data, 16, colors, false, true)
  Smart.clean(data, plan, ink)
  for (let i = 0; i < data.length; i += 4)
    assert.ok(colors.some((rgb) => rgb.every((v, c) => v === data[i + c])))
})
