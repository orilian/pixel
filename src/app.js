const $ = (id) => document.getElementById(id)
const canvas = document.querySelector('canvas')
const pixels = document.createElement('canvas')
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
let source = fox(),
  original = false,
  version = 0
let selection = source
let region = { x: 0, y: 0, w: source.width, h: source.height }
const clamp = (n, min, max) => Math.max(min, Math.min(max, Math.round(n)))
function sizingRatio() {
  if ($('ratio').value === 'original') return selection
  if ($('ratio').value === 'free') return null
  const [width, height] = $('ratio').value.split(':').map(Number)
  return { width, height }
}
function setSize(axis, value) {
  const other = axis === 'width' ? 'height' : 'width'
  $(axis).value = clamp(value, 1, 512)
  const shape = sizingRatio()
  if (shape) {
    const ratio = shape[other] / shape[axis]
    $(other).value = clamp($(axis).value * ratio, 1, 512)
    if ($(axis).value * ratio > 512) $(axis).value = clamp(512 / ratio, 1, 512)
  }
  convert()
}
function longEdge(n) {
  const shape = sizingRatio()
  if (!shape) {
    const factor = n / Math.max(+$('width').value, +$('height').value)
    for (const key of ['width', 'height'])
      $(key).value = clamp($(key).value * factor, 1, 512)
    convert()
  } else setSize(shape.width >= shape.height ? 'width' : 'height', n)
}
function updateSelection(image, rect) {
  if (selection !== source) selection.close()
  Scene.reset()
  selection = image
  region = rect
  $('crop').textContent = image === source ? '裁剪图片' : '调整裁剪'
  longEdge(Math.max(+$('width').value, +$('height').value))
}
const scratch = document.createElement('canvas')
const sampler = scratch.getContext('2d', { willReadFrequently: true })
let cache
function sample(w, h, n, layout) {
  const { img, x, y, w: sw, h: sh } = layout
  const id = [Scene.version, $('frame').value, x, y, sw, sh].join(',')
  if (
    cache?.image === selection &&
    cache.id === id &&
    cache.w === w &&
    cache.h === h &&
    cache.n === n
  )
    return cache.data
  scratch.width = w * n
  scratch.height = h * n
  sampler.imageSmoothingQuality = 'high'
  sampler.drawImage(img, x, y, sw, sh, 0, 0, scratch.width, scratch.height)
  const data = sampler.getImageData(0, 0, scratch.width, scratch.height).data
  cache = { image: selection, id, w, h, n, data }
  return data
}
const fixedPalette = (mode) =>
  (palettes[mode] || []).map((hex) =>
    hex.match(/../g).map((n) => parseInt(n, 16)),
  )
