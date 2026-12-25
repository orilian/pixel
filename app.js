const $ = (id) => document.getElementById(id)
const canvas = document.querySelector('canvas')
const pixels = document.createElement('canvas')
const palettes = {
  dusk: [
    '221b40',
    '493369',
    '794997',
    'b36199',
    'e47b91',
    'ffa078',
    'ffd181',
    'fff1c2',
  ],
  game: ['113e39', '37775c', '92b65d', 'e1eea4'],
  mono: ['161620', '50505a', '898992', 'c5c5ca', 'ffffff'],
}

function landscape() {
  const art = document.createElement('canvas')
  art.width = 960
  art.height = 640
  const ctx = art.getContext('2d')
  ctx.scale(4, 4)
  function rect(color, x, y, w, h) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  const sky = ctx.createLinearGradient(0, 0, 0, 160)
  ;['#6650bb', '#da82bd', '#ffb180', '#ffdc95', '#cc80b0', '#574599'].forEach(
    (c, i) => sky.addColorStop([0, 0.28, 0.48, 0.57, 0.75, 1][i], c),
  )
  rect(sky, 0, 0, 240, 160)
  let seed = 12
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 65; i++)
    rect('#ffe4cc', rand() * 240, rand() * 48, 0.8, 0.8)
  for (const [x, y] of [
    [16, 43],
    [66, 25],
    [185, 35],
    [208, 51],
    [-8, 30],
    [94, 52],
  ]) {
    for (let i = 0; i < 12; i++)
      rect('#ffb2ad', x + rand() * 26, y + rand() * 5, rand() * 22, 2)
    rect('#ffd0ac', x - 6, y + 7, 48, 1)
  }
  ctx.fillStyle = '#fff6bb'
  ctx.beginPath()
  ctx.arc(148, 64, 21, 0, Math.PI * 2)
  ctx.fill()
  for (let layer = 0; layer < 3; layer++)
    for (let x = 0; x < 240; x++) {
      const y =
        87 +
        layer * 3 -
        Math.abs(144 - x) * 0.24 +
        10 * Math.sin(x * 0.075 + layer * 2) +
        4 * Math.sin(x * 0.21 + layer)
      rect(['#ba69a0', '#845398', '#503d80'][layer], x, y, 1, 96 - y)
    }
  for (let i = 0; i < 420; i++) {
    const y = rand() * 63,
      x = rand() * 240
    rect(
      Math.abs(x - 148) < 6 + y * 0.38
        ? '#ffdb94'
        : i % 2
          ? '#fb9daa'
          : '#9860ab',
      x,
      96 + y,
      rand() * 11,
      0.8,
    )
  }
  const ink = '#251f49'
  function pine(x, y, h) {
    rect(ink, x - 1, y - h, 2, h)
    for (let i = 0; i < 6; i++) {
      const w = h * (i + 2) * 0.022,
        top = y - h + i * h * 0.115
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.moveTo(x, top)
      ctx.lineTo(x + w, top + h * 0.28)
      ctx.lineTo(x - w, top + h * 0.28)
      ctx.fill()
    }
  }
  for (let x = 0; x < 240; x++) {
    const y = 125 + 30 * Math.sin(x / 68) - Math.max(0, 55 - x) * 0.6
    rect(ink, x, y, 1, 160 - y)
    if ((x < 65 || x > 190) && x % 5 === 0)
      pine(x, y + 3, 8 + rand() * Math.abs(x - 125) * 0.54)
  }
  // Cat sitting on the shore
  rect(ink, 78, 125, 19, 30)
  rect(ink, 76, 116, 23, 15)
  for (let i = 0; i < 8; i++) {
    rect(ink, 76, 109 + i, i + 1, 1)
    rect(ink, 98 - i, 109 + i, i + 1, 1)
    rect(ink, 94 + i * 2, 148 + Math.sin(i * 0.6) * 3, 4, 4)
  }
  return art
}
let source = landscape(),
  original = false,
  version = 0
