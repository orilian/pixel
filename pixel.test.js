const test = require('node:test')
const assert = require('node:assert/strict')
const { extract, quantize } = require('./pixel.js')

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