function render(
  W,
  H,
  method,
  outline,
  locked = $('ratio').value === 'original',
  look = PixelStyle.current,
  gallery = false,
) {
  const profile = StyleLab.profile(look)
  const layout = Scene.layout(selection, W, H, $('frame').value, locked)
  const { width: w, height: h } = layout
  const fit = Math.min(w / layout.w, h / layout.h)
  const classic = method === 'classic',
    smart = method === 'smart'
  const n = classic
    ? 1
    : Math.min(
        8,
        Math.ceil(1 / fit),
        Math.floor((smart ? 512 : 1024) / Math.max(w, h)),
      )
  const data = sample(w, h, n, layout)
  let rgba, stroke, plan
  if (smart) {
    if (!cache.plan) {
      cache.plan = Smart.prepare(data, w, h, n, reduce(data, w, h, n, 0))
      faceDetails(cache.plan, data, n, layout.faces)
    }
    plan = cache.plan
    stroke = Smart.stroke(plan, outline)
    rgba = stroke.data
  } else {
    rgba = classic
      ? data.slice()
      : reduce(
          data,
          w,
          h,
          n,
          method === 'detail' ? +$('strength').value / 100 : 0,
        )
  }
  if (profile) StyleLab.grade(rgba, w, h, profile, look, plan, stroke?.ink)
  const selected = $('palette').value
  const mode =
      gallery && profile && !isAutoPalette(selected) ? 'auto' : selected,
    limit = mode === 'auto' ? 24 : Number(mode)
  let colors = limit
    ? (classic ? extract : perceptualPalette)(rgba, limit)
    : fixedPalette(mode)
  if (plan?.accent && limit >= 16) {
    const gap = (rgb) =>
      rgb.reduce((sum, c, i) => sum + (c - plan.accent[i]) ** 2, 0)
    if (colors.every((c) => gap(c) > 1800)) {
      if (colors.length >= limit) {
        let drop = 0,
          min = Infinity
        for (let i = 1; i < colors.length; i++) {
          const d = distance(lab(...colors[i - 1]), lab(...colors[i]))
          if (d < min) {
            drop = i
            min = d
          }
        }
        colors.splice(drop, 1)
      }
      colors.push(plan.accent)
    }
  }
  if (profile && limit) colors = StyleLab.palette(profile, look, colors, limit)
  const dither = $('dither').checked && !(gallery && profile)
  quantize(rgba, w, colors, dither, !classic)
  if (smart && colors.length && !dither) Smart.clean(rgba, plan, stroke.ink)
  if ($('simplify').checked && !dither)
    flattenColors(rgba, w, h, plan, stroke?.ink)
  if (profile && !look.paletteOnly && !dither)
    StyleLab.cluster(
      rgba,
      w,
      h,
      colors,
      plan,
      stroke?.ink,
      (look.clean * look.weight * profile.merge) / 10000,
    )
  const stats =
    smart && colors.length && !dither && $('cleanup').checked
      ? cleanupPixels(rgba, plan, stroke.ink)
      : null
  const target = document.createElement('canvas')
  target.width = W
  target.height = H
  target
    .getContext('2d')
    .putImageData(
      new ImageData(rgba, w, h),
      Math.floor((W - w) / 2),
      Math.floor((H - h) / 2),
    )
  return {
    target,
    colors,
    stats,
    padded: w !== W || h !== H,
    kind: stroke?.kind,
  }
}
function convert() {
  const method = $('method').value
  const dimension = (id) => clamp(+$(id).value || pixels[id], 1, 512)
  const { target, colors, stats, padded, kind } = render(
    dimension('width'),
    dimension('height'),
    method,
    $('outline').value,
  )
  pixels.width = target.width
  pixels.height = target.height
  pixels.getContext('2d').drawImage(target, 0, 0)
  const key = JSON.stringify([
    region,
    Scene.version,
    PixelStyle.key(),
    $('frame').value === 'focus' && $('coverage').value,
    $('frame').value,
    $('frame').value === 'focus' && $('shift').value,
    $('simplify').checked,
    target.width,
    target.height,
    method,
    method === 'smart' && $('outline').value,
    method === 'detail' && $('strength').value,
    $('palette').value,
    colors.length > 0 && $('dither').checked,
    $('ratio').value === 'original',
    ...(stats ? ['clean-v1'] : []),
  ])
  $('cleanup').disabled = !colors.length || $('dither').checked
  $('cleanStats').textContent = stats
    ? stats.before +
      ' → ' +
      stats.after +
      ' 色 · ' +
      (stats.merged + stats.repaired) +
      ' 格'
    : $('cleanup').disabled
      ? '需限色并关闭抖动'
      : ''
  $('cleanStats').title = stats
    ? '精修前 · 合并 ' + stats.merged + ' 格 · 修补 ' + stats.repaired + ' 格'
    : ''
  Paint.attach(key, pixels, colors, () => preview(false))
  $('coverageRow').hidden = $('offsetRow').hidden = $('frame').value !== 'focus'
  $('hint').textContent =
    $('frame').value === 'layers'
      ? '图层构图已启用，可在图层面板调整位置。'
      : $('frame').value === 'focus'
        ? $('coverage').value === '0'
          ? '完整保留画面，空白区域透明。'
          : '等比取景，画布外的内容会被裁掉。'
        : $('frame').value === 'fit'
          ? '按选区边界等比缩放，保留透明边距。'
          : padded
            ? '等比居中，空白区域透明。可按输出比例裁剪。'
            : ''
  $('smartControls').hidden = method !== 'smart'
  $('edgeNote').textContent =
    {
      outer: '沿主体外侧描一格，贴边处可能留空。',
      local: '加深连续明暗边界，适合背景复杂的照片。',
      off: '保留色块整理与细节保护，不额外描边。',
      none: '未找到可描边的外侧区域。',
    }[kind] || ''
  $('strengthRow').hidden = method !== 'detail'
  $('amount').value = $('strength').value + '%'
  $('colors').replaceChildren(
    ...colors.map((rgb) => {
      const swatch = document.createElement('i')
      swatch.title =
        '#' +
        rgb
          .map((c) => Math.round(c).toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase()
      swatch.style.background = 'rgb(' + rgb.join(',') + ')'
      return swatch
    }),
  )
  $('colors').style.display = colors.length ? 'flex' : 'none'
  $('dither').disabled = !colors.length
  preview(false)
  window.Studio?.record()
}
async function compare(custom = false) {
  const root = $('results')
  const style = $('outline').value === 'bold' ? 'bold' : 'auto'
  const dims = []
  if (custom) {
    if (![$('cw'), $('ch')].every((e) => e.value && e.reportValidity())) return
    dims.push([+$('cw').value, +$('ch').value])
  } else {
    const ratioSource = sizingRatio() || pixels
    for (const edge of [16, 32]) {
      const scale = edge / Math.max(ratioSource.width, ratioSource.height)
      dims.push([
        Math.max(1, Math.round(ratioSource.width * scale)),
        Math.max(1, Math.round(ratioSource.height * scale)),
      ])
    }
  }
  const batch = document.createDocumentFragment()
  const job = dims.some(([w, h]) => w * h >= 16384)
    ? Work.start('正在生成预览', dims.length * 3)
    : null
  let index = 0
  try {
    $('conditions').textContent =
      $('palette').selectedOptions[0].textContent +
      ' · ' +
      $('frame').selectedOptions[0].textContent +
      ' · 同一选区，不含精修'
    const locked =
      $('ratio').value === 'original' &&
      (!custom ||
        (+$('cw').value === pixels.width && +$('ch').value === pixels.height))
    for (const [w, h] of dims) {
      const size = document.createElement('strong')
      size.textContent = w + ' × ' + h + ' px'
      batch.append(size)
      for (const [method, line, title] of [
        ['detail', 'off', '细节优先 ' + $('strength').value + '%'],
        ['smart', 'off', '智能 · 无描边'],
        ['smart', style, style === 'bold' ? '智能 · 深色' : '智能 · 自然'],
      ]) {
        if (job && !(await job.next(index++))) return
        const { target } = render(w, h, method, line, locked)
        const btn = document.createElement('button')
        const full = new Image(),
          tiny = new Image()
        full.src = tiny.src = target.toDataURL()
        full.className = 'zoom'
        const actual = document.createElement('div')
        actual.className = 'natural'
        actual.append(tiny)
        btn.append(title, full, actual)
        btn.onclick = () => {
          $('method').value = method
          if (method === 'smart') $('outline').value = line
          if (custom && (w !== pixels.width || h !== pixels.height))
            $('ratio').value = 'free'
          $('width').value = w
          $('height').value = h
          $('comparison').close()
          convert()
        }
        batch.append(btn)
      }
    }
    if (job && !(await job.finish())) return
  } finally {
    job?.close()
  }
  root.replaceChildren(batch)
  if (!$('comparison').open) $('comparison').showModal()
}
$('compare').onclick = () => {
  $('cw').value = pixels.width
  $('ch').value = pixels.height
  compare(Math.max(pixels.width, pixels.height) > 32)
}
$('small').onclick = () => compare()
$('custom').onclick = () => compare(true)
$('dismiss').onclick = () => $('comparison').close()
function replaceSource(image, name, userFile = false) {
  Paint.reset()
  $('comparison').close()
  $('editor').close()
  if (selection !== source) selection.close()
  source.close?.()
  source = selection = image
  $('name').toggleAttribute('data-file', userFile)
  $('name').textContent = name
  updateSelection(image, { x: 0, y: 0, w: image.width, h: image.height })
  Studio.saved()
}
for (const [id, draw] of [
  ['foxDemo', fox],
  ['lakeDemo', landscape],
]) {
  $(id).onclick = () => {
    if (!Paint.allowReplace()) return
    version++
    document.querySelector('[role=alert]').textContent = ''
    replaceSource(
      draw(),
      id === 'foxDemo' ? '示例 · 围巾小狐' : '示例 · 暮色湖畔',
    )
  }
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
  $('touchup').disabled = original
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
  if (!file || document.querySelector('dialog[open]')) return
  if (!Paint.allowReplace()) return
  const id = ++version
  const alert = document.querySelector('[role=alert]')
  alert.textContent = ''
  const job = Work.start('正在读取图片…')
  try {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
      throw Error()
    const image = await createImageBitmap(file)
    if (job.cancelled || id !== version) {
      image.close()
      return
    }
    replaceSource(image, file.name, true)
  } catch {
    if (!job.cancelled && id === version)
      alert.textContent = '无法读取图片，请选择有效的 PNG、JPG 或 WebP 文件。'
  } finally {
    job.close()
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
$('ratio').onchange = () => longEdge(Math.max(pixels.width, pixels.height))
for (const btn of document.querySelectorAll('.presets button'))
  btn.onclick = () => longEdge(+btn.textContent)
$('cleanup').onchange =
  $('outline').onchange =
  $('method').onchange =
  $('strength').oninput =
  $('palette').onchange =
  $('dither').onchange =
    convert
$('scene').onclick = () => Scene.open(selection)
$('coverage').oninput = () => {
  Scene.center()
  convert()
}
$('shift').oninput = convert
$('recenter').onclick = () => {
  Scene.center()
  convert()
}
$('frame').onchange = () => {
  Scene.center()
  convert()
}
$('simplify').onchange = () => {
  if ($('simplify').checked) $('dither').checked = false
  convert()
}
$('dither').onchange = () => {
  if ($('dither').checked) $('simplify').checked = false
  convert()
}
$('battleDemo').onclick = async () => {
  if (!Paint.allowReplace()) return
  const id = ++version
  try {
    if (typeof battleURL === 'undefined')
      await new Promise((resolve, reject) => {
        const script = document.createElement('script')
        script.src = 'assets/examples/battle.js'
        script.onload = resolve
        script.onerror = reject
        document.head.append(script)
      })
    const img = new Image()
    img.src = battleURL
    await img.decode()
    if (id !== version) return
    const bitmap = await createImageBitmap(img)
    if (id !== version) {
      bitmap.close()
      return
    }
    replaceSource(bitmap, '示例 · 剑光')
  } catch {
    document.querySelector('[role=alert]').textContent =
      '示例读取失败，请重试。'
  }
}
$('reset').onclick = () => {
  if (
    (Scene.active || Layers.active) &&
    !confirm(Language.text('重置会清除已应用的主体和图层排布，继续吗？'))
  )
    return
  PixelStyle.reset()
  if (Scene.active || Layers.active) Scene.reset()
  $('shift').value = 50
  $('coverage').value = 100
  $('frame').value = 'contain'
  $('simplify').checked = false
  $('cleanup').checked = true
  $('actual').setAttribute('aria-pressed', false)
  $('ratio').value = 'original'
  $('method').value = 'smart'
  $('outline').value = 'auto'
  $('strength').value = 60
  $('palette').value = 'auto'
  $('scale').value = 1
  $('grid').checked = $('dither').checked = false
  longEdge(32)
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
