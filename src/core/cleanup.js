// After grading and quantization, consolidate the palette first. Island and
// stroke decisions then use a frozen label map to avoid scan-order smearing.
function cleanupPixels(data, plan, ink) {
  const { w, h, keep, features, eyeLights } = plan
  const size = w * h
  const ids = new Uint16Array(size)
  const lookup = new Map(),
    colors = [null],
    freq = [0],
    labs = [null]
  const pinned = new Uint8Array(size),
    replaced = new Uint8Array(size)
  let visible = 0
  for (let i = 0; i < size; i++) {
    const k = i * 4
    if (!data[k + 3]) continue
    visible++
    const key = data[k] * 65536 + data[k + 1] * 256 + data[k + 2]
    let id = lookup.get(key)
    if (!id) {
      id = colors.length
      lookup.set(key, id)
      const rgb = [data[k], data[k + 1], data[k + 2]]
      colors.push(rgb)
      labs.push(lab(...rgb))
      freq.push(0)
    }
    ids[i] = id
    freq[id]++
    pinned[i] =
      data[k + 3] !== 255 || keep[i] || features?.[i] || eyeLights?.[i]
  }
  const before = lookup.size
  const count = freq.slice()
  let merged = 0,
    repaired = 0
  function replace(i, label) {
    replaced[i] = 1
    count[ids[i]]--
    count[label]++
    data.set(colors[label], 4 * i)
  }
  // Consolidate rare shades into an equally or more frequent shade. Rank in
  // descending frequency so a replacement never refers to a removed color.
  const rare = Math.max(3, Math.floor(visible * 0.006))
  const sorted = Array.from(lookup.values()).sort(
    (a, b) => freq[b] - freq[a] || a - b,
  )
  const anchors = []
  const map = new Uint16Array(colors.length)
  const nearInk = new Uint8Array(colors.length)
  const protectedColor = new Uint8Array(colors.length)
  for (let i = 0; i < size; i++) {
    if (ink[i]) nearInk[ids[i]] = 1
    if (pinned[i]) protectedColor[ids[i]] = 1
  }
  for (const id of sorted) {
    let best = 0
    let min = Infinity
    if (freq[id] <= rare && !protectedColor[id]) {
      for (const j of anchors) {
        if (nearInk[id] !== nearInk[j]) continue
        const d = distance(labs[id], labs[j])
        if (d < min) {
          best = j
          min = d
        }
      }
    }
    // Keep distinct light and dark endpoints even at low frequencies.
    const limit = nearInk[id] ? 0.035 : 0.045 + 0.021 * (1 - freq[id] / rare)
    if (
      best &&
      min < limit * limit &&
      Math.abs(labs[id][0] - labs[best][0]) < 0.052
    ) {
      map[id] = best
    } else anchors.push(id)
  }
  for (let i = 0; i < size; i++) {
    const c = map[ids[i]]
    if (c) {
      replace(i, c)
      ids[i] = c
      merged++
    }
  }
  for (let i = 1; i < count.length; i++) freq[i] = count[i]
  const seen = new Uint8Array(size)
  const queue = new Int32Array(size)
  const votes = new Uint32Array(colors.length)
  const maxArea = Math.min(8, Math.max(1, Math.floor(Math.sqrt(visible) / 20)))

  for (let i = 0; i < size; i++) {
    const id = ids[i]
    if (!id || seen[i]) continue
    let length = 1,
      locked = false
    seen[i] = 1
    queue[0] = i
    // Eight-connected islands preserve stair steps and diagonal strokes.
    for (let q = 0; q < length; q++) {
      const p = queue[q],
        x = p % w,
        y = Math.floor(p / w)
      if (pinned[p] || ink[p] || replaced[p]) locked = true
      for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++)
        for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) {
          const j = v * w + u
          if (!seen[j] && ids[j] === id) {
            queue[length++] = j
            seen[j] = 1
          }
        }
    }
    if (locked || length > maxArea) continue
    votes.fill(0)
    let total = 0,
      winner = 0,
      minX = w,
      maxX = 0,
      minY = h,
      maxY = 0
    for (let q = 0; q < length; q++) {
      const p = queue[q],
        x = p % w,
        y = Math.floor(p / w)
      minX = Math.min(x, minX)
      maxX = Math.max(x, maxX)
      minY = Math.min(y, minY)
      maxY = Math.max(y, maxY)
      for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++)
        for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) {
          const j = v * w + u,
            c = ids[j]
          if (c === id) continue
          const weight = x === u || y === v ? 2 : 1
          total += weight
          if (!c || ink[j] || data[4 * j + 3] !== 255 || freq[c] <= freq[id])
            continue
          votes[c] += weight
          if (votes[c] > votes[winner]) winner = c
        }
    }
    if (!winner || votes[winner] < Math.max(6, total * 0.55)) continue
    if (length >= 3 && Math.max(maxX - minX, maxY - minY) === length - 1)
      continue
    // Only collapse a weak shift in hue/value. A tiny eye highlight, star
    // or a saturated accent is allowed to be unique even on a huge canvas.
    const limit = freq[id] <= rare ? 0.108 : 0.078
    if (distance(labs[id], labs[winner]) > limit * limit) continue
    for (let q = 0; q < length; q++) replace(queue[q], winner)
    merged += length
  }
  // Repair a single weak gap between strokes only with support on both
  // sides and a matching color in the unmodified source. Never fill holes.
  // Closing one line must not leave a detached end on the other side.
  function strandsNeighbor(i, x, y) {
    const same = (j) =>
      data[4 * j + 3] &&
      data[4 * i] === data[4 * j] &&
      data[4 * i + 1] === data[4 * j + 1] &&
      data[4 * i + 2] === data[4 * j + 2]
    for (let v = y - 1; v <= y + 1; v++)
      for (let u = x - 1; u <= x + 1; u++) {
        const j = v * w + u
        if (j === i || !same(j)) continue
        let supported = false
        for (let yy = Math.max(0, v - 1); yy <= Math.min(h - 1, v + 1); yy++)
          for (
            let xx = Math.max(0, u - 1);
            xx <= Math.min(w - 1, u + 1);
            xx++
          ) {
            const p = yy * w + xx
            if (p !== i && p !== j && same(p)) supported = true
          }
        if (!supported) return true
      }
    return false
  }
  const directions = [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, -1],
  ]
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x,
        id = ids[i]
      if (!id || pinned[i] || ink[i] || replaced[i]) continue
      for (const [dx, dy] of directions) {
        if (
          x < 2 * dx ||
          x + 2 * dx >= w ||
          y < 2 * Math.abs(dy) ||
          y + 2 * Math.abs(dy) >= h
        )
          continue
        const d = dy * w + dx,
          a = i - d,
          b = i + d,
          c = ids[a]
        if (!ink[a] || !ink[b] || !c || c === id || c !== ids[b]) continue
        if (!ink[i - d * 2] && !ink[i + d * 2]) continue
        if (labs[c][0] >= labs[id][0] || distance(labs[c], labs[id]) > 0.0324)
          continue
        const raw = plan.rgb
        let mismatch = 0
        for (let k = 0; k < 3; k++)
          mismatch = Math.max(
            mismatch,
            Math.abs(raw[4 * i + k] - (raw[4 * a + k] + raw[4 * b + k]) / 2),
          )
        if (mismatch > 42 || strandsNeighbor(i, x, y)) continue
        replace(i, c)
        repaired++
        break
      }
    }
  return { before, after: count.filter((n) => n > 0).length, merged, repaired }
}
