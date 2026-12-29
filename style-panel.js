// An original tile map for trying reference extraction without another upload.
function referenceMap() {
  const map = document.createElement('canvas')
  map.width = 160
  map.height = 104
  const c = map.getContext('2d')
  const palette =
    '242042 433866 624d76 946489 da7b85 f4b486 fde7ae 22617a 277f8d 40b5ac 87e2ca 3b4958 386362 628752 a0bd58 e0d660 984955 d95951 f59652'.split(
      ' ',
    )
  const rect = (x, y, w, h, i) => {
    c.fillStyle = '#' + palette[i]
    c.fillRect(x, y, w, h)
  }
  let seed = 7
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  rect(0, 0, 160, 104, 13)
  for (let i = 0; i < 280; i++)
    rect(
      Math.floor(rng() * 160),
      Math.floor(rng() * 104),
      1 + Math.floor(rng() * 4),
      1,
      rng() > 0.5 ? 14 : 12,
    )
  for (let y = 0; y < 104; y++) {
    const x = Math.round(61 + 10 * Math.sin(y * 0.09))
    rect(x - 4, y, 32, 1, 12)
    rect(x - 2, y, 28, 1, 1)
    rect(x, y, 24, 1, 7)
    rect(x + 2, y, 20, 1, 8)
    if (y % 4 === 0) rect(x + Math.floor(rng() * 15), y, 5, 1, y % 8 ? 9 : 10)
  }
  for (let x = 0; x < 160; x++) {
    const y = Math.floor(56 + 5 * Math.sin(x * 0.08))
    rect(x, y, 1, 12, 5)
    rect(x, y, 1, 1, 3)
    if (x % 4 === 0) rect(x, y + Math.floor(rng() * 11), 2, 1, 6)
  }
  rect(43, 49, 40, 20, 0)
  for (let x = 44; x < 83; x += 4) {
    rect(x, 50, 3, 18, 3)
    rect(x, 51, 3, 13, 5)
    rect(x, 51, 1, 12, 6)
  }
  for (let y of [49, 64]) {
    rect(41, y, 45, 3, 0)
    rect(41, y, 45, 1, 4)
  }
  for (let x of [41, 82])
    for (let y of [47, 62]) {
      rect(x, y, 4, 6, 0)
      rect(x, y, 4, 3, 5)
    }
  function tree(x, y) {
    rect(x - 5, y + 4, 13, 3, 12)
    rect(x - 1, y, 3, 6, 0)
    for (let i = 0; i < 9; i++) {
      const d = Math.min(7, i + 2, 10 - i)
      rect(x - d - 1, y + i - 7, d * 2 + 2, 3, 0)
      rect(x - d, y + i - 7, 2 * d, 2, i < 3 ? 14 : i < 6 ? 13 : 12)
      if (i < 4) rect(x - d, y + i - 7, 3, 1, 15)
    }
  }
  for (let y = 3; y < 104; y += 12)
    for (let x = 3; x < 160; x += 14)
      if (
        (x < 40 || x > 137 || y < 13 || y > 85) &&
        (x < 45 || x > 98) &&
        (y < 45 || y > 70)
      )
        tree(x + Math.floor(rng() * 6), y + Math.floor(rng() * 5))
  for (const [x, y] of [
    [113, 30],
    [128, 77],
    [25, 38],
  ]) {
    rect(x - 13, y + 5, 28, 11, 12)
    rect(x - 12, y, 24, 14, 0)
    rect(x - 10, y, 20, 12, 6)
    rect(x - 3, y + 5, 6, 8, 1)
    for (let a of [-9, 5]) {
      rect(x + a, y + 4, 4, 5, 1)
      rect(x + a + 1, y + 5, 2, 3, 9)
    }
    for (let i = 0; i < 10; i++) {
      const d = 5 + i
      rect(x - d - 1, y + i - 10, d * 2 + 2, 3, 0)
      rect(x - d, y + i - 10, d * 2, 1, i % 3 ? 17 : 16)
      rect(x - d, y + i - 10, 3, 1, 18)
    }
    rect(x, y - 19, 1, 10, 0)
    rect(x + 1, y - 18, 7, 4, 17)
  }
  return map
}

