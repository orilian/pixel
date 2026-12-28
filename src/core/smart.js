// Grid-anchored superpixels. Each output cell owns one centroid, which can
// move within a quarter of its cell. Alpha is a separate coverage signal.
const Smart = (() => {
  const light = (a, k) => a[k] * 0.299 + a[k + 1] * 0.587 + a[k + 2] * 0.114
  const colorDiff = (a, i, j) =>
    Math.max(
      Math.abs(a[i] - a[j]),
      Math.abs(a[i + 1] - a[j + 1]),
      Math.abs(a[i + 2] - a[j + 2]),
    )
  function superpixels(src, w, h, n, base) {
    if (n === 1) return base.slice()
    const width = w * n,
      height = h * n,
      size = w * h
    const centers = Float32Array.from(base)
    const xy = new Float32Array(size * 2)
    const sums = new Float32Array(size * 6)
    // Seed from the inner half to avoid initial colors straddling boundaries.
    for (let i = 0; i < size; i++) {
      const x = i % w,
        y = Math.floor(i / w)
      xy[i * 2] = x + 0.5
      xy[i * 2 + 1] = y + 0.5
      let count = 0
      for (let dy = Math.floor(n / 4); dy < n - Math.floor(n / 4); dy++) {
        for (let dx = Math.floor(n / 4); dx < n - Math.floor(n / 4); dx++) {
          const k = ((y * n + dy) * width + x * n + dx) * 4
          const a = src[k + 3]
          for (let c = 0; c < 3; c++) sums[i * 6 + c] += src[k + c] * a
          count += a
        }
      }
      if (count)
        for (let c = 0; c < 3; c++)
          centers[i * 4 + c] =
            (0.75 * sums[i * 6 + c]) / count + 0.25 * base[i * 4 + c]
    }
    for (let pass = 0; pass < 3; pass++) {
      sums.fill(0)
      for (let y = 0; y < height; y++) {
        const py = (y + 0.5) / n,
          top = Math.max(0, Math.floor(py - 0.5)),
          bottom = Math.min(h - 1, Math.floor(py + 0.5))
        for (let x = 0; x < width; x++) {
          const k = (y * width + x) * 4,
            a = src[k + 3]
          if (!a) continue
          const px = (x + 0.5) / n,
            left = Math.max(0, Math.floor(px - 0.5)),
            right = Math.min(w - 1, Math.floor(px + 0.5))
          let best = Infinity,
            owner = -1
          for (let v = top; v <= bottom; v++)
            for (let u = left; u <= right; u++) {
              const i = v * w + u,
                j = i * 4
              if (!base[j + 3]) continue
              const dc =
                0.3 * (src[k] - centers[j]) ** 2 +
                0.55 * (src[k + 1] - centers[j + 1]) ** 2 +
                0.15 * (src[k + 2] - centers[j + 2]) ** 2
              const d =
                (px - xy[2 * i]) ** 2 +
                (py - xy[2 * i + 1]) ** 2 +
                Math.min(1.05, dc / 7500)
              if (d < best) {
                best = d
                owner = i
              }
            }
          if (owner < 0) continue
          const off = owner * 6
          for (let c = 0; c < 3; c++) sums[off + c] += a * src[k + c]
          sums[off + 3] += a
          sums[off + 4] += a * px
          sums[off + 5] += a * py
        }
      }
      for (let i = 0; i < size; i++) {
        const off = i * 6,
          mass = sums[off + 3]
        if (!mass) continue
        for (let c = 0; c < 3; c++) centers[i * 4 + c] = sums[off + c] / mass
        for (let d = 0; d < 2; d++) {
          const anchor = (d ? Math.floor(i / w) : i % w) + 0.5
          xy[2 * i + d] =
            anchor +
            Math.max(
              -0.24,
              Math.min(0.24, (sums[off + 4 + d] / mass - anchor) * 0.65),
            )
        }
      }
    }
    return new Uint8ClampedArray(centers)
  }
  // Preserve small, coherent extrema (pupils, glints and thin lines). Require
  // contrast on both sides and several supporting source samples.
  function accents(src, w, h, n, base, out) {
    const keep = new Uint8Array(w * h)
    const stride = w * n
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x,
          k = i * 4
        if (base[k + 3] < 96) continue
        const l = light(base, k)
        let dark = 0,
          bright = 0
        for (const step of [
          x && x < w - 1 ? 4 : 0,
          y && y < h - 1 ? w * 4 : 0,
        ]) {
          if (!step || base[k - step + 3] < 96 || base[k + step + 3] < 96)
            continue
          const a = light(base, k - step),
            b = light(base, k + step)
          dark = Math.max(dark, Math.min(a, b) - l)
          bright = Math.max(bright, l - Math.max(a, b))
        }
        if (Math.max(dark, bright) < 13) continue
        const sign = dark > bright ? -1 : 1
        if (Math.max(dark, bright) > 35) keep[i] = 1
        if (n === 1) continue
        let count = 0,
          r = 0,
          g = 0,
          b = 0
        for (let v = 0; v < n; v++)
          for (let u = 0; u < n; u++) {
            const p = ((y * n + v) * stride + x * n + u) * 4
            if (src[p + 3] < 96 || (light(src, p) - l) * sign < 40) continue
            count++
            r += src[p]
            g += src[p + 1]
            b += src[p + 2]
          }
        if (count < Math.max(2, n * n * 0.105)) continue
        const target = [r / count, g / count, b / count]
        const gain = Math.min(0.82, 0.3 + Math.max(dark, bright) / 110)
        if ((light(target, 0) - light(out, k)) * sign > 0)
          for (let c = 0; c < 3; c++)
            out[k + c] += gain * (target[c] - out[k + c])
        keep[i] = 1
      }
    return keep
  }

  // Look for thin strokes that run along several subpixels. A line may lie
  // exactly on a grid boundary, so test both flanks across cell boundaries.
  function ridges(src, w, h, n, out, keep) {
    if (n < 5) return
    const stride = w * n
    const span = Math.floor(n * 0.45)
    for (let axis = 0; axis < 2; axis++) {
      const rows = (axis ? w : h) * n,
        cols = axis ? h : w
      const step = axis ? stride : 1
      const means = new Float32Array(rows * 4)
      for (let col = 0; col < cols; col++) {
        means.fill(0)
        for (let j = 0; j < rows; j++) {
          let k = 4 * (axis ? col * n * stride + j : j * stride + col * n)
          for (let d = 0; d < n; d++, k += 4) {
            for (let c = 0; c < 4; c++) means[4 * j + c] += src[k + c] / n
          }
        }
        for (let j = span; j < rows - span; j++) {
          const k = j * 4
          if (
            means[k + 3] < 245 ||
            means[k + 3 - 4 * span] < 245 ||
            means[k + 3 + 4 * span] < 245
          )
            continue
          const value = light(means, k)
          if (light(means, k - 4) <= value || light(means, k + 4) < value)
            continue
          const contrast =
            Math.min(light(means, k - 4 * span), light(means, k + 4 * span)) -
            value
          if (contrast < 44) continue
          const row = Math.floor(j / n)
          const i = axis ? col * w + row : row * w + col
          if (light(out, i * 4) - value < 28) continue
          const gain = Math.min(0.86, 0.44 + contrast / 245)
          for (let c = 0; c < 3; c++)
            out[i * 4 + c] += gain * (means[k + c] - out[i * 4 + c])
          keep[i] = 1
        }
      }
    }
  }
  function prepare(src, w, h, n, base) {
    const rgb = superpixels(src, w, h, n, base)
    const keep = accents(src, w, h, n, base, rgb)
    ridges(src, w, h, n, rgb, keep)
    // Snap coverage only for cutouts containing clear and opaque regions.
    let clear = 0,
      solid = 0,
      partial = 0
    for (let k = 3; k < src.length; k += 4) {
      if (!src[k]) clear++
      else if (src[k] === 255) solid++
      else partial++
    }
    const cutout = clear > 0 && solid > 0 && partial < 0.15 * (solid + partial)
    if (cutout) {
      for (let i = 0; i < w * h; i++) {
        const k = i * 4 + 3,
          x = i % w,
          y = Math.floor(i / w)
        const a = base[k]
        let fill = a >= 128
        if (a > 24 && a < 192) {
          const left = x ? base[k - 4] : 0,
            right = x < w - 1 ? base[k + 4] : 0
          const top = y ? base[k - 4 * w] : 0,
            bottom = y < h - 1 ? base[k + 4 * w] : 0
          // Stabilize single-cell bumps and dips in a nearly straight edge.
          if (
            Math.max(left, right) < 128 &&
            Math.max(top, bottom) >= 192 &&
            a < 152
          )
            fill = false
          if (
            Math.max(top, bottom) < 128 &&
            Math.max(left, right) >= 192 &&
            a < 152
          )
            fill = false
          if (Math.min(left, right) >= 152 || Math.min(top, bottom) >= 152)
            fill = true
          if (Math.max(left, right) < 24 && Math.min(top, bottom) > 24)
            fill = true
          if (Math.max(top, bottom) < 24 && Math.min(left, right) > 24)
            fill = true
        }
        rgb[k] = fill ? 255 : 0
      }
      if (!rgb.some((a, k) => k % 4 === 3 && a))
        for (let k = 3; k < rgb.length; k += 4) rgb[k] = base[k]
    }
    return { rgb, keep, cutout, w, h }
  }
  // Find exterior background via a border-connected flood. For photos the
  // border rarely has a dominant color; then use local edge evidence instead.
  function mask(data, w, h, cutout) {
    const size = w * h,
      outside = new Uint8Array(size),
      q = new Int32Array(size)
    let head = 0,
      tail = 0
    const border = []
    for (let i = 0; i < size; i++)
      if (i < w || i >= size - w || i % w === 0 || i % w === w - 1)
        border.push(i)
    let bg = -1
    if (!cutout) {
      let votes = 0
      for (const i of border) {
        if (data[4 * i + 3] < 240) continue
        if (!votes) bg = i * 4
        votes += colorDiff(data, bg, i * 4) < 22 ? 1 : -1
      }
      if (
        bg < 0 ||
        border.filter(
          (i) => data[i * 4 + 3] > 240 && colorDiff(data, bg, i * 4) < 24,
        ).length <
          border.length * 0.72
      )
        return null
    }
    function visit(i) {
      if (
        outside[i] ||
        (cutout ? data[4 * i + 3] > 0 : colorDiff(data, bg, i * 4) > 34)
      )
        return
      outside[i] = 1
      q[tail++] = i
    }
    for (const i of border) visit(i)
    while (head < tail) {
      const i = q[head++]
      if (i % w) visit(i - 1)
      if (i % w < w - 1) visit(i + 1)
      if (i >= w) visit(i - w)
      if (i < size - w) visit(i + w)
    }
    return tail && tail < size ? outside : null
  }
  function stroke(plan, mode) {
    const { rgb, w, h, keep, cutout } = plan
    const data = rgb.slice()
    const ink = new Uint8Array(w * h)
    if (mode === 'off') return { data, ink, kind: 'off' }
    const outside = mask(rgb, w, h, cutout)
    const bold = mode === 'bold'
    for (let i = 0; i < w * h; i++) {
      const k = i * 4,
        x = i % w,
        y = Math.floor(i / w)
      if (outside) {
        if (!outside[i]) continue
        const neighbors = []
        if (x) neighbors.push(i - 1)
        if (x < w - 1) neighbors.push(i + 1)
        if (y) neighbors.push(i - w)
        if (y < h - 1) neighbors.push(i + w)
        const edge = neighbors.find((j) => !outside[j] && rgb[j * 4 + 3] >= 128)
        if (edge === undefined) continue
        // Spend a background pixel, never an eye, ear tip or thin limb.
        const j = edge * 4
        for (let c = 0; c < 3; c++)
          data[k + c] = bold
            ? [24, 20, 37][c]
            : [26, 20, 39][c] + rgb[j + c] * 0.19
        data[k + 3] = 255
        ink[i] = 1
      } else if (!cutout && rgb[k + 3] > 160 && !keep[i]) {
        // One-sided ridge: only shade the darker bank of a sustained edge.
        const l = light(rgb, k)
        if (l < 36 || l > 192) continue
        let contrast = 0
        for (const step of [1, -1, w, -w]) {
          if (
            (step === 1 && x === w - 1) ||
            (step === -1 && !x) ||
            (step === w && y === h - 1) ||
            (step === -w && !y)
          )
            continue
          const j = i + step
          if (rgb[4 * j + 3] < 160) continue
          const delta = light(rgb, j * 4) - l
          if (delta < 48) continue
          const vertical = Math.abs(step) === 1
          const side = vertical ? w : 1
          for (const d of [-side, side]) {
            if (
              d < 0 ? !(vertical ? y : x) : vertical ? y === h - 1 : x === w - 1
            )
              continue
            if (light(rgb, (j + d) * 4) - light(rgb, (i + d) * 4) > 30)
              contrast = Math.max(contrast, delta)
          }
        }
        if (!contrast) continue
        const factor =
          1 - Math.min(bold ? 0.63 : 0.38, contrast * (bold ? 0.006 : 0.0035))
        for (let c = 0; c < 3; c++) data[k + c] *= factor
        ink[i] = 1
      }
    }
    return { data, ink, kind: outside ? 'outer' : cutout ? 'none' : 'local' }
  }
  // Merge weak isolated colors and repair a one-cell gap when opposite
  // neighbors agree. Never replace marked accents, outlines or transparency.
  function clean(data, plan, ink) {
    const { w, h, keep } = plan,
      copy = data.slice()
    for (let i = 0; i < w * h; i++) {
      const k = i * 4
      if (!copy[k + 3] || keep[i] || ink[i]) continue
      const x = i % w,
        y = Math.floor(i / w)
      let best = -1,
        votes = 0
      const near = []
      for (let b = Math.max(0, y - 1); b <= Math.min(y + 1, h - 1); b++)
        for (let a = Math.max(0, x - 1); a <= Math.min(x + 1, w - 1); a++) {
          const j = b * w + a
          if (j !== i && copy[j * 4 + 3] && !ink[j]) near.push(j * 4)
        }
      if (near.some((j) => colorDiff(copy, j, k) === 0)) continue
      for (const p of near) {
        const count = near.filter((j) => !colorDiff(copy, p, j)).length
        if (count > votes) {
          best = p
          votes = count
        }
      }
      if (best < 0) continue
      const pair = near.some(
        (j) =>
          !colorDiff(copy, best, j) &&
          near.includes(2 * k - j) &&
          !colorDiff(copy, j, 2 * k - j),
      )
      if ((votes >= 4 || pair) && colorDiff(copy, best, k) < (pair ? 46 : 30))
        for (let c = 0; c < 3; c++) data[k + c] = copy[best + c]
    }
  }
  return { prepare, stroke, clean }
})()
if (typeof module !== 'undefined') module.exports = Smart
