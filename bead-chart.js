// The chart works from a copy of the composited, retouched output.
// Transparent cells use 0. All boards share the same 1-based legend.
const BeadChart = (() => {
  function parse(text) {
    const codes = new Set(),
      values = new Set(),
      rows = []
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue
      const m = line
        .trim()
        .match(/^([a-z0-9][a-z0-9_-]{0,9})[\s,，]+#?([a-f0-9]{6})$/i)
      if (!m) throw Error('每行请填写色号和颜色，例如 A01 #FFF8DE。')
      const code = m[1].toUpperCase(),
        hex = m[2].toUpperCase()
      if (codes.has(code) || values.has(hex))
        throw Error('色号和颜色都不能重复。')
      codes.add(code)
      values.add(hex)
      rows.push({ code, hex })
    }
    if (!rows.length || rows.length > 64) throw Error('请填写 1–64 种颜色。')
    return rows
  }
  function make({ width: w, height: h, data }, colors, mirror = false) {
    const cells = new Uint8Array(w * h),
      legend = [],
      cache = new Map(),
      used = new Map()
    const palette = colors?.map(({ hex, code }) => ({
      hex,
      code,
      value: lab(...hex.match(/../g).map((c) => parseInt(c, 16))),
    }))
    let total = 0
    for (let i = 0; i < w * h; i++) {
      const k = 4 * i
      if (data[k + 3] < 128) continue
      const key = data[k] * 65536 + data[k + 1] * 256 + data[k + 2]
      let id = cache.get(key)
      if (!id) {
        let hex = key.toString(16).padStart(6, '0').toUpperCase(),
          code = ''
        if (palette) {
          const value = lab(data[k], data[k + 1], data[k + 2])
          let best = Infinity
          for (const option of palette) {
            const d = distance(value, option.value)
            if (d < best) {
              best = d
              hex = option.hex
              code = option.code
            }
          }
        }
        id = used.get(hex)
        if (!id) {
          if (legend.length >= 64)
            throw Error(
              '成图超过 64 色。请选择通用拼豆或自己的色卡，或先减少主画布色数。',
            )
          id = legend.length + 1
          legend.push({ id, hex, code, count: 0 })
          used.set(hex, id)
        }
        cache.set(key, id)
      }
      cells[mirror ? i + w - 1 - 2 * (i % w) : i] = id
      legend[id - 1].count++
      total++
    }
    if (!total) throw Error('没有可摆放的像素。请检查透明度或选区。')
    return { w, h, cells, legend, total, mirror }
  }
  function boards(chart, n) {
    const tiles = []
    for (let y = 0; y < chart.h; y += n)
      for (let x = 0; x < chart.w; x += n) {
        const w = Math.min(n, chart.w - x),
          h = Math.min(n, chart.h - y)
        let count = 0
        for (let v = y; v < y + h; v++)
          for (let u = x; u < x + w; u++)
            if (chart.cells[v * chart.w + u]) count++
        tiles.push({ x, y, w, h, count, row: y / n + 1, col: x / n + 1 })
      }
    return tiles
  }
  function csv(chart, en = false) {
    return (
      (en
        ? '\uFEFFID,Bead code,HEX,Quantity\r\n'
        : '\uFEFF图纸编号,色卡色号,HEX,数量(颗)\r\n') +
      chart.legend
        .map((c) => [c.id, c.code, '#' + c.hex, c.count].join(','))
        .join('\r\n') +
      '\r\n'
    )
  }
  return { parse, make, boards, csv }
})()
if (typeof module !== 'undefined') module.exports = BeadChart
