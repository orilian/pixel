const test = require('node:test')
const assert = require('node:assert/strict')
const chart = require('../src/core/bead-chart')

function raster(alpha) {
  return { width: 3, height: 2, data: alpha.flatMap((a, i) => [i, 0, 0, a]) }
}
test('mirror preserves legend, holes, counts and edge boards', () => {
  const input = raster([127, 128, 255, 0, 0, 255])
  const normal = chart.make(input)
  const mirror = chart.make(input, null, true)
  assert.deepEqual([...mirror.cells], [2, 1, 0, 3, 0, 0])
  assert.deepEqual(mirror.legend, normal.legend)
  const tiles = chart.boards(mirror, 2)
  assert.deepEqual(tiles.map(t => [t.w, t.count]), [[2, 3], [1, 0]])
  assert.throws(() => chart.make(raster([0, 0, 0, 0, 0, 0])))
})
test('reject invalid or ambiguous codes and enforce the chart limit', () => {
  for (const text of ['', '=A #ffffff', 'a #123abc\nA 214365', 'A FFFFFF\nB ffffff']) {
    assert.throws(() => chart.parse(text))
  }
  const data = Array.from({length:65}, (_,i) => [0,0,i,255]).flat()
  assert.equal(chart.make({width:64, height:1, data}).legend.length,64)
  assert.throws(() => chart.make({width:65, height:1, data}))
})
