// Keep manual edits separate from automatic results and from the source.
const Paint = (() => {
  const el = (id) => document.getElementById(id)
  const dialog = el('paint'),
    board = el('draftCanvas'),
    ctx = board.getContext('2d', { willReadFrequently: true })
  const edits = new Map()
  let key, output, original, colors, onApply, tool, drag
  const undo = [],
    redo = []
  const hex = (rgb) =>
    '#' +
    Array.from(rgb)
      .slice(0, 3)
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  function attach(id, pixels, palette, refresh) {
    key = id
    output = pixels
    onApply = refresh
    const target = output.getContext('2d')
    original = target.getImageData(0, 0, output.width, output.height)
    colors = palette.map(hex)
    el('edited').hidden = !edits.has(key)
    const frame = edits.get(key)
    if (frame && frame.width === output.width && frame.height === output.height)
      target.putImageData(frame, 0, 0)
  }
  function reset() {
    dialog.close()
    edits.clear()
    drag = null
  }
  function select(mode) {
    tool = mode
    for (const id of ['erase', 'pick', 'pan'])
      el(id).setAttribute('aria-pressed', mode === id)
    board.style.cursor =
      mode === 'pan' ? 'grab' : mode === 'pick' ? 'copy' : 'crosshair'
  }
  function snapshot() {
    return ctx.getImageData(0, 0, board.width, board.height)
  }
  function state() {
    el('undo').disabled = !undo.length
    el('redo').disabled = !redo.length
  }
  function save() {
    undo.push(snapshot())
    if (undo.length > 32) undo.shift()
    redo.length = 0
    state()
  }
  function step(from, to) {
    if (!from.length) return
    to.push(snapshot())
    ctx.putImageData(from.pop(), 0, 0)
    state()
  }

  const pad = el('pad')
  let zoom = 1,
    offsetX = 0,
    offsetY = 0,
    moving,
    space = false
  function fit() {
    const base = Math.min(
      (pad.clientWidth - 8) / board.width,
      (pad.clientHeight - 8) / board.height,
    )
    const scale = base * zoom
    const bound = (value, size, view) =>
      Math.sign(value) *
      Math.min(Math.abs(value), Math.max(0, (size - view) / 2 + 4))
    offsetX = bound(offsetX, board.width * scale, pad.clientWidth)
    offsetY = bound(offsetY, board.height * scale, pad.clientHeight)
    const grid = el('paintGrid')
    for (const node of [board, grid]) {
      node.style.width = board.width * scale + 'px'
      node.style.height = board.height * scale + 'px'
      node.style.left = pad.clientWidth / 2 + offsetX + 'px'
      node.style.top = pad.clientHeight / 2 + offsetY + 'px'
    }
    grid.style.backgroundSize =
      100 / board.width + '% ' + 100 / board.height + '%'
    grid.hidden = scale < 10
    el('zoom').value = Math.round(zoom * 100) + '%'
    el('minus').disabled = zoom <= 1
    el('plus').disabled = zoom >= 48
  }
  function magnify(factor, e) {
    const r = pad.getBoundingClientRect(),
      x = e ? e.clientX - r.left - r.width / 2 : 0,
      y = e ? e.clientY - r.top - r.height / 2 : 0
    const next = Math.min(48, Math.max(1, zoom * factor))
    offsetX = x - ((x - offsetX) * next) / zoom
    offsetY = y - ((y - offsetY) * next) / zoom
    zoom = next
    fit()
  }
  function home() {
    zoom = 1
    offsetX = offsetY = 0
    fit()
  }
  el('plus').onclick = () => magnify(2)
  el('minus').onclick = () => magnify(0.5)
  el('fitPaint').onclick = home
  pad.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (!drag && !moving) magnify(e.deltaY < 0 ? 1.3 : 1 / 1.3, e)
    },
    { passive: false },
  )
  dialog.onkeydown = (e) => {
    if (e.code === 'Space' && e.target.tagName !== 'INPUT') {
      space = true
      e.preventDefault()
    }
  }
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') space = false
  })
  window.addEventListener('blur', () => (space = false))
  pad.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || (!space && tool !== 'pan' && e.button !== 1)) return
      e.preventDefault()
      e.stopPropagation()
      moving = {
        id: e.pointerId,
        x: e.clientX - offsetX,
        y: e.clientY - offsetY,
      }
      pad.setPointerCapture(e.pointerId)
    },
    true,
  )
  pad.onpointermove = (e) => {
    if (moving?.id === e.pointerId) {
      offsetX = e.clientX - moving.x
      offsetY = e.clientY - moving.y
      fit()
    }
    const [x, y] = point(e)
    el('xy').textContent = x + ', ' + y
  }
  pad.onlostpointercapture = () => (moving = null)
  el('touchup').onclick = () => {
    drag = null
    undo.length = redo.length = 0
    board.width = output.width
    board.height = output.height
    ctx.drawImage(output, 0, 0)
    const set = new Set(colors),
      data = snapshot().data
    for (let i = 0; i < data.length && set.size < 32; i += 4)
      if (data[i + 3]) set.add(hex(data.subarray(i, i + 3)))
    el('swatches').replaceChildren(
      ...Array.from(set, (color) => {
        const item = document.createElement('button')
        item.title = color
        item.setAttribute('aria-label', color)
        item.style.background = color
        item.onclick = () => {
          el('brush').value = color
          select('brush')
        }
        return item
      }),
    )
    el('brush').value = set.values().next().value || '#231830'
    select('brush')
    state()
    dialog.showModal()
    el('xy').textContent = ''
    home()
  }
  new ResizeObserver(() => {
    if (dialog.open) fit()
  }).observe(el('pad'))
  el('brush').oninput = el('brush').onclick = () => select('brush')
  for (const mode of ['pick', 'erase', 'pan'])
    el(mode).onclick = () => select(tool === mode ? 'brush' : mode)
  function point(e) {
    const r = board.getBoundingClientRect()
    const coord = (position, size, count) =>
      Math.max(0, Math.min(count - 1, Math.floor((position / size) * count)))
    return [
      coord(e.clientX - r.left, r.width, board.width),
      coord(e.clientY - r.top, r.height, board.height),
    ]
  }
  function line(e) {
    if (!drag || drag.id !== e.pointerId) return
    const [x, y] = point(e)
    const dx = x - drag.x,
      dy = y - drag.y,
      n = Math.max(1, Math.abs(dx), Math.abs(dy))
    ctx.fillStyle = el('brush').value
    for (let i = 0; i <= n; i++) {
      const u = Math.round(drag.x + (dx * i) / n),
        v = Math.round(drag.y + (dy * i) / n)
      if (tool === 'erase') ctx.clearRect(u, v, 1, 1)
      else ctx.fillRect(u, v, 1, 1)
    }
    drag.x = x
    drag.y = y
  }
  board.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    const [x, y] = point(e)
    if (tool === 'pick') {
      const color = ctx.getImageData(x, y, 1, 1).data
      if (color[3]) el('brush').value = hex(color)
      select('brush')
      return
    }
    save()
    board.setPointerCapture(e.pointerId)
    drag = { x, y, id: e.pointerId }
    line(e)
  }
  board.onpointermove = line
  board.onlostpointercapture = () => (drag = null)
  el('undo').onclick = () => step(undo, redo)
  el('redo').onclick = () => step(redo, undo)
  el('clearPaint').onclick = () => {
    save()
    ctx.putImageData(original, 0, 0)
  }
  el('discard').onclick = () => dialog.close()
  dialog.oncancel = (e) => {
    if (undo.length && !confirm(Language.text('放弃未应用的精修吗？')))
      e.preventDefault()
  }
  dialog.onclose = () => {
    space = false
    moving = null
    undo.length = redo.length = 0
    drag = null
  }
  el('commitPaint').onclick = () => {
    const frame = snapshot()
    if (frame.data.every((v, i) => v === original.data[i])) edits.delete(key)
    else edits.set(key, frame)
    el('edited').hidden = !edits.has(key)
    output.getContext('2d').putImageData(frame, 0, 0)
    dialog.close()
    onApply()
    Studio.record(true)
  }
  function allowReplace() {
    return (
      !window.Studio?.dirty ||
      (!edits.size &&
        !Scene.active &&
        !Layers.active &&
        selection === source &&
        !el('name').hasAttribute('data-file') &&
        !PixelStyle.current.reference) ||
      window.confirm(Language.text('切换图片会清除未保存的修改，继续吗？'))
    )
  }
  // Only this applied scene is reproducible after opening the project.
  // Scene revisions are local to a browser session, so store the key suffix.
  function saveEdits() {
    const copies = []
    for (const [id, frame] of edits) {
      const [, revision, ...options] = JSON.parse(id)
      if (revision === Scene.version)
        copies.push({ options, frame, active: id === key })
    }
    return copies
  }
  function restoreEdits(copies) {
    edits.clear()
    const [crop, revision] = JSON.parse(key)
    for (const { options, frame, active } of copies) {
      const id = active ? key : JSON.stringify([crop, revision, ...options])
      edits.set(id, frame)
    }
    const restored = edits.get(key)
    if (restored) output.getContext('2d').putImageData(restored, 0, 0)
    el('edited').hidden = !restored
    onApply()
  }
  return {
    attach,
    reset,
    allowReplace,
    saveEdits,
    restoreEdits,
    capture: () => new Map(edits),
    restore(map) {
      edits.clear()
      for (const [id, frame] of map) edits.set(id, frame)
    },
  }
})()
