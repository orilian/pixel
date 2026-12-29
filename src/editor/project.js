/* Project format v1: 8-byte signature, little-endian metadata length and PNG
 * length, UTF-8 JSON, lossless source PNG, then raw RGBA edit variants.
 * A trailing little-endian CRC32 detects truncated and damaged files. */
;(() => {
  const magic = 'PIXELKT1'
  const MiB = 1024 * 1024
  const maxFile = 192 * MiB
  const maxMetadata = 32 * MiB
  const maxEdits = 32 * MiB
  const settings = [
    'width',
    'height',
    'ratio',
    'frame',
    'shift',
    'coverage',
    'method',
    'outline',
    'strength',
    'palette',
    'simplify',
    'cleanup',
    'dither',
    'grid',
    'scale',
  ]
  const el = (id) => document.getElementById(id)
  const toolbar = document.createElement('div')
  toolbar.id = 'projectActions'
  toolbar.innerHTML =
    '<button id="openProject">打开项目</button><button id="saveProject" title="项目包含完整原图和裁掉的区域，分享成图请导出 PNG">保存项目</button><input type="file" id="projectFile" hidden accept=".pixelkit">'
  el('open').before(toolbar)
  const note = document.createElement('div')
  note.id = 'projectNote'
  note.setAttribute('role', 'status')
  note.hidden = true
  document.body.append(note)

  function requireValid(value, message = '项目文件损坏或格式不兼容。') {
    if (!value) throw new Error(message)
  }
  const integer = (value, min, max) =>
    Number.isInteger(value) && value >= min && value <= max
  function checkDimensions(w, h) {
    requireValid(
      integer(w, 1, 16384) && integer(h, 1, 16384) && w * h <= 32 * 1024 * 1024,
      '项目原图需在 3,355 万像素以内，且每边不超过 16,384 像素。',
    )
  }
  const crcTable = Uint32Array.from({ length: 256 }, (_, x) => {
    for (let k = 0; k < 8; k++) x = x & 1 ? 0xedb88320 ^ (x >>> 1) : x >>> 1
    return x
  })
  async function checksum(blob) {
    let crc = 0xffffffff
    const reader = blob.stream().getReader()
    for (;;) {
      const { value, done } = await reader.read()
      if (done) return (crc ^ 0xffffffff) >>> 0
      for (let i = 0; i < value.length; i++)
        crc = (crc >>> 8) ^ crcTable[(crc ^ value[i]) & 255]
    }
  }
  function getSettings() {
    return Object.fromEntries(
      settings.map((id) => {
        const field = el(id)
        return [id, field.type === 'checkbox' ? field.checked : field.value]
      }),
    )
  }
  window.ProjectSettings = {
    get: getSettings,
    restore(options) {
      for (const id of settings) {
        const field = el(id)
        field[field.type === 'checkbox' ? 'checked' : 'value'] = options[id]
      }
    },
  }
  function validateSettings(values) {
    for (const id of settings) {
      const field = el(id),
        value = values[id]
      if (field.type === 'checkbox') requireValid(typeof value === 'boolean')
      else if (field.options)
        requireValid(
          Array.from(field.options).some((option) => value === option.value),
        )
      else
        requireValid(
          typeof value === 'string' &&
            String(+value) === value &&
            integer(+value, +field.min, +field.max),
        )
    }
    requireValid(
      +values.scale * Math.max(+values.width, +values.height) <= 4096,
    )
    requireValid(!values.dither || !values.simplify)
  }
  function state() {
    return {
      image: source,
      part: selection,
      name: el('name').textContent,
      crop: { ...region },
      options: getSettings(),
      actual: el('actual').getAttribute('aria-pressed') === 'true',
      scene: Scene.serialize(),
      style: PixelStyle.save(),
      edits: Paint.saveEdits(),
    }
  }
  async function losslessPng(image) {
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    canvas.getContext('2d').drawImage(image, 0, 0)
    const png = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    )
    canvas.width = canvas.height = 1
    requireValid(png, '浏览器无法保存原图，请降低原图尺寸。')
    return png
  }
  async function pack() {
    const { image, part, edits, ...info } = state()
    checkDimensions(image.width, image.height)
    validateSettings(info.options)
    if (info.scene) Scene.validate(info.scene, info.crop.w, info.crop.h)
    const size = edits.reduce((sum, e) => sum + e.frame.data.byteLength, 0)
    requireValid(
      edits.length <= 512 && size <= maxEdits,
      '精修记录超过 32 MiB 或 512 个版本。请还原部分不需要的精修版本后重试。',
    )
    const meta = new TextEncoder().encode(
      JSON.stringify({
        ...info,
        edits: edits.map(({ options, active, frame }) => ({
          options,
          active,
          w: frame.width,
          h: frame.height,
        })),
      }),
    )
    requireValid(
      meta.length <= maxMetadata,
      '项目数据过大，请减少选区标记后重试。',
    )
    const png = await losslessPng(image)
    const head = new Uint8Array(16)
    head.set(new TextEncoder().encode(magic))
    const view = new DataView(head.buffer)
    view.setUint32(8, meta.length, true)
    view.setUint32(12, png.size, true)
    const body = new Blob([head, meta, png, ...edits.map((e) => e.frame.data)])
    requireValid(body.size + 4 <= maxFile, '项目超过 192 MiB，请降低原图尺寸。')
    const tail = new DataView(new ArrayBuffer(4))
    tail.setUint32(0, await checksum(body), true)
    return new Blob([body, tail], { type: 'application/octet-stream' })
  }
  async function read(file) {
    requireValid(file.size <= maxFile, '项目超过 192 MiB，无法打开。')
    requireValid(file.size >= 53)
    const header = await file.slice(0, 16).arrayBuffer()
    const head = new DataView(header)
    requireValid(
      new TextDecoder().decode(header.slice(0, 8)) === magic,
      '请选择像素炼金保存的 .pixelkit 项目文件。',
    )
    const metaSize = head.getUint32(8, true),
      sourceSize = head.getUint32(12, true)
    const start = 16 + metaSize,
      end = start + sourceSize
    requireValid(
      metaSize <= maxMetadata &&
        sourceSize >= 33 &&
        end <= file.size - 4 &&
        file.size - end - 4 <= maxEdits,
    )
    const expected = new DataView(await file.slice(-4).arrayBuffer()).getUint32(
      0,
      true,
    )
    requireValid(
      (await checksum(file.slice(0, -4))) === expected,
      '项目校验失败，文件可能已损坏。',
    )
    const doc = JSON.parse(await file.slice(16, start).text())
    requireValid(
      typeof doc.name === 'string' &&
        doc.name.length <= 1024 &&
        typeof doc.actual === 'boolean',
    )
    if (
      doc.options?.ratio === undefined &&
      typeof doc.options?.lock === 'boolean'
    )
      doc.options.ratio = doc.options.lock ? 'original' : 'free'
    if (doc.options && doc.options.cleanup === undefined)
      doc.options.cleanup = false
    validateSettings(doc.options)
    const png = file.slice(start, end, 'image/png')
    const ihdr = new DataView(await png.slice(0, 24).arrayBuffer())
    requireValid(
      ihdr.getUint32(0) === 0x89504e47 &&
        ihdr.getUint32(4) === 0x0d0a1a0a &&
        ihdr.getUint32(8) === 13 &&
        ihdr.getUint32(12) === 0x49484452,
    )
    const width = ihdr.getUint32(16),
      height = ihdr.getUint32(20)
    checkDimensions(width, height)
    const { x, y, w, h } = doc.crop
    requireValid(
      integer(x, 0, width - 1) &&
        integer(y, 0, height - 1) &&
        integer(w, 1, width - x) &&
        integer(h, 1, height - y),
    )
    const crop = { x, y, w, h }
    const style = PixelStyle.validate(doc.style)
    if (doc.scene !== null) Scene.validate(doc.scene, w, h)
    requireValid(doc.options.frame !== 'layers' || doc.scene?.layers)
    requireValid(Array.isArray(doc.edits) && doc.edits.length <= 512)
    let offset = end,
      hasActive = false
    const edits = []
    for (const item of doc.edits) {
      requireValid(
        integer(item.w, 1, 512) &&
          integer(item.h, 1, 512) &&
          typeof item.active === 'boolean',
      )
      requireValid(
        Array.isArray(item.options) &&
          item.options.length <= 64 &&
          JSON.stringify(item.options).length < 131072,
      )
      if (item.active) {
        requireValid(
          !hasActive &&
            item.w === +doc.options.width &&
            item.h === +doc.options.height,
        )
        hasActive = true
      }
      const next = offset + 4 * item.w * item.h
      requireValid(next <= file.size - 4)
      const bytes = new Uint8ClampedArray(
        await file.slice(offset, next).arrayBuffer(),
      )
      edits.push({
        active: item.active,
        options: item.options,
        frame: new ImageData(bytes, item.w, item.h),
      })
      offset = next
    }
    requireValid(offset === file.size - 4)
    const image = await createImageBitmap(png)
    try {
      requireValid(image.width === width && image.height === height)
      const part =
        w === width && h === height
          ? image
          : await createImageBitmap(image, x, y, w, h)
      return {
        image,
        part,
        name: doc.name,
        crop,
        options: doc.options,
        actual: doc.actual,
        style,
        scene: doc.scene,
        edits,
      }
    } catch (err) {
      image.close()
      throw err
    }
  }
  function release(snapshot) {
    if (snapshot.part !== snapshot.image) snapshot.part.close()
    snapshot.image.close?.()
  }
  function install(snapshot) {
    version++
    Paint.reset()
    Scene.reset()
    cache = null
    source = snapshot.image
    selection = snapshot.part
    region = snapshot.crop
    el('crop').textContent = selection === source ? '裁剪图片' : '调整裁剪'
    el('name').dataset.file = 'true'
    el('name').textContent = snapshot.name
    if (snapshot.scene !== null) Scene.restore(snapshot.scene, selection)
    ProjectSettings.restore(snapshot.options)
    el('actual').setAttribute('aria-pressed', String(snapshot.actual))
    PixelStyle.restore(snapshot.style)
    convert()
    Paint.restoreEdits(snapshot.edits)
    document.querySelector('[role=alert]').textContent = ''
  }
  async function openFile(file) {
    const incoming = await read(file)
    if (!Paint.allowReplace()) {
      release(incoming)
      return '已取消打开。'
    }
    const previous = state()
    try {
      install(incoming)
    } catch (err) {
      release(incoming)
      install(previous)
      throw err
    }
    release(previous)
    Studio.saved()
    return '已打开项目 · ' + incoming.name
  }
  async function saveFile() {
    const blob = await pack()
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    const safeName = el('name')
      .textContent.replace(/\.[^.]+$/, '')
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '-')
      .slice(0, 80)
    link.download = (safeName || '像素炼金') + '.pixelkit'
    link.click()
    Studio.saved()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    return '已请求下载项目 · ' + (blob.size / MiB).toFixed(2) + ' MiB'
  }
  let busy = false,
    timer
  async function run(label, op) {
    if (busy) return
    busy = true
    clearTimeout(timer)
    const main = document.querySelector('main')
    el('open').disabled = true
    main.inert = true
    toolbar.inert = true
    note.hidden = false
    note.textContent = label
    try {
      note.textContent = await op()
    } catch (err) {
      note.textContent =
        err.constructor === Error
          ? err.message
          : '项目读写失败，请检查文件和浏览器可用内存。'
    } finally {
      busy = false
      el('open').disabled = false
      main.inert = false
      toolbar.inert = false
      timer = setTimeout(() => (note.hidden = true), 5500)
    }
  }
  el('saveProject').onclick = () => run('正在打包项目…', saveFile)
  el('openProject').onclick = () => el('projectFile').click()
  el('projectFile').onchange = (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (file) run('正在检查项目…', () => openFile(file))
  }
  for (const type of ['drop', 'paste'])
    window.addEventListener(
      type,
      (e) => {
        const file =
          type === 'drop' ? e.dataTransfer.files[0] : e.clipboardData.files[0]
        const isProject = file?.name.toLowerCase().endsWith('.pixelkit')
        if (!busy && !isProject) return
        e.preventDefault()
        e.stopPropagation()
        document.body.classList.remove('drag')
        if (!busy && !document.querySelector('dialog[open]'))
          run('正在检查项目…', () => openFile(file))
      },
      true,
    )
})()
