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
let selection = source
let region = { x: 0, y: 0, w: source.width, h: source.height }
const clamp = (n, min, max) => Math.max(min, Math.min(max, Math.round(n)))
function setSize(axis, value) {
  const other = axis === 'width' ? 'height' : 'width'
  $(axis).value = clamp(value, 1, 512)
  if ($('lock').checked) {
    const ratio = selection[other] / selection[axis]
    $(other).value = clamp($(axis).value * ratio, 1, 512)
    if ($(axis).value * ratio > 512) $(axis).value = clamp(512 / ratio, 1, 512)
  }
  convert()
}
function longEdge(n) {
  const axis = selection.width >= selection.height ? 'width' : 'height'
  if (!$('lock').checked) {
    const factor = n / Math.max(+$('width').value, +$('height').value)
    for (const key of ['width', 'height'])
      $(key).value = clamp($(key).value * factor, 1, 512)
    convert()
  } else setSize(axis, n)
}
function updateSelection(image, rect) {
  if (selection !== source) selection.close()
  selection = image
  region = rect
  $('crop').textContent = image === source ? '裁剪图片' : '调整裁剪'
  longEdge(Math.max(+$('width').value, +$('height').value))
}
const scratch = document.createElement('canvas')
const sampler = scratch.getContext('2d', { willReadFrequently: true })
let cache
function sample(w, h, n) {
  if (
    cache?.image === selection &&
    cache.w === w &&
    cache.h === h &&
    cache.n === n
  )
    return cache.data
  scratch.width = w * n
  scratch.height = h * n
  sampler.imageSmoothingQuality = 'high'
  sampler.drawImage(selection, 0, 0, scratch.width, scratch.height)
  const data = sampler.getImageData(0, 0, scratch.width, scratch.height).data
  cache = { image: selection, w, h, n, data }
  return data
}
function convert() {
  const W = (pixels.width = +$('width').value)
  const H = (pixels.height = +$('height').value)
  const fit = Math.min(W / selection.width, H / selection.height)
  const locked = $('lock').checked
  const w = locked ? W : clamp(selection.width * fit, 1, W),
    h = locked ? H : clamp(selection.height * fit, 1, H)
  $('hint').textContent =
    w === W && h === H ? '' : '等比居中，空白区域透明。可按输出比例裁剪。'
  const method = $('method').value
  const classic = method === 'classic'
  const strength = method === 'detail' ? +$('strength').value / 100 : 0
  $('strengthRow').hidden = method !== 'detail'
  $('amount').value = $('strength').value + '%'
  const n = classic
    ? 1
    : Math.min(8, Math.ceil(1 / fit), Math.floor(1024 / Math.max(w, h)))
  const data = sample(w, h, n)
  const rgba = classic ? data.slice() : reduce(data, w, h, n, strength)
  const ctx = pixels.getContext('2d')
  const frame = new ImageData(rgba, w, h)
  const mode = $('palette').value
  const colors =
    mode === 'auto'
      ? classic
        ? extract(frame.data)
        : perceptualPalette(frame.data)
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
  quantize(frame.data, w, colors, $('dither').checked, !classic)
  ctx.putImageData(frame, Math.floor((W - w) / 2), Math.floor((H - h) / 2))
  preview(false)
}
function preview(showOriginal) {
  original = showOriginal
  $('before').setAttribute('aria-pressed', original)
  $('after').setAttribute('aria-pressed', !original)
  $('grid').disabled =
    original || $('actual').getAttribute('aria-pressed') === 'true'
  const image = original ? selection : pixels
  const w = image.width,
    h = image.height
  const actual =
    !original && $('actual').getAttribute('aria-pressed') === 'true'
  $('actual').disabled = original
  const fit = actual
    ? 1
    : Math.min(
        ($('stage').clientWidth - 32) / w,
        ($('stage').clientHeight - 32) / h,
      )
  canvas.classList.toggle('actual', actual)
  $('stage').classList.toggle('scroll', actual)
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
  if (!original && !actual && $('grid').checked) {
    ctx.fillStyle = '#ffffff49'
    for (let x = 0; x < canvas.width; x += factor)
      ctx.fillRect(x, 0, 1, canvas.height)
    for (let y = 0; y < canvas.height; y += factor)
      ctx.fillRect(0, y, canvas.width, 1)
  }
  $('info').textContent = w + ' × ' + h + ' px'
  for (const option of $('scale').options) {
    const s = Number(option.value)
    option.disabled = Math.max(pixels.width, pixels.height) * s > 4096
    if (option.disabled && option.selected) $('scale').value = 1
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
    $('editor').close()
    if (selection !== source) selection.close()
    source.close?.()
    selection = image
    source = image
    $('name').textContent = file.name
    updateSelection(image, { x: 0, y: 0, w: image.width, h: image.height })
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
$('actual').onclick = () => {
  $('actual').setAttribute(
    'aria-pressed',
    $('actual').getAttribute('aria-pressed') !== 'true',
  )
  preview(false)
}
$('before').onclick = () => preview(true)
$('after').onclick = () => preview(false)
$('grid').onchange = () => preview(false)
for (const key of ['width', 'height']) {
  const field = $(key)
  field.oninput = () => {
    if (field.value && field.validity.valid) setSize(key, +field.value)
  }
  field.onchange = field.onblur = () => {
    if (!field.value || !field.validity.valid)
      setSize(key, +field.value || pixels[key])
  }
}
$('lock').onchange = () => longEdge(Math.max(pixels.width, pixels.height))
for (const btn of document.querySelectorAll('.presets button'))
  btn.onclick = () => longEdge(+btn.textContent)
$('method').onchange =
  $('strength').oninput =
  $('palette').onchange =
  $('dither').onchange =
    convert
$('reset').onclick = () => {
  $('actual').setAttribute('aria-pressed', false)
  $('lock').checked = true
  $('method').value = 'detail'
  $('strength').value = 60
  $('palette').value = 'auto'
  $('scale').value = 1
  $('grid').checked = $('dither').checked = false
  longEdge(96)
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
