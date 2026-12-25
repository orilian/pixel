// Median cut on visible RGB samples. Split boxes along their widest channel.
function extract(data, limit = 24) {
  const samples = []
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3]) samples.push([data[i], data[i + 1], data[i + 2]])
  if (!samples.length) return []
  function box(points) {
    const low = [255, 255, 255],
      high = [0, 0, 0]
    for (const p of points)
      for (let c = 0; c < 3; c++) {
        low[c] = Math.min(low[c], p[c])
        high[c] = Math.max(high[c], p[c])
      }
    const ranges = high.map((v, c) => v - low[c])
    const span = Math.max(...ranges)
    return {
      points,
      axis: ranges.indexOf(span),
      score: span * Math.sqrt(points.length),
    }
  }
  const boxes = [box(samples)]
  while (boxes.length < limit) {
    boxes.sort((a, b) => b.score - a.score)
    if (!boxes[0].score) break
    const { points, axis } = boxes.shift()
    points.sort((a, b) => a[axis] - b[axis])
    const mid = points.length >> 1
    boxes.push(box(points.slice(0, mid)), box(points.slice(mid)))
  }
  return boxes
    .map(({ points }) =>
      [0, 1, 2].map((c) =>
        Math.round(points.reduce((sum, p) => sum + p[c], 0) / points.length),
      ),
    )
    .sort((a, b) => a[1] - b[1])
}

function quantize(data, width, palette, dither) {
  if (!palette.length) return
  const buf = Float32Array.from(data)
  function spread(i, error, weight) {
    if (data[i - (i % 4) + 3]) buf[i] += (error * weight) / 16
  }
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue
    let best,
      min = Infinity
    for (const p of palette) {
      const dist =
        (buf[i] - p[0]) ** 2 +
        (buf[i + 1] - p[1]) ** 2 +
        (buf[i + 2] - p[2]) ** 2
      if (dist < min) {
        min = dist
        best = p
      }
    }
    const x = (i / 4) % width
    for (let c = 0; c < 3; c++) {
      const k = i + c
      data[k] = best[c]
      if (!dither) continue
      const error = buf[k] - best[c],
        down = k + 4 * width
      if (x < width - 1) spread(k + 4, error, 7)
      if (x > 0) spread(down - 4, error, 3)
      spread(down, error, 5)
      if (x < width - 1) spread(down + 4, error, 1)
    }
  }
}
if (typeof module !== 'undefined') module.exports = { extract, quantize }
