// One A4 page per board. Rasterize one page at a time so local system
// fonts, including Chinese labels, print without third-party font files.
const BeadSheets = (() => {
  const font = '"Segoe UI","Microsoft YaHei",sans-serif'
  const ink = '#24223b'
  function text(
    c,
    str,
    x,
    y,
    size,
    align = 'left',
    color = ink,
    weight = 500,
    max = 8000,
  ) {
    c.fillStyle = color
    c.textAlign = align
    c.textBaseline = 'middle'
    c.font = weight + ' ' + size + 'px ' + font
    c.fillText(Language.text(str), x, y, max)
  }
  function contrast(hex) {
    const rgb = hex.match(/../g).map((v) => parseInt(v, 16))
    return 0.2126 * linear[rgb[0]] +
      0.7152 * linear[rgb[1]] +
      0.0722 * linear[rgb[2]] >
      0.18
      ? '#131325'
      : '#fff'
  }
  function drawGrid(c, chart, tile, left, top, step, showIds) {
    const { x, y, w, h } = tile
    const colors = chart.legend.map((e) => contrast(e.hex))
    const width = w * step,
      height = h * step
    c.fillStyle = 'white'
    c.fillRect(left, top, width, height)
    for (let v = 0; v < h; v++)
      for (let u = 0; u < w; u++) {
        const id = chart.cells[(y + v) * chart.w + x + u]
        if (!id) continue
        const px = left + u * step,
          py = top + v * step
        c.fillStyle = '#' + chart.legend[id - 1].hex
        c.fillRect(px, py, step, step)
        if (showIds)
          text(
            c,
            id,
            px + step / 2,
            py + step * 0.52,
            step * 0.52,
            'center',
            colors[id - 1],
            650,
          )
      }
    for (const horizontal of [false, true]) {
      const count = horizontal ? h : w,
        origin = horizontal ? y : x
      for (let i = 0; i <= count; i++) {
        const px = left + (horizontal ? 0 : i * step),
          py = top + (horizontal ? i * step : 0)
        const major = !i || i === count || i % 5 === 0
        c.strokeStyle = major ? '#524e6abf' : '#85829b70'
        c.lineWidth = major
          ? Math.max(1.5, step * 0.049)
          : Math.max(0.65, step * 0.016)
        c.beginPath()
        c.moveTo(px, py)
        c.lineTo(px + (horizontal ? width : 0), py + (horizontal ? 0 : height))
        c.stroke()
        if (i === count) continue
        const n = origin + i + 1,
          sz = step * (n >= 100 ? 0.39 : 0.5)
        if (horizontal) {
          text(c, n, left - step * 0.25, py + step / 2, sz, 'right')
          text(c, n, left + width + step * 0.25, py + step / 2, sz)
        } else {
          text(c, n, px + step / 2, top - step * 0.55, sz, 'center')
          text(c, n, px + step / 2, top + height + step * 0.55, sz, 'center')
        }
      }
    }
  }
  function preview(canvas, chart, tile, opt) {
    const size = opt.board
    const step = Math.floor(1400 / size),
      pad = Math.ceil(step * 1.55)
    canvas.width = size * step + 2 * pad
    canvas.height = canvas.width
    const c = canvas.getContext('2d')
    c.fillStyle = '#f3f3f8'
    c.fillRect(0, 0, canvas.width, canvas.height)
    drawGrid(c, chart, tile, pad, pad, step, opt.ids)
  }
  function page(canvas, chart, opt, tile, index, total) {
    const full = !tile
    const area = tile || { x: 0, y: 0, w: chart.w, h: chart.h }
    const span = full ? Math.max(32, area.w, area.h) : opt.board
    const step = full
      ? Math.max(11, Math.min(44, Math.floor(3700 / span)))
      : Math.floor(1290 / span)
    const W = full ? Math.max(1440, area.w * step + 4 * step) : 1440
    const top = 145 + step
    const rows = Math.ceil(chart.legend.length / 4)
    const footer = top + (full ? area.h : span) * step + step + 45
    const H = full ? footer + rows * 31 + 105 : 2036
    canvas.width = W
    canvas.height = H
    const c = canvas.getContext('2d')
    c.fillStyle = '#fff'
    c.fillRect(0, 0, W, H)
    const label = full
      ? '全图'
      : '第 ' +
        tile.row +
        ' 行 · 第 ' +
        tile.col +
        ' 列   /   本板 ' +
        tile.count +
        ' 颗   /   ' +
        (index + 1) +
        ' of ' +
        total
    text(c, '像素炼金  /  拼豆图纸', 48, 51, 36, 'left', ink, 700)
    text(c, label, W - 48, 51, 26, 'right', '#5941ac', 650, W - 670)
    text(
      c,
      chart.w +
        ' × ' +
        chart.h +
        ' 格    ·    ' +
        chart.total +
        ' 颗    ·    ' +
        chart.legend.length +
        ' 色    ·    ' +
        opt.mm +
        ' mm    ·    ' +
        opt.board +
        ' × ' +
        opt.board +
        ' 底板    ·    ' +
        (chart.mirror ? '左右镜像' : '正向'),
      48,
      103,
      24,
      'left',
      ink,
      500,
      W - 96,
    )
    const left = Math.floor((W - (full ? area.w : span) * step) / 2)
    drawGrid(c, chart, area, left, top, step, opt.ids)
    text(
      c,
      '全图用量   /   编号    色号或 HEX    数量',
      48,
      footer,
      24,
      'left',
      ink,
      700,
    )
    text(
      c,
      '空格不放豆   ·   粗线每 5 格   ·   非等比例打印',
      W - 48,
      footer,
      21,
      'right',
      '#5e5a70',
    )
    chart.legend.forEach(({ id, hex, code, count }, i) => {
      const width = (W - 96) / 4,
        x = 48 + Math.floor(i / rows) * width,
        y = footer + 43 + (i % rows) * 26
      c.fillStyle = '#' + hex
      c.fillRect(x, y - 11, 22, 22)
      c.strokeStyle = '#77758b'
      c.lineWidth = 1
      c.strokeRect(x, y - 11, 22, 22)
      text(c, id, x + 33, y, 21, 'left', ink, 700)
      text(c, code || '#' + hex, x + 72, y, 20, 'left', ink, 500, 129)
      text(
        c,
        Language.en ? count : count + ' 颗',
        x + width - 22,
        y,
        20,
        'right',
      )
    })
  }
  function encode(canvas, type = 'image/png') {
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(Error('图纸过大，请改用分页 PDF。')),
        type,
        0.94,
      ),
    )
  }
  // PDF 1.4, JPEG image XObjects. Offsets are byte lengths, not string lengths.
  async function pdf(chart, opt, tiles, status) {
    const canvas = document.createElement('canvas')
    const chunks = [],
      offsets = [0],
      encoder = new TextEncoder()
    let length = 0
    function add(data) {
      const part = typeof data === 'string' ? encoder.encode(data) : data
      length += part.size ?? part.byteLength
      chunks.push(part)
    }
    function object(id) {
      offsets[id] = length
      add(id + ' 0 obj\n')
    }
    add('%PDF-1.4\n')
    object(1)
    add('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
    object(2)
    add(
      '<< /Type /Pages /Count ' +
        tiles.length +
        ' /Kids [' +
        tiles.map((_, i) => i * 3 + 3 + ' 0 R').join(' ') +
        '] >>\nendobj\n',
    )
    const draw = 'q 595 0 0 842 0 0 cm /Sheet Do Q\n'
    for (let i = 0; i < tiles.length; i++) {
      status(i + 1)
      page(canvas, chart, opt, tiles[i], i, tiles.length)
      const jpeg = await encode(canvas, 'image/jpeg')
      const id = 3 + i * 3
      object(id)
      add(
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Sheet ' +
          (id + 2) +
          ' 0 R >> >> /Contents ' +
          (id + 1) +
          ' 0 R >>\nendobj\n',
      )
      object(id + 1)
      add(
        '<< /Length ' +
          draw.length +
          ' >>\nstream\n' +
          draw +
          'endstream\nendobj\n',
      )
      object(id + 2)
      add(
        '<< /Type /XObject /Subtype /Image /Width ' +
          canvas.width +
          ' /Height ' +
          canvas.height +
          ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
          jpeg.size +
          ' >>\nstream\n',
      )
      add(jpeg)
      add('\nendstream\nendobj\n')
    }
    const start = length
    add('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n')
    for (const offset of offsets.slice(1))
      add(String(offset).padStart(10, '0') + ' 00000 n \n')
    add(
      'trailer\n<< /Size ' +
        offsets.length +
        ' /Root 1 0 R >>\nstartxref\n' +
        start +
        '\n%%EOF\n',
    )
    return new Blob(chunks, { type: 'application/pdf' })
  }
  async function png(chart, opt) {
    const canvas = document.createElement('canvas')
    page(canvas, chart, opt)
    return encode(canvas)
  }
  return { preview, png, pdf }
})()