function convert() {
  const n = Number($('size').value)
  $('count').value = n + ' px'
  const ratio = n / Math.max(source.width, source.height)
  const w = (pixels.width = Math.max(1, Math.round(source.width * ratio)))
  const h = (pixels.height = Math.max(1, Math.round(source.height * ratio)))
  const ctx = pixels.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, w, h)
  const frame = ctx.getImageData(0, 0, w, h)
  const mode = $('palette').value
  const colors =
    mode === 'auto'
      ? extract(frame.data)
      : (palettes[mode] || []).map((hex) =>
          hex.match(/../g).map((n) => parseInt(n, 16)),
        )
  $('colors').replaceChildren(
    ...colors.map((rgb) => {
      const swatch = document.createElement('i')
      swatch.style.background = 'rgb(' + rgb.join(',') + ')'
      return swatch
    }),
  )
  $('colors').style.display = colors.length ? 'flex' : 'none'
  $('dither').disabled = !colors.length
  quantize(frame.data, w, colors, $('dither').checked)
  ctx.putImageData(frame, 0, 0)
  preview(false)
}
function preview(showOriginal) {
  original = showOriginal
  $('before').setAttribute('aria-pressed', original)
  $('after').setAttribute('aria-pressed', !original)
  $('grid').disabled = original
  const image = original ? source : pixels
  const w = image.width,
    h = image.height
  const fit = Math.min(
    ($('stage').clientWidth - 32) / w,
    ($('stage').clientHeight - 32) / h,
  )
  canvas.style.width = w * fit + 'px'
  canvas.style.height = h * fit + 'px'
  const factor = original
    ? Math.min(1, fit * devicePixelRatio)
    : Math.max(1, Math.ceil(fit * devicePixelRatio))
  canvas.width = Math.max(1, Math.round(w * factor))
  canvas.height = Math.max(1, Math.round(h * factor))
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = original
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  if (!original && $('grid').checked) {
    ctx.fillStyle = '#ffffff49'
    for (let x = 0; x < canvas.width; x += factor)
      ctx.fillRect(x, 0, 1, canvas.height)
    for (let y = 0; y < canvas.height; y += factor)
      ctx.fillRect(0, y, canvas.width, 1)
  }
  $('info').textContent = w + ' × ' + h + ' px'
  for (const option of $('scale').options) {
    const s = Number(option.value)
    option.textContent =
      s + '×　' + pixels.width * s + ' × ' + pixels.height * s + ' px'
  }
}
async function loadImage(file) {
  if (!file) return
  const id = ++version
  const alert = document.querySelector('[role=alert]')
  alert.textContent = ''
  try {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
      throw Error()
    const image = await createImageBitmap(file)
    if (id !== version) {
      image.close()
      return
    }
    source.close?.()
    source = image
    $('name').textContent = file.name
    convert()
  } catch {
    if (id === version)
      alert.textContent = '无法读取图片，请选择有效的 PNG、JPG 或 WebP 文件。'
  }
}
$('open').onclick = () => $('file').click()
$('file').onchange = (e) => {
  loadImage(e.target.files[0])
  e.target.value = ''
}
document.ondragover = (e) => {
  e.preventDefault()
  document.body.classList.add('drag')
}
document.ondragleave = () => document.body.classList.remove('drag')
document.ondrop = (e) => {
  e.preventDefault()
  document.body.classList.remove('drag')
  loadImage(e.dataTransfer.files[0])
}
document.onpaste = (e) => loadImage(e.clipboardData.files[0])
$('before').onclick = () => preview(true)
$('after').onclick = () => preview(false)
$('grid').onchange = () => preview(false)
$('size').oninput = $('palette').onchange = $('dither').onchange = convert
$('reset').onclick = () => {
  $('size').value = 128
  $('palette').value = 'auto'
  $('scale').value = 8
  $('grid').checked = $('dither').checked = false
  convert()
}
$('save').onclick = () => {
  const out = document.createElement('canvas')
  out.width = pixels.width * Number($('scale').value)
  out.height = pixels.height * Number($('scale').value)
  const ctx = out.getContext('2d')
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(pixels, 0, 0, out.width, out.height)
  out.toBlob((blob) => {
    if (!blob) {
      document.querySelector('[role=alert]').textContent =
        '导出失败，请降低导出倍率后重试。'
      return
    }
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'pixel-' + out.width + 'x' + out.height + '.png'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  })
}
new ResizeObserver(() => preview(original)).observe($('stage'))
convert()
