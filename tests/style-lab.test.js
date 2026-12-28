const test = require('node:test')
const assert = require('node:assert/strict')
const Style = require('../src/core/style-lab')

function fixture(zoom = 1) {
  const width = 16 * zoom
  const data = new Uint8ClampedArray(width * width * 4)
  for (let i = 0; i < width * width; i++) {
    const x = Math.floor((i % width) / zoom),
      y = Math.floor(i / width / zoom)
    data.set((x + y) % 2 ? [234, 216, 195, 255] : [25, 63, 76, 255], 4 * i)
  }
  return { data, width, height: width }
}

test('reference statistics survive integer zoom and use exact reference colors', () => {
  const a = Style.learn([fixture()]),
    b = Style.learn([fixture(4)])
  assert.deepEqual(a.grid, [1])
  assert.deepEqual(b.grid, [4])
  assert.deepEqual({ ...a, grid: b.grid }, b)
  assert.deepEqual(a.colors, [
    [25, 63, 76],
    [234, 216, 195],
  ])
  const mixed = Style.learn([fixture(), fixture(3)])
  assert.deepEqual(mixed.grid, [1, 3])
  assert.deepEqual(mixed.colors, a.colors)
})

test('empty and single-color references are rejected', () => {
  const image = fixture()
  image.data.fill(0)
  assert.throws(() => Style.learn([image]))
  image.data.fill(255)
  assert.throws(() => Style.learn([image]))
})

test('palette limits use existing colors and zero intensity restores the base', () => {
  const base = [
    [2, 5, 1],
    [232, 12, 18],
  ]
  for (const style of Object.keys(Style.styles)) {
    const p = Style.profile({ style })
    assert.deepEqual(Style.palette(p, { weight: 0 }, base, 8), base)
    for (const limit of [8, 16, 24]) {
      const picked = Style.palette(p, { weight: 100 }, base, limit)
      assert.equal(picked.length, limit)
      assert.ok(
        picked.every((v) => p.colors.some((c) => c.join() === v.join())),
      )
    }
  }
})

test('presets change shading before palette mapping, preserve alpha and leave palette-only intact', () => {
  const { data, width, height } = fixture()
  data[3] = 0
  const outputs = new Set()
  for (const style of Object.keys(Style.styles)) {
    const out = data.slice(),
      state = { style, weight: 100, clean: 70 }
    const p = Style.profile(state)
    Style.grade(out, width, height, p, { ...state, paletteOnly: true })
    assert.deepEqual(out, data)
    Style.grade(out, width, height, p, state)
    assert.deepEqual(
      out.filter((_, i) => i % 4 === 3),
      data.filter((_, i) => i % 4 === 3),
    )
    assert.notDeepEqual(out, data)
    outputs.add(out.join())
  }
  assert.equal(outputs.size, 3)
})

test('local merging removes a weak singleton and protects ink, eyes and transparency', () => {
  const a = [120, 120, 120],
    b = [134, 129, 125]
  const data = new Uint8ClampedArray(9 * 9 * 4)
  for (let i = 0; i < 81; i++) data.set([...a, 255], 4 * i)
  for (const i of [10, 16, 40, 64]) data.set(b, i * 4)
  const ink = new Uint8Array(81),
    features = new Uint8Array(81)
  ink[10] = 1
  features[16] = 1
  data[64 * 4 + 3] = 0
  Style.cluster(
    data,
    9,
    9,
    [a, b],
    { features, keep: new Uint8Array(81) },
    ink,
    1,
  )
  assert.deepEqual(Array.from(data.slice(160, 163)), a)
  for (const i of [10, 16, 64])
    assert.deepEqual(Array.from(data.slice(i * 4, i * 4 + 3)), b)
  assert.equal(data[64 * 4 + 3], 0)
})
