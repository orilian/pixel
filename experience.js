// Parameter history is scoped to one crop and applied scene. Pixel buffers
// are immutable snapshots shared across settings, not copies of the source.
window.Studio = (() => {
  let back = [],
    forward = [],
    current,
    checkpoint,
    restoring = false,
    dragging = null
  const defaults = {
    coverage: '100',
    shift: '50',
    strength: '60',
    tidy: '65',
    lookMix: '100',
    palette: 'auto',
    outline: 'auto',
    method: 'smart',
  }
  const resets = []
  function update() {
    $('undoSettings').disabled = !back.length
    $('redoSettings').disabled = !forward.length
    $('unsaved').hidden = current === checkpoint
    for (const [id, b] of resets) b.disabled = $(id).value === defaults[id]
  }
  function capture() {
    const options = ProjectSettings.get()
    const style = PixelStyle.current
    return { options, style, scene: Scene.version, edits: Paint.capture() }
  }
  function record(paint = false) {
    if (restoring) return
    const next = capture()
    if (current && next.scene === current.scene) {
      if (
        !paint &&
        next.style === current.style &&
        JSON.stringify(current.options) === JSON.stringify(next.options)
      )
        return
      if (!dragging?.recorded) {
        back.push(current)
        if (back.length > 24) back.shift()
        if (dragging) dragging.recorded = true
      }
    } else back = []
    forward = []
    current = next
    update()
  }
  function saved() {
    if (!current || current.scene !== Scene.version) {
      back = []
      forward = []
    }
    current = checkpoint = capture()
    dragging = null
    update()
  }
  function step(from, to) {
    if (!from.length) return
    to.push(current)
    current = from.pop()
    restoring = true
    try {
      ProjectSettings.restore(current.options)
      PixelStyle.restore(current.style)
      Paint.restore(current.edits)
      convert()
    } finally {
      restoring = false
      update()
    }
  }
  $('undoSettings').onclick = () => step(back, forward)
  $('redoSettings').onclick = () => step(forward, back)
  for (const id in defaults) {
    const control = $(id),
      label = document.querySelector('label[for="' + id + '"]')
    const b = document.createElement('button')
    b.textContent = '↺'
    b.className = 'singleReset'
    b.title = '重置此项'
    b.setAttribute('aria-label', '重置此项 · ' + label.textContent.trim())
    b.onclick = () => {
      control.value = defaults[id]
      control.dispatchEvent(
        new Event(control.type === 'range' ? 'input' : 'change', {
          bubbles: true,
        }),
      )
    }
    if (id === 'method') {
      const row = document.createElement('div')
      row.className = 'row'
      label.before(row)
      row.append(label)
    }
    label.after(b)
    resets.push([id, b])
  }
  // Defer costly large-canvas slider renders until release. Input values
  // still track the pointer, and the final change is committed synchronously.
  let pending
  document.addEventListener(
    'input',
    (e) => {
      if (
        dragging &&
        pixels.width * pixels.height >= 65536 &&
        e.target.matches('aside input[type=range]')
      ) {
        pending = e.target
        e.stopPropagation()
      }
    },
    true,
  )
  function flush() {
    if (!pending) return
    const field = pending
    pending = null
    field.oninput?.()
  }
  document.addEventListener('change', flush, true)
  document.addEventListener('pointerdown', (e) => {
    if (e.target.matches('aside input[type=range]'))
      dragging = { recorded: false }
  })
  for (const type of ['pointerup', 'pointercancel', 'blur'])
    window.addEventListener(type, () => {
      flush()
      dragging = null
    })
  for (const id of ['scale', 'grid'])
    $(id).addEventListener('change', () => record())
  document.addEventListener('keydown', (e) => {
    if (
      !(e.ctrlKey || e.metaKey) ||
      e.altKey ||
      e.target.matches('input:not([type=range]),textarea,[contenteditable]') ||
      $('projectActions').inert
    )
      return
    const key = e.key.toLowerCase()
    if (!['z', 'y'].includes(key)) return
    const pair = $('paint').open
      ? ['undo', 'redo']
      : $('separate').open
        ? ['backMask', 'redoMask']
        : $('layerDialog').open
          ? ['layerUndo', 'layerRedo']
          : document.querySelector('dialog[open]')
            ? null
            : ['undoSettings', 'redoSettings']
    if (!pair) return
    e.preventDefault()
    $(pair[Number(key === 'y' || e.shiftKey)]).click()
  })
  window.addEventListener('beforeunload', (e) => {
    if (
      current === checkpoint &&
      !($('layerDialog').open && !$('layerUndo').disabled) &&
      !($('paint').open && !$('undo').disabled) &&
      !($('separate').open && !$('backMask').disabled)
    )
      return
    e.preventDefault()
    e.returnValue = true
  })
  saved()
  return {
    saved,
    record,
    get dirty() {
      return current !== checkpoint
    },
  }
})()

$('feedbackOpen').onclick = () => {
  // Explicit allowlist. Exclude URLs, filenames, user color codes, artwork
  // and the full user agent string.
  const browser =
    navigator.userAgent.match(/(?:Edg|Firefox|Chrome|Version)\/\d+/g)?.pop() ||
    'Other'
  $('diagnostics').value = [
    'Pixel Alchemy 1.3.0 · ' +
      (location.protocol === 'file:' ? 'local' : 'web'),
    browser + ' · ' + document.documentElement.lang,
    'Canvas ' + pixels.width + ' × ' + pixels.height,
    'Method ' + $('method').value + ' · ' + $('outline').value,
    'Palette ' + $('palette').value + ' · dither ' + $('dither').checked,
    'Style ' + PixelStyle.current.style + ' · cleanup ' + $('cleanup').checked,
  ].join('\n')
  $('copyInfo').textContent = '复制诊断信息'
  $('feedback').showModal()
}
$('copyInfo').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('diagnostics').value)
    $('copyInfo').textContent = '已复制'
  } catch {
    $('diagnostics').select()
    $('copyInfo').textContent = '请手动复制'
  }
}
$('feedbackClose').onclick = () => $('feedback').close()
Language.init()