const PixelStyle = (() => {
  const el = (id) => document.getElementById(id)
  const defaults = () => ({
    style: 'none',
    weight: 100,
    clean: 65,
    paletteOnly: false,
    reference: null,
    thumbnail: '',
  })
  let current = defaults(),
    revision = 0
  const gallery = el('stylesDialog')
  const name = (s) =>
    s.style === 'none'
      ? '原始风格'
      : s.style === 'ref'
        ? s.paletteOnly
          ? '参考图 · 仅配色'
          : '参考图风格'
        : StyleLab.styles[s.style].name
  function validate(v) {
    const check = (valid) => {
      if (!valid) throw Error('无效的风格设置')
    }
    const integer = (x, max) => Number.isInteger(x) && x >= 0 && x <= max
    check(
      v &&
        ['none', 'town', 'arcade', 'alloy', 'ref'].includes(v.style) &&
        integer(v.weight, 100) &&
        integer(v.clean, 100) &&
        typeof v.paletteOnly === 'boolean',
    )
    const p = v.reference
    const clean = {
      style: v.style,
      weight: v.weight,
      clean: v.clean,
      paletteOnly: v.paletteOnly,
      reference: null,
      thumbnail: '',
    }
    if (!p) {
      check(v.style !== 'ref')
      return clean
    }
    check(
      integer(p.count, 6) &&
        p.count > 0 &&
        Array.isArray(p.grid) &&
        p.grid.length === p.count &&
        p.grid.every((x) => integer(x, 12) && x > 0),
    )
    check(
      Array.isArray(p.tone) &&
        p.tone.length === 5 &&
        p.tone.every((x) => integer(x, 255)),
    )
    check(
      ['flat', 'edge', 'grain', 'dark'].every(
        (k) => Number.isFinite(p[k]) && p[k] >= 0 && p[k] <= 1,
      ),
    )
    check(
      Array.isArray(p.colors) &&
        p.colors.length > 0 &&
        p.colors.length <= 32 &&
        p.colors.every(
          (c) =>
            Array.isArray(c) &&
            c.length === 3 &&
            c.every((x) => integer(x, 255)),
        ),
    )
    check(
      typeof v.thumbnail === 'string' &&
        v.thumbnail.length < 400000 &&
        /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(v.thumbnail),
    )
    const head = atob(v.thumbnail.split(',')[1].slice(0, 32))
    check(
      head.length === 24 &&
        head.slice(1, 4) === 'PNG' &&
        head.slice(12, 16) === 'IHDR',
    )
    for (const pos of [16, 20]) {
      let n = 0
      for (let i = 0; i < 4; i++) n = n * 256 + head.charCodeAt(pos + i)
      check(n > 0 && n <= 256)
    }
    clean.reference = {
      count: p.count,
      grid: p.grid,
      tone: p.tone,
      flat: p.flat,
      edge: p.edge,
      grain: p.grain,
      dark: p.dark,
      colors: p.colors,
    }
    clean.thumbnail = v.thumbnail
    return clean
  }
  function sync() {
    const s = current,
      ref = s.style === 'ref',
      p = s.reference
    el('look').value = s.style
    el('lookName').textContent = name(s)
    el('lookMix').value = s.weight
    el('tidy').value = s.clean
    el('lookPct').value = s.weight + '%'
    el('tidyPct').value = s.clean + '%'
    el('justColors').checked = s.paletteOnly
    el('refDetails').hidden = !ref
    el('styling').hidden = s.style === 'none'
    el('tidy').disabled = s.paletteOnly
    el('lookHelp').textContent = ref
      ? '100% 强度配合自动色板可锁定参考色。想保留原图色彩，可降低强度。'
      : StyleLab.styles[s.style]?.info || ''
    if (p) {
      el('refThumb').src = s.thumbnail
      el('refMetrics').textContent =
        p.count +
        ' 张 · ' +
        p.colors.length +
        ' 种参考色 · 同色相邻 ' +
        Math.round(p.flat * 100) +
        '% · 深线边界 ' +
        Math.round(p.edge * 100) +
        '%'
      el('refColors').replaceChildren(
        ...p.colors.map((c) => {
          const chip = document.createElement('i')
          chip.style.background = 'rgb(' + c.join(',') + ')'
          return chip
        }),
      )
    } else {
      el('refThumb').removeAttribute('src')
      el('refColors').replaceChildren()
    }
  }
  function apply(s, selectStyle = true) {
    current = s
    if (selectStyle && s.style !== 'none') {
      el('dither').checked = false
      if (!isAutoPalette(el('palette').value)) el('palette').value = 'auto'
    }
    sync()
    convert()
  }
  function stateFor(style, paletteOnly = false) {
    return { ...current, style, paletteOnly }
  }
  async function show(preview = current) {
    const ref = preview.reference
    const thumb = el('galleryThumb')
    thumb.hidden = !ref
    if (ref) thumb.src = preview.thumbnail
    else thumb.removeAttribute('src')
    el('galleryStats').textContent = ref
      ? ref.count +
        ' 张参考图 · ' +
        ref.colors.length +
        ' 种参考色 · 同色相邻 ' +
        Math.round(ref.flat * 100) +
        '% · 深线边界 ' +
        Math.round(ref.edge * 100) +
        '%'
      : '可同时选 1–6 张像素画。建议先裁去文字和界面。'
    const results = el('lookCards')
    const W = pixels.width,
      H = pixels.height
    el('styleInfo').textContent =
      W +
      ' × ' +
      H +
      ' px · 同一构图与算法 · 强度 ' +
      current.weight +
      '% · 点击结果应用，不含精修'
    const options = ['none', 'town', 'arcade', 'alloy'].map((k) => stateFor(k))
    if (ref)
      options.push(
        { ...preview, paletteOnly: true, style: 'ref' },
        { ...preview, paletteOnly: false, style: 'ref' },
      )
    const nodes = []
    const job =
      W * H >= 16384 ? Work.start('正在生成预览', options.length) : null
    try {
      for (const s of options) {
        if (job && !(await job.next(nodes.length))) return
        const button = document.createElement('button')
        const img = new Image()
        const { target } = render(
          W,
          H,
          el('method').value,
          el('outline').value,
          el('ratio').value === 'original',
          s,
          true,
        )
        img.src = target.toDataURL()
        img.alt = name(s)
        const title = document.createElement('b')
        title.textContent = name(s)
        const sub = document.createElement('small')
        sub.textContent =
          StyleLab.styles[s.style]?.info ||
          (s.style === 'none'
            ? '不应用风格处理'
            : s.paletteOnly
              ? '只使用提取的颜色'
              : '参考色、明暗、边线与色块')
        button.setAttribute(
          'aria-pressed',
          current.style === s.style &&
            current.paletteOnly === s.paletteOnly &&
            current.reference === s.reference,
        )
        button.append(img, title, sub)
        button.onclick = () => {
          gallery.close()
          apply({
            ...s,
            reference: preview.reference,
            thumbnail: preview.thumbnail,
          })
        }
        nodes.push(button)
      }
      if (job && !(await job.finish())) return
    } finally {
      job?.close()
    }
    results.replaceChildren(...nodes)
    if (!gallery.open) gallery.showModal()
  }
  function fit(image, limit) {
    const c = document.createElement('canvas')
    const scale = Math.min(1, limit / Math.max(image.width, image.height))
    c.width = Math.max(1, Math.round(image.width * scale))
    c.height = Math.max(1, Math.round(image.height * scale))
    const ctx = c.getContext('2d')
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(image, 0, 0, c.width, c.height)
    return c
  }
  async function read(files) {
    const job = ++revision
    const fromGallery = gallery.open
    const message = fromGallery
      ? el('refError')
      : document.querySelector('[role=alert]')
    message.textContent = ''
    try {
      if (files.length > 6) throw Error('一次最多选 6 张参考图。')
      const frames = []
      let thumbnail
      for (const file of files) {
        if (
          file instanceof File &&
          !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
        )
          throw Error('请使用 PNG、JPEG 或 WebP 参考图。')
        const img = file instanceof File ? await createImageBitmap(file) : file
        try {
          const c = fit(img, 1024)
          frames.push(c.getContext('2d').getImageData(0, 0, c.width, c.height))
          if (!thumbnail) thumbnail = fit(img, 224).toDataURL()
        } finally {
          img.close?.()
        }
      }
      if (job !== revision || fromGallery !== gallery.open) return
      const ref = StyleLab.learn(frames)
      const preview = { ...stateFor('ref'), reference: ref, thumbnail }
      if (gallery.open) show(preview)
      else apply(preview)
    } catch (e) {
      message.textContent = '导入参考图失败。' + e.message
      sync()
    }
  }
  const input = el('pixelRefs')
  input.onchange = () => {
    if (input.files.length) read([...input.files])
    input.value = ''
  }
  for (const key of ['useRef', 'refFile', 'galleryFile'])
    el(key).onclick = () => input.click()
  for (const key of ['refMap', 'mapExample'])
    el(key).onclick = () => read([referenceMap()])
  el('look').onchange = () => {
    if (el('look').value === 'ref' && !current.reference) {
      el('look').value = current.style
      input.click()
      return
    }
    apply(stateFor(el('look').value))
  }
  el('forgetRef').onclick = () => {
    revision++
    apply({ ...stateFor('none'), reference: null, thumbnail: '' })
  }
  el('justColors').onchange = () =>
    apply(stateFor('ref', el('justColors').checked))
  el('lookMix').oninput = el('tidy').oninput = () =>
    apply(
      {
        ...current,
        weight: +el('lookMix').value,
        clean: +el('tidy').value,
      },
      false,
    )
  gallery.onclose = () => {
    el('refError').textContent = ''
  }
  el('closeLooks').onclick = () => gallery.close()
  el('chooseLook').onclick = el('openLooks').onclick = () => show()
  sync()
  return {
    get current() {
      return current
    },
    save: () => structuredClone(current),
    validate,
    key: () =>
      current.style === 'none'
        ? 'none'
        : [
            current.style,
            current.weight,
            current.clean,
            current.paletteOnly,
            current.style === 'ref' ? current.reference : null,
          ],
    restore: (s) => {
      revision++
      current = s
      sync()
    },
    reset: () => {
      revision++
      current = { ...current, ...stateFor('none'), weight: 100, clean: 65 }
      sync()
    },
  }
})()
