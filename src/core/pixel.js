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

function quantize(data, width, palette, dither, perceptual = false) {
  if (!palette.length) return
  const centers = perceptual ? palette.map((p) => lab(...p)) : null
  const buf = Float32Array.from(data)
  function spread(i, error, weight) {
    if (data[i - (i % 4) + 3]) buf[i] += (error * weight) / 16
  }
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue
    let best,
      min = Infinity
    const value = perceptual ? lab(buf[i], buf[i + 1], buf[i + 2]) : null
    for (let j = 0; j < palette.length; j++) {
      const p = palette[j]
      const dist = perceptual
        ? distance(value, centers[j])
        : (buf[i] - p[0]) ** 2 +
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

// Each output cell gets a regular grid of prefiltered samples. Weighting
// deviations from a blurred local reference is inspired by Weber et al. (DPID).
function reduce(rgba, w, h, n, strength) {
  const base = new Float32Array(w * h * 4)
  const result = new Uint8ClampedArray(base.length)
  const stride = w * n
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4
      let alpha = 0
      for (let v = 0; v < n; v++)
        for (let u = 0; u < n; u++) {
          const i = ((y * n + v) * stride + x * n + u) * 4
          const a = rgba[i + 3]
          alpha += a
          for (let c = 0; c < 3; c++) base[k + c] += rgba[i + c] * a
        }
      if (alpha) for (let c = 0; c < 3; c++) base[k + c] /= alpha
      base[k + 3] = alpha / (n * n)
    }
  result.set(base)
  if (!strength) return result
  const ref = new Float32Array(3)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4
      if (!result[k + 3]) continue
      ref.fill(0)
      let mass = 0
      for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++)
        for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) {
          const p = 4 * (j * w + i)
          const weight = (i === x ? 2 : 1) * (j === y ? 2 : 1) * base[p + 3]
          mass += weight
          for (let c = 0; c < 3; c++) ref[c] += base[p + c] * weight
        }
      for (let c = 0; c < 3; c++) ref[c] /= mass
      let r = 0,
        g = 0,
        b = 0,
        total = 0
      for (let v = 0; v < n; v++)
        for (let u = 0; u < n; u++) {
          const i = ((y * n + v) * stride + x * n + u) * 4
          // Bound the influence of isolated highlights and fine noise.
          const delta = Math.sqrt(
            0.3 * (rgba[i] - ref[0]) ** 2 +
              0.55 * (rgba[i + 1] - ref[1]) ** 2 +
              0.15 * (rgba[i + 2] - ref[2]) ** 2,
          )
          const weight = rgba[i + 3] * (1 + strength * Math.min(8, delta / 20))
          total += weight
          r += weight * rgba[i]
          g += weight * rgba[i + 1]
          b += weight * rgba[i + 2]
        }
      const color = [r / total, g / total, b / total]
      for (let c = 0; c < 3; c++) {
        const contrast = base[k + c] - ref[c]
        result[k + c] =
          color[c] + strength * Math.max(-22, Math.min(22, 0.55 * contrast))
      }
    }
  return result
}

const linear = Array.from({ length: 256 }, (_, i) => {
  const v = i / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
})
function lab(r, g, b) {
  const channel = (v) => linear[Math.max(0, Math.min(255, Math.round(v)))]
  r = channel(r)
  g = channel(g)
  b = channel(b)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}
function distance(a, b) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
}
// Weighted farthest-point seeds reserve space for small contrasting accents.
function perceptualPalette(data, limit = 24) {
  const bins = new Map()
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue
    const key =
      ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3)
    if (!bins.has(key)) bins.set(key, [0, 0, 0, 0])
    const bin = bins.get(key)
    for (let c = 0; c < 3; c++) bin[c] += data[i + c] * data[i + 3]
    bin[3] += data[i + 3]
  }
  const samples = Array.from(bins.values(), (bin) => {
    const rgb = bin.slice(0, 3).map((v) => v / bin[3])
    return {
      rgb,
      value: lab(...rgb),
      weight: Math.sqrt(bin[3]),
      error: Infinity,
    }
  })
  if (!samples.length) return []
  const palette = []
  let next = samples.reduce((a, b) => (a.weight > b.weight ? a : b))
  while (palette.length < limit) {
    const seed = next.value
    palette.push(next.rgb)
    let max = 0
    for (const p of samples) {
      p.error = Math.min(p.error, distance(p.value, seed))
      const score = p.error * Math.sqrt(p.weight)
      if (score > max) {
        max = score
        next = p
      }
    }
    if (!max) break
  }
  for (let pass = 0; pass < 4; pass++) {
    const centers = palette.map((rgb) => lab(...rgb))
    const sums = palette.map(() => [0, 0, 0, 0])
    for (const p of samples) {
      let best = 0,
        min = Infinity
      for (let i = 0; i < centers.length; i++) {
        const d = distance(p.value, centers[i])
        if (d < min) {
          min = d
          best = i
        }
      }
      const sum = sums[best]
      for (let c = 0; c < 3; c++) sum[c] += p.rgb[c] * p.weight
      sum[3] += p.weight
    }
    sums.forEach((s, i) => {
      if (s[3]) palette[i] = s.slice(0, 3).map((v) => Math.round(v / s[3]))
    })
  }
  return palette.sort((a, b) => lab(...a)[0] - lab(...b)[0])
}

if (typeof module !== 'undefined')
  module.exports = { extract, quantize, reduce, perceptualPalette }
