const board = $('board'),
  editor = $('editor')
let draft, drag
const fields = { x: '左', y: '上', w: '宽', h: '高' }
for (const [key, title] of Object.entries(fields)) {
  const label = document.createElement('label')
  label.textContent = title
  const input = document.createElement('input')
  input.type = 'number'
  input.id = 'crop-' + key
  input.onchange = () => {
    draft[key] = +input.value
    paint()
  }
  label.append(input)
  document.querySelector('.coords').append(label)
}
function paint() {
  const W = source.width,
    H = source.height
  draft.x = clamp(draft.x, 0, W - 1)
  draft.y = clamp(draft.y, 0, H - 1)
  draft.w = clamp(draft.w, 1, W - draft.x)
  draft.h = clamp(draft.h, 1, H - draft.y)
  for (const key in fields) $('crop-' + key).value = draft[key]
  const { x, y, w, h } = draft
  Object.assign($('box').style, {
    left: (x / W) * 100 + '%',
    top: (y / H) * 100 + '%',
    width: (w / W) * 100 + '%',
    height: (h / H) * 100 + '%',
  })
  $('region').value = w + ' × ' + h
}
function drawBoard() {
  const scale = Math.min(
    (editor.clientWidth - 36) / source.width,
    (innerHeight * 0.52) / source.height,
  )
  const photo = $('photo')
  board.style.width = source.width * scale + 'px'
  board.style.height = source.height * scale + 'px'
  photo.width = Math.max(1, Math.round(source.width * scale * devicePixelRatio))
  photo.height = Math.max(
    1,
    Math.round(source.height * scale * devicePixelRatio),
  )
  photo.getContext('2d').drawImage(source, 0, 0, photo.width, photo.height)
  paint()
}
$('crop').onclick = () => {
  draft = { ...region }
  editor.showModal()
  drawBoard()
}
window.addEventListener('resize', () => {
  if (editor.open) drawBoard()
})
$('cancel').onclick = () => editor.close()
editor.onclose = () => (drag = null)
$('all').onclick = () => {
  draft = { x: 0, y: 0, w: source.width, h: source.height }
  paint()
}
function inscribe(ratio) {
  const w = Math.min(draft.w, draft.h * ratio),
    h = w / ratio
  draft = {
    x: draft.x + (draft.w - w) / 2,
    y: draft.y + (draft.h - h) / 2,
    w,
    h,
  }
  paint()
}
$('square').onclick = () => inscribe(1)
$('match').onclick = () => inscribe(pixels.width / pixels.height)
function point(e) {
  const r = board.getBoundingClientRect()
  return {
    x: clamp(((e.clientX - r.left) * source.width) / r.width, 0, source.width),
    y: clamp(
      ((e.clientY - r.top) * source.height) / r.height,
      0,
      source.height,
    ),
  }
}
board.onpointerdown = (e) => {
  if (!e.isPrimary || e.button !== 0) return
  const { x, y, w, h } = draft
  const corner = e.target.dataset.corner
  const start = point(e)
  const anchor = corner
    ? {
        x: corner.endsWith('w') ? x + w : x,
        y: corner.startsWith('n') ? y + h : y,
      }
    : start
  drag = {
    start,
    anchor,
    rect: { ...draft },
    move: e.target === $('box'),
    id: e.pointerId,
  }
  board.setPointerCapture(e.pointerId)
}
board.onpointermove = (e) => {
  if (drag?.id !== e.pointerId) return
  const p = point(e),
    { rect, start, anchor } = drag
  if (drag.move) {
    draft.x = clamp(rect.x + p.x - start.x, 0, source.width - rect.w)
    draft.y = clamp(rect.y + p.y - start.y, 0, source.height - rect.h)
  } else {
    draft = {
      x: Math.min(anchor.x, p.x),
      y: Math.min(anchor.y, p.y),
      w: Math.abs(anchor.x - p.x),
      h: Math.abs(anchor.y - p.y),
    }
  }
  paint()
}
board.onlostpointercapture = () => (drag = null)
$('apply').onclick = async () => {
  const { x, y, w, h } = draft
  const image = source
  $('apply').disabled = true
  try {
    const cropped =
      w === image.width && h === image.height
        ? image
        : await createImageBitmap(image, x, y, w, h)
    if (source !== image || !editor.open) {
      if (cropped !== image) cropped.close()
      return
    }
    updateSelection(cropped, { x, y, w, h })
    editor.close()
  } finally {
    $('apply').disabled = false
  }
}
