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
    if (edits.has(key)) target.putImageData(edits.get(key), 0, 0)
  }
  function reset() {
    dialog.close()
    edits.clear()
    drag = null
  }
  function select(mode) {
    tool = mode
    for (const id of ['erase', 'pick'])
      el(id).setAttribute('aria-pressed', mode === id)
    board.style.cursor = mode === 'pick' ? 'copy' : 'crosshair'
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
  function fit() {
    const scale = Math.min(
      (el('pad').clientWidth - 8) / board.width,
      (el('pad').clientHeight - 8) / board.height,
    )
    board.style.width = board.width * scale + 'px'
    board.style.height = board.height * scale + 'px'
    const grid = el('paintGrid')
    grid.style.width = board.style.width
    grid.style.height = board.style.height
    grid.style.backgroundSize =
      100 / board.width + '% ' + 100 / board.height + '%'
    grid.hidden = scale < 12
  }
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
    fit()
  }
  new ResizeObserver(() => {
    if (dialog.open) fit()
  }).observe(el('pad'))
  el('brush').oninput = el('brush').onclick = () => select('brush')
  for (const mode of ['pick', 'erase'])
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
  dialog.onclose = () => {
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
  }
  function allowReplace() {
    return (
      !edits.size ||
      window.confirm('切换图片会清空当前图片的精修记录。已导出需要的版本吗？')
    )
  }
  return { attach, reset, allowReplace }
})()
