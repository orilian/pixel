// Multi-scale evaluation of nagadomi's 24x24 LBP cascade. Coordinates
// returned in source pixels. Group overlapping windows to reject weak hits.
function detectAnimeFaces(image) {
  const c = document.createElement('canvas'),
    ctx = c.getContext('2d', { willReadFrequently: true })
  const hits = []
  for (
    let scale = Math.min(1, 720 / Math.max(image.width, image.height));
    scale * Math.min(image.width, image.height) >= 24;
    scale /= 1.065
  ) {
    const w = (c.width = Math.round(image.width * scale)),
      h = (c.height = Math.round(image.height * scale))
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, w, h)
    const raw = ctx.getImageData(0, 0, w, h).data,
      gray = new Uint8Array(w * h),
      hist = new Uint32Array(256)
    for (let i = 0; i < gray.length; i++) {
      gray[i] = Math.round(
        raw[4 * i] * 0.299 + raw[4 * i + 1] * 0.587 + raw[4 * i + 2] * 0.114,
      )
      hist[gray[i]]++
    }
    for (let i = 1; i < 256; i++) hist[i] += hist[i - 1]
    const stride = w + 1,
      sums = new Int32Array(stride * (h + 1))
    for (let y = 0; y < h; y++) {
      let row = 0
      for (let x = 0; x < w; x++) {
        row += Math.round((255 * hist[gray[y * w + x]]) / gray.length)
        sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row
      }
    }
    const block = (i, a, b) =>
      sums[i] - sums[i + a] - sums[i + b] + sums[i + a + b]
    for (let y = 0; y <= h - 24; y += w > 450 ? 2 : 1) {
      scan: for (let x = 0; x <= w - 24; x += w > 450 ? 2 : 1) {
        for (const [threshold, nodes] of animeCascade) {
          let score = 0
          for (const t of nodes) {
            const p = (y + t[1]) * stride + x + t[0],
              a = t[2],
              b = t[3] * stride
            const mid = block(p + a + b, a, b)
            let code = 0
            if (block(p, a, b) >= mid) code |= 128
            if (block(p + a, a, b) >= mid) code |= 64
            if (block(p + 2 * a, a, b) >= mid) code |= 32
            if (block(p + 2 * a + b, a, b) >= mid) code |= 16
            if (block(p + 2 * a + 2 * b, a, b) >= mid) code |= 8
            if (block(p + a + 2 * b, a, b) >= mid) code |= 4
            if (block(p + 2 * b, a, b) >= mid) code |= 2
            if (block(p + b, a, b) >= mid) code |= 1
            score += t[4 + (code >> 5)] & (1 << (code & 31)) ? t[12] : t[13]
          }
          if (score < threshold) continue scan
        }
        hits.push({ x: (x + 12) / scale, y: (y + 12) / scale, r: 12 / scale })
      }
    }
  }
  const groups = []
  for (const face of hits) {
    const g = groups.find(
      (o) =>
        Math.hypot(o.x - face.x, o.y - face.y) < o.r * 0.55 &&
        face.r / o.r < 1.65,
    )
    if (!g) {
      groups.push({ ...face, count: 1 })
      continue
    }
    g.count++
    for (const key of ['x', 'y', 'r']) g[key] += (face[key] - g[key]) / g.count
  }
  return groups
    .filter((g) => g.count >= 3)
    .sort((a, b) => b.count * b.r - a.count * a.r)
    .slice(0, 8)
}
// Local face coordinates survive layer translation and uniform rescaling.
// HRNet groups 5..10 are brows, 11..22 eyes, 23 nose and 24..27 mouth.
function featureBoxes(f) {
  if (!f.points) return null
  return [
    [5, 8],
    [8, 11],
    [11, 17],
    [17, 23],
    [23, 24],
    [24, 28],
  ].map(([start, end]) => {
    const part = f.points.slice(start, end)
    const xs = part.map((p) => p[0]),
      ys = part.map((p) => p[1])
    const x1 = Math.min(...xs),
      x2 = Math.max(...xs),
      y1 = Math.min(...ys),
      y2 = Math.max(...ys)
    const pad = Math.max(start < 11 ? 0.045 : 0.07, 0.6 / f.r)
    return {
      x: (x1 + x2) / 2,
      y: (y1 + y2) / 2,
      rx: (x2 - x1) / 2 + pad,
      ry: (y2 - y1) / 2 + pad,
    }
  })
}
// Place scarce contrast on the actual sampled features inside the face box.
// Dark strokes and highlights get protection from cleanup and local merging.
function faceDetails(plan, samples, n, faces) {
  const { w, h, rgb, keep } = plan
  plan.accent = null
  plan.features = new Uint8Array(w * h)
  plan.eyeLights = new Uint8Array(w * h)
  for (const f of faces) {
    const boxes = featureBoxes(f)
    for (
      let y = Math.max(0, Math.floor(f.y - f.r));
      y < Math.min(h, f.y + f.r);
      y++
    )
      for (
        let x = Math.max(0, Math.floor(f.x - f.r));
        x < Math.min(w, f.x + f.r);
        x++
      ) {
        const dx = (x + 0.5 - f.x) / f.r,
          dy = (y + 0.5 - f.y) / f.r
        if (!boxes && dx ** 2 + dy ** 2 > 1) continue
        const eye =
          Math.abs(dx) > 0.08 && Math.abs(dx) < 0.84 && dy > -0.52 && dy < 0.18
        const mouth = Math.abs(dx) < 0.43 && dy > 0.18 && dy < 0.8
        const feature = boxes?.findIndex(
          (b) => Math.abs(dx - b.x) <= b.rx && Math.abs(dy - b.y) <= b.ry,
        )
        if (boxes ? feature < 0 : !eye && !mouth) continue
        const i = y * w + x,
          k = 4 * i
        if (rgb[k + 3] < 90) continue
        if (boxes) {
          keep[i] = 1
          plan.features[i] = 1
        }
        let min = 256,
          max = -1,
          lo,
          hi,
          total = 0,
          count = 0
        for (let v = 0; v < n; v++)
          for (let u = 0; u < n; u++) {
            const j = 4 * ((y * n + v) * w * n + x * n + u)
            if (samples[j + 3] < 120) continue
            const l =
              0.3 * samples[j] + 0.6 * samples[j + 1] + 0.1 * samples[j + 2]
            total += l
            count++
            if (l < min) {
              min = l
              lo = j
            }
            if (l > max) {
              max = l
              hi = j
            }
          }
        if (max - min < (boxes ? 30 : 44)) continue
        const avg = total / count
        const target = avg - min > 1.25 * (max - avg) || avg < 98 ? lo : hi
        const mix = Math.min(0.52, (max - min) / 380)
        for (let c = 0; c < 3; c++)
          rgb[k + c] += mix * (samples[target + c] - rgb[k + c])
        keep[i] = 1
      }
    if (n > 1 && f.r >= 5) eyeAccents(plan, samples, n, f, boxes)
    if (boxes && f.r >= 4) separateEyes(plan, f, boxes)
  }
}
// At sprite scale an eye can be only two cells wide. Separate the
// brightest and darkest existing samples when they actually differ.
function separateEyes(plan, f, boxes) {
  const { rgb, w, h } = plan
  for (const box of boxes.slice(2, 4)) {
    const cx = f.x + box.x * f.r,
      cy = f.y + box.y * f.r
    const r = Math.max(0.9, box.rx * f.r - 0.35),
      s = Math.max(0.9, box.ry * f.r - 0.25)
    let light = -1,
      shade = -1,
      hi = -1,
      lo = 256
    for (
      let y = Math.max(0, Math.ceil(cy - s - 0.5));
      y <= Math.min(h - 1, cy + s - 0.5);
      y++
    )
      for (
        let x = Math.max(0, Math.ceil(cx - r - 0.5));
        x <= Math.min(w - 1, cx + r - 0.5);
        x++
      ) {
        const i = y * w + x,
          k = i * 4
        if (rgb[k + 3] < 140) continue
        const l = 0.3 * rgb[k] + 0.6 * rgb[k + 1] + 0.1 * rgb[k + 2]
        if (l > hi) {
          hi = l
          light = i
        }
        if (l < lo) {
          lo = l
          shade = i
        }
      }
    if (hi - lo < 35 || lo > 125 || hi < 95) continue
    plan.eyeLights[light] = 1
    plan.eyeLights[shade] = 2
  }
}
// Look for two chromatic patches at similar heights, each next to a
// dark line. A failed match leaves the original colors untouched.
function eyeAccents(plan, src, n, f, boxes) {
  const { w, h, rgb, keep } = plan,
    sw = w * n,
    sh = h * n
  const eyes = []
  for (const side of [-1, 1]) {
    const box = boxes?.[side < 0 ? 2 : 3]
    const cx = box?.x ?? side * 0.36,
      cy = box?.y ?? -0.14,
      rx = box?.rx ?? 0.2,
      ry = box?.ry ?? 0.24
    let best = null
    const radius = Math.max(1, Math.round(f.r * n * 0.09))
    for (
      let y = Math.max(radius, Math.floor((f.y + (cy - ry) * f.r) * n));
      y < Math.min(sh - radius, (f.y + (cy + ry) * f.r) * n);
      y++
    ) {
      for (
        let x = Math.max(radius, Math.floor((f.x + (cx - rx) * f.r) * n));
        x < Math.min(sw - radius, (f.x + (cx + rx) * f.r) * n);
        x++
      ) {
        const k = (y * sw + x) * 4
        if (src[k + 3] < 128) continue
        const r = src[k],
          g = src[k + 1],
          b = src[k + 2],
          v = Math.max(r, g, b),
          chroma = v - Math.min(r, g, b)
        if (chroma < 76 || v < 100) continue
        let low = 255
        for (let j = 1; j <= radius; j++)
          low = Math.min(low, src[k - j * sw * 4 + 1])
        if (low > 85) continue
        const score =
          chroma - 0.28 * low - 60 * Math.abs((x / n - f.x) / f.r - cx)
        if (!best || score > best.score)
          best = { x, y, score, color: [r, g, b] }
      }
    }
    if (!best) return
    eyes.push(best)
  }
  if (
    Math.abs(eyes[0].y - eyes[1].y) > f.r * n * 0.28 ||
    eyes[0].color.some((c, j) => Math.abs(eyes[1].color[j] - c) > 75)
  )
    return
  for (const eye of eyes) {
    const i = Math.floor(eye.y / n) * w + Math.floor(eye.x / n)
    rgb.set(eye.color, i * 4)
    keep[i] = 1
  }
  if (!plan.accent) plan.accent = eyes[0].color
}
// Collapse locally similar colors to an existing neighboring color, without
// inventing gradients or averaging across a silhouette.
function flattenColors(data, w, h, plan, ink) {
  const copy = data.slice()
  for (let i = 0; i < w * h; i++) {
    const k = i * 4
    if (!copy[k + 3] || plan?.keep[i] || ink?.[i]) continue
    const x = i % w,
      y = Math.floor(i / w)
    const votes = new Map()
    let best = 0,
      winner = k,
      own = 0
    for (let b = Math.max(0, y - 2); b <= Math.min(h - 1, y + 2); b++)
      for (let a = Math.max(0, x - 2); a <= Math.min(w - 1, x + 2); a++) {
        const p = (b * w + a) * 4
        if (!copy[p + 3] || ink?.[p / 4]) continue
        const d =
          (copy[k] - copy[p]) ** 2 +
          (copy[k + 1] - copy[p + 1]) ** 2 +
          (copy[k + 2] - copy[p + 2]) ** 2
        if (d > 3300) continue
        const code = (copy[p] << 16) | (copy[p + 1] << 8) | copy[p + 2]
        const v =
          (votes.get(code) || 0) +
          (Math.abs(b - y) + Math.abs(a - x) <= 1 ? 2 : 1)
        votes.set(code, v)
        if (!d) own = v
        if (v > best) {
          best = v
          winner = p
        }
      }
    if (best > own + 2)
      for (let c = 0; c < 3; c++) data[k + c] = copy[winner + c]
  }
}
