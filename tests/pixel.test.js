const test = require('node:test')
const assert = require('node:assert/strict')
const { extract, quantize } = require('../src/core/pixel.js')

test('transparent samples do not influence palette', () => {
  assert.deepEqual(extract([255, 0, 0, 0, 0, 1, 2, 255]), [[0, 1, 2]])
  assert.deepEqual(extract([0, 0, 0, 0]), [])
})
test('palette respects color budget', () => {
  const data = Array.from({ length: 256 }, (_, i) => [i, i, i, 255]).flat()
  assert.equal(extract(data, 8).length, 8)
})
test('nearest color preserves alpha and skips invisible pixels', () => {
  const data = [230, 240, 235, 128, 50, 32, 1, 0]
  quantize(
    data,
    2,
    [
      [0, 0, 0],
      [255, 255, 255],
    ],
    false,
  )
  assert.deepEqual(data, [255, 255, 255, 128, 50, 32, 1, 0])
})
test('dithering diffuses error across adjacent pixels', () => {
  const data = [110, 110, 110, 255, 110, 110, 110, 255]
  quantize(
    data,
    2,
    [
      [0, 0, 0],
      [255, 255, 255],
    ],
    true,
  )
  assert.deepEqual(data, [0, 0, 0, 255, 255, 255, 255, 255])
})

const { reduce, perceptualPalette } = require('../src/core/pixel.js')
test('thin dark stroke survives strong reduction with increased contrast', () => {
  const rgba = []
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 24; x++) {
      const v = x === 10 ? 0 : 255
      rgba.push(v, v, v, 255)
    }
  const smooth = reduce(rgba, 3, 1, 8, 0)
  const detail = reduce(rgba, 3, 1, 8, 0.6)
  assert.equal(smooth[4], 223)
  assert.ok(detail[4] < smooth[4] - 30)
  assert.equal(detail[0], 255)
  assert.equal(detail[8], 255)
})
test('transparent samples affect coverage but never tint the result', () => {
  const rgba = [255, 0, 0, 255, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0]
  assert.deepEqual(Array.from(reduce(rgba, 1, 1, 2, 1)), [255, 0, 0, 64])
  assert.deepEqual(perceptualPalette(rgba), [[255, 0, 0]])
  assert.deepEqual(perceptualPalette([0, 0, 0, 0]), [])
})
test('small color accents survive large uniform backgrounds', () => {
  const data = [...Array(500).fill([30, 40, 50, 255]).flat(), 255, 140, 0, 255]
  const colors = perceptualPalette(data, 2)
  assert.deepEqual(colors, [
    [30, 40, 50],
    [255, 140, 0],
  ])
  quantize(data, 501, colors, false, true)
  assert.deepEqual(data.slice(-4), [255, 140, 0, 255])
})
test('uniform image remains unchanged at every strength', () => {
  const rgba = Array(32).fill([35, 135, 230, 100]).flat()
  for (const strength of [0, 0.6, 1])
    assert.deepEqual(
      Array.from(reduce(rgba, 1, 2, 4, strength)),
      rgba.slice(0, 8),
    )
})
