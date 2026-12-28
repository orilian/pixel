// Style profiles describe how a pixel is grouped, lit and outlined. Neither
// sprite fragments nor patches from the reference are pasted onto the source.
const StyleLab = (() => {
  const bound = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
  const lum = (data, k) =>
    0.27 * data[k] + 0.64 * data[k + 1] + 0.09 * data[k + 2]
  const rgb = (s) =>
    s.split(' ').map((hex) => hex.match(/../g).map((v) => parseInt(v, 16)))
  const styles = {
    town: {
      name: '晴日小镇',
      info: '暖色细线 · 大色块 · 浅阴影',
      levels: 5,
      contrast: 0.89,
      lift: 26,
      line: 0.34,
      rim: 9,
      grain: 0,
      merge: 1.16,
      colors: rgb(
        '433350 704455 a45b50 eb754c fca657 ffe386 fff3ce fffff0 55705b 79ac55 b7d965 346985 54b6ba 85ddec 4d52a4 8384cb c4b0e4 eb8caa ffae94 9b755a d39b6a ffcd9d 93aaba d9e4df',
      ),
    },
    arcade: {
      name: '街机对决',
      info: '冷紫暗部 · 硬切明暗 · 强轮廓',
      levels: 4,
      contrast: 1.21,
      lift: -2,
      line: 0.91,
      rim: 24,
      grain: 0,
      merge: 0.91,
      colors: rgb(
        '140f23 342044 4b285e 77345e 99243e e6393f ff7545 ffb666 fff58a fffee0 293069 2e59b1 4196df 7ae7ff 185455 23a584 69e791 674636 9c5148 e58460 ffc592 806491 b096c4 f3d8f2',
      ),
    },
    alloy: {
      name: '钢铁前线',
      info: '橄榄灰阶 · 暖铜高光 · 金属亮边',
      levels: 8,
      contrast: 1.1,
      lift: -5,
      line: 0.62,
      rim: 53,
      grain: 14,
      merge: 0.72,
      colors: rgb(
        '16191c 302b29 48423a 655640 937349 c2965e fac881 fff7ce 2b3931 505839 75804c a4a664 ccd187 344150 576573 889895 b9c1af e5e1cb 673334 a3412c da6531 f49e4c 367477 70cbd3',
      ),
    },
  }
  // Integer zoom in screenshots concentrates hard edges on one grid phase.
  function gridSize({ data, width: w, height: h }) {
    const axes = [new Uint32Array(w), new Uint32Array(h)]
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = (y * w + x) * 4
        for (let a = 0; a < 2; a++) {
          const pos = a ? y : x
          if (!pos) continue
          const j = k - (a ? w : 1) * 4
          if (
            Math.abs(data[k + 3] - data[j + 3]) > 90 ||
            (data[k + 3] &&
              data[j + 3] &&
              Math.abs(lum(data, j) - lum(data, k)) > 22)
          )
            axes[a][pos]++
        }
      }
    for (let n = 12; n > 1; n--) {
      if (
        axes.every((axis) => {
          const bins = new Uint32Array(n)
          let total = 0,
            edges = 0
          axis.forEach((count, i) => {
            bins[i % n] += count
            total += count
            if (count) edges++
          })
          return edges >= 6 && Math.max(...bins) > 0.87 * total
        })
      )
        return n
    }
    return 1
  }
  function measure(frame) {
    const { data, width: w, height: h } = frame,
      step = gridSize(frame)
    const start = step >> 1,
      hist = new Uint32Array(256),
      bins = new Map()
    let count = 0,
      pairs = 0,
      same = 0,
      edge = 0,
      texture = 0,
      shadows = 0
    for (let y = start; y < h; y += step)
      for (let x = start; x < w; x += step) {
        const k = (y * w + x) * 4
        if (data[k + 3] < 100) continue
        count++
        const l = lum(data, k)
        hist[Math.round(l)]++
        if (l < 72) shadows++
        const id =
          ((data[k] >> 3) << 10) |
          ((data[k + 1] >> 3) << 5) |
          (data[k + 2] >> 3)
        let entry = bins.get(id)
        if (!entry) {
          entry = [data[k], data[k + 1], data[k + 2], 0]
          bins.set(id, entry)
        }
        entry[3]++
        for (const offset of [
          x >= step ? step * 4 : 0,
          y >= step ? step * w * 4 : 0,
        ]) {
          if (!offset || data[k - offset + 3] < 100) continue
          const other = lum(data, k - offset),
            gap = Math.abs(l - other)
          pairs++
          if (
            gap < 7 &&
            Math.abs(data[k] - data[k - offset]) < 14 &&
            Math.abs(data[k + 2] - data[k - offset + 2]) < 14
          )
            same++
          if (gap > 53 && Math.min(l, other) < 84) edge++
          if (gap > 12 && gap < 44) texture++
        }
      }
    if (count < 8 || bins.size < 2)
      throw Error('参考图需要至少两种可见颜色，请换一张有代表性的像素画。')
    const tone = [0.06, 0.25, 0.5, 0.75, 0.94].map((q) => {
      let sum = 0
      for (let i = 0; i < 256; i++) {
        sum += hist[i]
        if (sum >= count * q) return i
      }
      return 255
    })
    return {
      step,
      tone,
      flat: same / Math.max(1, pairs),
      edge: edge / Math.max(1, pairs),
      grain: texture / Math.max(1, pairs),
      dark: shadows / count,
      samples: Array.from(bins.values())
        .sort((a, b) => b[3] - a[3])
        .slice(0, 768)
        .map(([r, g, b, n]) => [r, g, b, n / count]),
    }
  }
  // Weighted farthest-point selection keeps RGB values present in the input.
  function choose(samples, limit) {
    const pool = samples.map((s) => ({
      color: s.slice(0, 3),
      weight: s[3] ** 0.43,
      d: Infinity,
    }))
    const result = []
    let best = pool.reduce((a, b) => (a.weight >= b.weight ? a : b))
    while (result.length < limit && best) {
      const chosen = best.color
      result.push(chosen)
      let score = 0
      best = null
      for (const p of pool) {
        const a = p.color
        p.d = Math.min(
          p.d,
          0.3 * (a[0] - chosen[0]) ** 2 +
            0.55 * (a[1] - chosen[1]) ** 2 +
            0.15 * (a[2] - chosen[2]) ** 2,
        )
        if (p.d > 55 && p.weight * p.d > score) {
          score = p.weight * p.d
          best = p
        }
      }
    }
    return result
  }
  function learn(frames) {
    const items = frames.map(measure)
    const mean = (fn) =>
      Math.round(
        (items.reduce((a, b) => a + fn(b), 0) / items.length) * 10000,
      ) / 10000
    return {
      count: items.length,
      grid: items.map((s) => s.step),
      tone: items[0].tone.map((_, i) => Math.round(mean((s) => s.tone[i]))),
      flat: mean((s) => s.flat),
      edge: mean((s) => s.edge),
      grain: mean((s) => s.grain),
      dark: mean((s) => s.dark),
      colors: choose(
        items.flatMap((s) => s.samples),
        32,
      ),
    }
  }
  function profile(state) {
    const p = state.reference
    if (state.style === 'ref' && p)
      return {
        colors: p.colors,
        levels: Math.round(bound(9 - 6 * p.flat, 3, 9)),
        contrast: bound((p.tone[4] - p.tone[0]) / 165, 0.75, 1.3),
        lift: (p.tone[2] - 128) * 0.27,
        line: bound(p.edge * 4 + p.dark * 0.8, 0.08, 0.93),
        rim: bound(4 + 80 * p.edge, 4, 34),
        grain: bound((p.grain - 0.22) * 34, 0, 10),
        merge: 0.5 + p.flat * 0.9,
        tone: p.tone,
      }
    return styles[state.style]
  }
  // Filter similar tones before banding. Narrow line art, facial landmarks
  // and transparent pixels must not bleed into adjacent regions.
  function group(data, w, h, amount, plan, ink) {
    if (amount <= 0) return
    const src = data.slice()
    const radius2 = (36 + amount * 48) ** 2
    for (let i = 0; i < w * h; i++) {
      const k = i * 4
      if (!src[k + 3] || ink?.[i] || plan?.features?.[i]) continue
      const x = i % w,
        y = Math.floor(i / w)
      let sum = 0,
        r = 0,
        g = 0,
        b = 0
      for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++)
        for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) {
          const j = v * w + u,
            q = j * 4
          if (i === j || !src[q + 3] || ink?.[j] || plan?.features?.[j])
            continue
          const dr = src[q] - src[k],
            dg = src[q + 1] - src[k + 1],
            db = src[q + 2] - src[k + 2]
          const diff =
            (dr * dr * 0.3 + dg * dg * 0.55 + db * db * 0.15) / radius2
          if (diff >= 1) continue
          const weight = (1 - diff) * (v === y || u === x ? 2 : 1)
          sum += weight
          r += dr * weight
          g += dg * weight
          b += db * weight
        }
      const blend = Math.min(1, amount * 1.45) / (sum + (plan?.keep[i] ? 5 : 1))
      data[k] += r * blend
      data[k + 1] += g * blend
      data[k + 2] += b * blend
    }
  }
  function grade(data, w, h, p, state, plan, ink) {
    const mix = state.weight / 100
    if (!mix || state.paletteOnly) return
    group(data, w, h, (p.merge * state.clean * mix) / 100, plan, ink)
    const source = data.slice(),
      size = w * h,
      L = new Float32Array(size)
    for (let i = 0; i < size; i++) L[i] = lum(source, i * 4)
    const town = state.style === 'town',
      arcade = state.style === 'arcade',
      alloy = state.style === 'alloy'
    for (let i = 0; i < size; i++) {
      const k = i * 4
      if (!source[k + 3]) continue
      const x = i % w,
        y = Math.floor(i / w),
        l = L[i]
      const sample = (j) => (source[j * 4 + 3] ? L[j] : l)
      const top = y ? sample(i - w) : l,
        left = x ? sample(i - 1) : l,
        right = x + 1 < w ? sample(i + 1) : l,
        bottom = y + 1 < h ? sample(i + w) : l
      const flank = Math.max(top, left, right, bottom) - l
      const rim = l - Math.min(top, left)
      const accent = plan?.keep[i]
      let value = (l - 128) * p.contrast + 128 + p.lift
      if (p.tone) {
        const t = bound(l / 255) * 3.999,
          idx = Math.floor(t)
        value =
          0.55 * value +
          0.45 * (p.tone[idx] + (p.tone[idx + 1] - p.tone[idx]) * (t - idx))
      }
      const scale = 255 / (p.levels - 1)
      const step = Math.round(value / scale) * scale
      value += (step - value) * (accent ? 0.16 : 0.54)
      if (ink?.[i])
        value = town ? Math.max(54, value) : Math.min(value, arcade ? 22 : 43)
      else if (!accent) {
        if (flank > 42 && l < 150)
          value -= p.line * Math.min(66, (flank - 38) * 0.64)
        if (rim > 42 && l > 105 && l >= bottom)
          value += p.rim * bound((rim - 35) / 90)
        if (
          p.grain &&
          l > 72 &&
          l < 186 &&
          Math.abs(l - (top + left + right + bottom) / 4) > 12
        )
          value += ((x + 2 * y) % 4 === 0 ? 1 : -0.25) * p.grain
      }
      if (plan?.features?.[i]) {
        // Retain contrast when a light reference palette compresses darks.
        value = 0.55 * l + 0.45 * value
        if (l < 92) value -= 24
        if (l > 165) value += 12
        if (plan.eyeLights?.[i] === 1) value = Math.max(215, value)
        if (plan.eyeLights?.[i] === 2) value = Math.min(35, value)
      }
      const chroma = town ? 1.08 : arcade ? 1.33 : alloy ? 0.76 : 1
      const shadow = bound(1 - l / 155)
      const tint = town
        ? [10, 4, 4]
        : arcade
          ? [8, -9, 36]
          : alloy
            ? [2, 9, -4]
            : [0, 0, 0]
      for (let c = 0; c < 3; c++) {
        const v = value + (source[k + c] - l) * chroma + tint[c] * shadow
        data[k + c] = source[k + c] + (v - source[k + c]) * mix
      }
    }
  }
  function palette(p, state, base, limit) {
    let colors = p.colors
    if (colors.length > limit)
      colors = choose(
        colors.map((v, i) => [...v, 1 / (1 + i * 0.13)]),
        limit,
      )
    colors = colors.slice().sort((a, b) => lum(a, 0) - lum(b, 0))
    if (state.weight >= 100) return colors
    if (!state.weight) return base
    const t = state.weight / 100
    return base.map((color, i) => {
      let pick = colors[0],
        best = Infinity
      for (const target of colors) {
        const d =
          (color[0] - target[0]) ** 2 +
          (color[1] - target[1]) ** 2 +
          (color[2] - target[2]) ** 2
        if (d < best) {
          best = d
          pick = target
        }
      }
      return color.map((v, c) => Math.round(v + (pick[c] - v) * t))
    })
  }
  // Build a local palette per moving window. Neighbors vote for existing
  // colors; a weaker isolated tone may join a coherent cluster. No new hues.
  function cluster(data, w, h, colors, plan, ink, amount) {
    if (!(amount > 0) || !colors.length) return
    const code = (a, k) => (a[k] << 16) | (a[k + 1] << 8) | a[k + 2]
    const index = new Map(colors.map((c, i) => [code(c, 0), i]))
    const n = colors.length,
      labels = new Int16Array(w * h).fill(-1)
    for (let k = 0; k < data.length; k += 4)
      if (data[k + 3]) labels[k / 4] = index.get(code(data, k)) ?? -1
    const dist = new Float32Array(n * n)
    colors.forEach((a, i) =>
      colors.forEach((b, j) => {
        dist[i * n + j] =
          0.32 * (a[0] - b[0]) ** 2 +
          0.5 * (a[1] - b[1]) ** 2 +
          0.18 * (a[2] - b[2]) ** 2
      }),
    )
    const votes = new Uint16Array(n),
      touch = new Uint8Array(n)
    const threshold = (20 + 56 * amount) ** 2
    for (let pass = 0; pass < (amount > 0.66 ? 2 : 1); pass++) {
      const prev = labels.slice()
      for (let i = 0; i < prev.length; i++) {
        const id = prev[i]
        if (id < 0 || ink?.[i] || plan?.features?.[i]) continue
        votes.fill(0)
        touch.fill(0)
        const x = i % w,
          y = Math.floor(i / w)
        for (let v = Math.max(0, y - 2); v <= Math.min(h - 1, y + 2); v++)
          for (let u = Math.max(0, x - 2); u <= Math.min(w - 1, x + 2); u++) {
            const j = v * w + u,
              q = prev[j]
            if (q < 0 || j === i || ink?.[j]) continue
            const r = (x - u) ** 2 + (y - v) ** 2
            votes[q] += r === 1 ? 5 : r === 2 ? 3 : 1
            if (r <= 2) touch[q]++
          }
        if (touch[id] >= 4) continue
        // Soft local budget: prefer the most supported 4–8 tones in
        // this overlapping patch. Keep continuous accents even over budget.
        let stronger = 0
        for (let j = 0; j < n; j++) if (votes[j] > votes[id]) stronger++
        const rare = stronger >= Math.max(4, Math.round(8 - amount * 5))
        const protectedLine = plan?.keep[i] && touch[id] >= 2
        if (protectedLine) continue
        let best = id,
          score =
            (votes[id] + (touch[id] ? 6 : 1)) * (rare ? 0.58 : 1) +
            (plan?.keep[i] ? 5 : 0)
        for (let j = 0; j < n; j++) {
          if (touch[j] < 2 || j === id || votes[j] <= votes[id]) continue
          const d = dist[id * n + j]
          if (d > threshold) continue
          const support =
            votes[j] * (1 - (0.82 * d) / threshold) * Math.min(1, amount * 1.7)
          if (support > score) {
            best = j
            score = support
          }
        }
        if (best !== id) {
          labels[i] = best
          data.set(colors[best], i * 4)
        }
      }
    }
  }
  return { styles, measure, learn, profile, grade, palette, cluster }
})()
if (typeof module !== 'undefined') module.exports = StyleLab
