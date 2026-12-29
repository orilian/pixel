// Each layer stores its source crop and one uniform transform. All geometry
// is measured in fractions of the output frame, never in CSS pixels.
const Layers = (() => {
  const el = (id) => document.getElementById(id)
  const names = { back: '背景', hero: '主体', prop: '物品', fx: '特效' }
  const button = document.createElement('button')
  button.id = 'layers'
  button.textContent = '图层与排布'
  el('scene').after(button)
  const option = new Option('图层构图', 'layers')
  option.hidden = option.disabled = true
  el('frame').add(option)
  const dialog = document.createElement('dialog')
  dialog.id = 'layerDialog'
  dialog.innerHTML = `
 <div class="bar"><strong>图层与排布</strong><div class="row"><button id="layerUndo">撤销</button><button id="layerRedo">重做</button><button id="layerCancel">取消</button></div></div>
 <div class="layerLayout">
   <div>
     <div id="layerPreview"><canvas id="layerArt" aria-label="拖动图层"></canvas></div>
     <div class="row"><small id="layerFormat"></small><button id="layerAuto">智能排布</button><button id="layerPortrait">角色近景</button><button id="layerFit">全部放入</button><button id="layerReset">原始位置</button></div>
     <small id="layerWarning" role="status"></small>
   </div>
   <div>
     <div class="row"><strong>图层</strong><small>上方图层在前</small></div>
     <div id="layerList"></div>
     <div class="row"><label for="layerSize">缩放</label><output id="layerPercent"></output></div>
     <input type="range" min="5" max="400" id="layerSize">
     <div class="row"><label>中心 X <input type="number" id="layerX" step="0.5"></label><label>中心 Y <input type="number" id="layerY" step="0.5"></label></div>
     <div class="row"><label for="layerMargin">透明边距</label><output id="layerPad"></output></div>
     <input type="range" min="0" max="20" id="layerMargin">
     <small>画布上拖动图层，滚轮缩放。移开物品后原位置可能留空。修改主体选区会清除排布。</small>
     <button id="layerScene">返回主体面板分层</button>
     <button id="layerApply" class="primary">应用图层构图</button>
   </div>
 </div>`
  document.body.append(dialog)
  let saved = null,
    art = null,
    editing = null,
    selected,
    drag,
    cache
  const view = el('layerArt')
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
  const clone = (value) => JSON.parse(JSON.stringify(value))
  function reset() {
    saved = art = editing = drag = cache = null
    dialog.close()
    if (el('frame').value === 'layers') el('frame').value = 'contain'
    option.hidden = option.disabled = true
    button.textContent = '图层与排布'
  }
  function build(input) {
    const { w, h, data, d, mask, backdrop } = Scene.layerSource(input)
    const images = {}
    for (let i = 0; i < w * h; i++) {
      const k = i * 4,
        m = d?.marks[i]
      if (!data.data[k + 3] || m === 2) continue
      const id =
        m === 4
          ? 'fx'
          : m === 3
            ? 'prop'
            : m === 1 || (mask ? mask[i] >= d.threshold : !d?.isolate)
              ? 'hero'
              : 'back'
      const piece = (images[id] ??= {
        pixels: new ImageData(w, h),
        left: w,
        top: h,
        right: 0,
        bottom: 0,
      })
      const color = id === 'back' && d.muted && backdrop ? backdrop : data.data
      for (let c = 0; c < 3; c++) piece.pixels.data[k + c] = color[k + c]
      piece.pixels.data[k + 3] = data.data[k + 3]
      const x = i % w,
        y = Math.floor(i / w)
      piece.left = Math.min(piece.left, x)
      piece.top = Math.min(piece.top, y)
      piece.right = Math.max(piece.right, x + 1)
      piece.bottom = Math.max(piece.bottom, y + 1)
    }
    for (const [id, p] of Object.entries(images)) {
      const canvas = document.createElement('canvas')
      const width = (canvas.width = p.right - p.left),
        height = (canvas.height = p.bottom - p.top)
      const ctx = canvas.getContext('2d')
      ctx.putImageData(p.pixels, -p.left, -p.top)
      const alpha = new Uint8Array(width * height)
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++)
          alpha[y * width + x] =
            p.pixels.data[((y + p.top) * w + p.left + x) * 4 + 3]
      images[id] = { canvas, x: p.left, y: p.top, w: width, h: height, alpha }
    }
    return {
      w,
      h,
      images,
      faces: d?.protect ? d.faces : [],
      visible: {
        back: !d?.isolate,
        hero: true,
        prop: d?.objects !== false,
        fx: d?.effects !== false,
      },
    }
  }
  function bounds(layer, state, W, H) {
    const p = art.images[layer.id]
    const pad = 1 - state.pad / 50
    const scale = Math.min(W / p.w, H / p.h) * layer.size * pad
    const w = p.w * scale,
      h = p.h * scale
    return {
      x: (0.5 + (layer.x - 0.5) * pad) * W - w / 2,
      y: (0.5 + (layer.y - 0.5) * pad) * H - h / 2,
      w,
      h,
      scale,
    }
  }
  function initial(W, H) {
    const layers = []
    const base = Math.min(W / art.w, H / art.h)
    for (const id of Object.keys(names)) {
      const p = art.images[id]
      if (!p) continue
      layers.push({
        id,
        visible: art.visible[id],
        x: 0.5 + ((p.x + p.w / 2 - art.w / 2) * base) / W,
        y: 0.5 + ((p.y + p.h / 2 - art.h / 2) * base) / H,
        size: base / Math.min(W / p.w, H / p.h),
      })
    }
    return { layers, pad: 0 }
  }
  function paint(canvas, state, W, H) {
    const ratio = Math.max(1, Math.floor(1024 / Math.max(W, H)))
    canvas.width = W * ratio
    canvas.height = H * ratio
    const ctx = canvas.getContext('2d')
    ctx.scale(ratio, ratio)
    const margin = state.pad / 100
    ctx.beginPath()
    ctx.rect(W * margin, H * margin, W * (1 - 2 * margin), H * (1 - 2 * margin))
    ctx.clip()
    const faces = [],
      clipped = []
    let visible = false
    for (const layer of state.layers) {
      if (!layer.visible) continue
      const p = art.images[layer.id]
      const { x, y, w, h, scale } = bounds(layer, state, W, H)
      if (
        x + 0.001 < W * margin ||
        y + 0.001 < H * margin ||
        x + w > W * (1 - margin) + 0.001 ||
        y + h > H * (1 - margin) + 0.001
      )
        clipped.push(names[layer.id])
      if (layer.id === 'hero')
        for (const f of art.faces)
          faces.push({
            ...f,
            x: x + (f.x - p.x) * scale,
            y: y + (f.y - p.y) * scale,
            r: f.r * scale,
          })
      ctx.drawImage(p.canvas, x, y, w, h)
      visible = true
    }
    return { faces, clipped, visible }
  }
  function layout(W, H) {
    if (cache?.width === W && cache?.height === H) return cache
    const img = document.createElement('canvas')
    const { faces } = paint(img, saved, W, H)
    cache = {
      img,
      width: W,
      height: H,
      x: 0,
      y: 0,
      w: img.width,
      h: img.height,
      faces,
    }
    return cache
  }
  function validate(state) {
    if (
      !state ||
      !Number.isInteger(state.pad) ||
      state.pad < 0 ||
      state.pad > 20 ||
      !Array.isArray(state.layers) ||
      !state.layers.length ||
      state.layers.length > 4
    )
      throw Error('图层参数无效')
    const seen = new Set()
    for (const p of state.layers) {
      if (
        !p ||
        !Object.keys(names).includes(p.id) ||
        seen.has(p.id) ||
        typeof p.visible !== 'boolean' ||
        !Number.isFinite(p.size) ||
        p.size <= 0 ||
        p.size > 4 ||
        ![p.x, p.y].every((v) => Number.isFinite(v) && v >= -1 && v <= 2)
      )
        throw Error('图层变换无效')
      seen.add(p.id)
    }
    if (!state.layers.some((l) => l.visible)) throw Error('项目无可见图层')
  }
  function commit(state) {
    saved = clone(state)
    option.hidden = option.disabled = false
    cache = null
    button.textContent = '图层与排布 · ' + saved.layers.length + ' 层'
  }
  function restore(state, input) {
    validate(state)
    art = build(input)
    if (
      state.layers.some((l) => !art.images[l.id]) ||
      Object.keys(art.images).length !== state.layers.length
    )
      throw Error('项目图层与选区不一致')
    commit(state)
  }
  const dimensions = () => [pixels.width, pixels.height]
  const current = () => editing.layers.find((l) => l.id === selected)
  function select(id) {
    selected = id
    el('layerList').replaceChildren()
    for (const layer of [...editing.layers].reverse()) {
      const row = document.createElement('div')
      row.className = 'layerItem'
      row.dataset.selected = String(layer.id === id)
      const show = document.createElement('input')
      show.type = 'checkbox'
      show.checked = layer.visible
      show.setAttribute('aria-label', '显示' + names[layer.id])
      show.onchange = () => {
        layer.visible = show.checked
        select(layer.id)
      }
      row.append(show)
      const thumb = document.createElement('canvas')
      thumb.width = thumb.height = 40
      const p = art.images[layer.id],
        s = 40 / Math.max(p.w, p.h)
      thumb
        .getContext('2d')
        .drawImage(
          p.canvas,
          (40 - p.w * s) / 2,
          (40 - p.h * s) / 2,
          p.w * s,
          p.h * s,
        )
      thumb.onclick = () => select(layer.id)
      row.append(thumb)
      function add(title, fn, disable = false, aria = title) {
        const b = document.createElement('button')
        b.textContent = title
        b.disabled = disable
        b.onclick = fn
        b.setAttribute('aria-label', aria)
        row.append(b)
      }
      add(names[layer.id], () => select(layer.id))
      const i = editing.layers.indexOf(layer)
      function move(delta) {
        editing.layers.splice(i, 1)
        editing.layers.splice(i + delta, 0, layer)
        select(layer.id)
      }
      add(
        '↑',
        () => move(1),
        i === editing.layers.length - 1,
        '前移' + names[layer.id],
      )
      add('↓', () => move(-1), i === 0, '后移' + names[layer.id])
      el('layerList').append(row)
    }
    draw()
  }
  // Store only transform metadata. A drag or slider gesture is one step.
  const past = [],
    future = []
  let last,
    gesture = null
  dialog.addEventListener('pointerdown', (e) => {
    if (e.target === view || e.target.type === 'range')
      gesture = { started: false }
  })
  for (const type of ['pointerup', 'pointercancel', 'blur'])
    window.addEventListener(type, () => (gesture = null))
  function moveHistory(from, to) {
    if (!from.length) return
    to.push(last)
    last = from.pop()
    editing = JSON.parse(last)
    drag = gesture = null
    select(selected)
  }
  el('layerUndo').onclick = () => moveHistory(past, future)
  el('layerRedo').onclick = () => moveHistory(future, past)
  function draw() {
    const next = JSON.stringify(editing)
    if (last !== next) {
      if (!gesture?.started) {
        past.push(last)
        if (past.length > 32) past.shift()
        if (gesture) gesture.started = true
      }
      future.length = 0
      last = next
    }
    el('layerUndo').disabled = !past.length
    el('layerRedo').disabled = !future.length
    const [W, H] = dimensions()
    const { clipped, visible } = paint(view, editing, W, H)
    const layer = current()
    el('layerPortrait').disabled = !editing.layers.some(
      (l) => l.id === 'hero' && l.visible,
    )
    el('layerFormat').textContent = W + ' × ' + H + ' px'
    el('layerMargin').value = editing.pad
    el('layerPad').value = editing.pad + '%'
    const empty =
      !visible ||
      !view
        .getContext('2d')
        .getImageData(0, 0, view.width, view.height)
        .data.some((a, i) => i % 4 === 3 && a)
    el('layerWarning').textContent = empty
      ? '没有可见内容，请启用图层或调整位置。'
      : clipped.length
        ? clipped.join('、') + ' 超出画框，可点「全部放入」。'
        : editing.layers.length < 2
          ? '当前只有一个图层。可在主体面板用物品画笔、特效取色分层。'
          : '按当前输出尺寸取景。应用后再查看像素画效果。'
    el('layerApply').disabled = empty
    for (const id of ['layerSize', 'layerX', 'layerY'])
      el(id).disabled = !layer?.visible
    if (!layer) return
    const { x, y, w, h } = bounds(layer, editing, W, H)
    el('layerSize').value = Math.round(layer.size * 100)
    el('layerPercent').value = Math.round(layer.size * 100) + '%'
    el('layerX').value = Math.round((x + w / 2) * 10) / 10
    el('layerY').value = Math.round((y + h / 2) * 10) / 10
    if (layer.visible) {
      const ctx = view.getContext('2d'),
        line = 1.5 * Math.max(W / view.clientWidth, H / view.clientHeight)
      ctx.strokeStyle = '#6543d9'
      ctx.lineWidth = line
      ctx.setLineDash([4 * line, 2 * line])
      ctx.strokeRect(x, y, w, h)
    }
  }
  // Locate the prop edge touching the hero nearest the torso. Match this
  // connection after transforming instead of detaching the item from a hand.
  function contact(hero, prop) {
    if (!hero || !prop) return null
    let best = null,
      score = Infinity
    for (let y = 0; y < prop.h; y++)
      for (let x = 0; x < prop.w; x++) {
        if (!prop.alpha[y * prop.w + x]) continue
        const u = prop.x + x - hero.x,
          v = prop.y + y - hero.y
        if (u < -1 || v < -1 || u > hero.w || v > hero.h) continue
        const d = (u - hero.w * 0.5) ** 2 + (v - hero.h * 0.5) ** 2
        if (d >= score) continue
        for (let i = Math.max(0, v - 1); i <= Math.min(hero.h - 1, v + 1); i++)
          for (
            let j = Math.max(0, u - 1);
            j <= Math.min(hero.w - 1, u + 1);
            j++
          )
            if (hero.alpha[i * hero.w + j] > 96) {
              best = {
                u: u / hero.w,
                v: v / hero.h,
                x: x / prop.w,
                y: y / prop.h,
              }
              score = d
            }
      }
    return best
  }
  function attachProp(W, H) {
    const hero = editing.layers.find((l) => l.id === 'hero' && l.visible),
      prop = editing.layers.find((l) => l.id === 'prop' && l.visible)
    if (!hero || !prop) return
    const joint = contact(art.images.hero, art.images.prop)
    if (!joint) return
    const b = bounds(hero, { pad: 0 }, W, H),
      p = bounds(prop, { pad: 0 }, W, H)
    const u = b.x + joint.u * b.w,
      v = b.y + joint.v * b.h
    const fit = Math.min(
      1,
      u / (p.w * joint.x || 0.01),
      (W - u) / (p.w * (1 - joint.x) || 0.01),
      v / (p.h * joint.y || 0.01),
      (H - v) / (p.h * (1 - joint.y) || 0.01),
    )
    if (fit < 0.28) return
    prop.size *= fit
    prop.x = (u + (0.5 - joint.x) * p.w * fit) / W
    prop.y = (v + (0.5 - joint.y) * p.h * fit) / H
  }
  // Anchor the subject and keep a prop's closest contact with it. A wide
  // prop still fits by shrinking around that contact instead of its center.
  function arrange(auto) {
    const [W, H] = dimensions()
    if (auto) {
      const original = initial(W, H)
      editing.pad = editing.pad || 4
      const hero = editing.layers.find((l) => l.visible && l.id === 'hero')
      const hasSide = editing.layers.some((l) => l.id === 'prop' && l.visible)
      const side =
        original.layers.find((l) => l.id === 'prop')?.x < 0.5 ? -1 : 1
      for (const l of editing.layers) {
        if (!l.visible) continue
        const src = original.layers.find((p) => p.id === l.id)
        l.size = 1
        l.x = l.y = 0.5
        if (l === hero) {
          l.size = hasSide ? 0.9 : 1
          if (hasSide) l.x = 0.5 - side * 0.14
        }
        if (l.id === 'prop' && hero) {
          l.size = Math.max(0.38, Math.min(0.64, src.size))
          l.x = 0.5 + side * (0.49 - l.size / 2)
          l.y = src.y
        }
        if (l.id === 'fx') {
          l.size = 0.98
          l.y = src.y
        }
      }
    }
    for (const layer of editing.layers) {
      if (!layer.visible) continue
      layer.size = Math.min(1, layer.size)
      const box = bounds(layer, { pad: 0 }, W, H)
      layer.x = clamp(layer.x, box.w / (2 * W), 1 - box.w / (2 * W))
      layer.y = clamp(layer.y, box.h / (2 * H), 1 - box.h / (2 * H))
    }
    if (auto) attachProp(W, H)
    draw()
  }
  function pointer(e) {
    const r = view.getBoundingClientRect()
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]
  }
  view.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    const [u, v] = pointer(e),
      [W, H] = dimensions()
    const hits = editing.layers.filter((l) => {
      if (!l.visible) return false
      const b = bounds(l, editing, W, H),
        p = art.images[l.id]
      const x = Math.floor((u * W - b.x) / b.scale),
        y = Math.floor((v * H - b.y) / b.scale)
      return x >= 0 && x < p.w && y >= 0 && y < p.h && p.alpha[y * p.w + x] > 10
    })
    const layer = hits.includes(current()) ? current() : hits.at(-1)
    if (!layer) return
    if (selected !== layer.id) select(layer.id)
    drag = { layer, u, v, x: layer.x, y: layer.y, id: e.pointerId }
    view.setPointerCapture(e.pointerId)
  }
  view.onpointermove = (e) => {
    if (e.pointerId !== drag?.id) return
    const [u, v] = pointer(e),
      fac = 1 - editing.pad / 50
    drag.layer.x = clamp(drag.x + (u - drag.u) / fac, -1, 2)
    drag.layer.y = clamp(drag.y + (v - drag.v) / fac, -1, 2)
    draw()
  }
  view.onlostpointercapture = () => (drag = null)
  view.onwheel = (e) => {
    e.preventDefault()
    const layer = current()
    if (layer?.visible) {
      layer.size = clamp(layer.size * (e.deltaY > 0 ? 0.92 : 1.08), 0.05, 4)
      draw()
    }
  }
  el('layerMargin').oninput = (e) => {
    editing.pad = +e.target.value
    draw()
  }
  el('layerSize').oninput = (e) => {
    current().size = +e.target.value / 100
    draw()
  }
  for (const [axis, n] of [
    ['x', 0],
    ['y', 1],
  ])
    el('layer' + axis.toUpperCase()).onchange = (e) => {
      current()[axis] = clamp(
        (+e.target.value / dimensions()[n] - 0.5) / (1 - editing.pad / 50) +
          0.5,
        -1,
        2,
      )
      draw()
    }
  // Reframe the whole composition around the first protected face. Share
  // the same transform across all cutouts so light trails stay registered.
  el('layerPortrait').onclick = () => {
    const [W, H] = dimensions(),
      hero = art.images.hero
    const face = art.faces.find(
      (f) =>
        f.x >= hero.x &&
        f.x < hero.x + hero.w &&
        f.y >= hero.y &&
        f.y < hero.y + hero.h,
    )
    const cx = face?.x ?? hero.x + hero.w / 2,
      cy = face?.y ?? hero.y + hero.h / 2
    const fill = Math.max(W / hero.w, H / hero.h)
    const goal = face ? Math.min(0.19 * H, 0.22 * W) / face.r : fill
    const zoom = Math.min(
      4 * Math.min(W / art.w, H / art.h),
      Math.max(goal, Math.min(fill, 1.2 * goal)),
    )
    editing.pad = 0
    for (const l of editing.layers) {
      const p = art.images[l.id]
      l.size = Math.min(4, zoom / Math.min(W / p.w, H / p.h))
      l.x = clamp(0.5 + ((p.x + p.w / 2 - cx) * zoom) / W, -1, 2)
      l.y = clamp(
        (face ? 0.38 : 0.5) + ((p.y + p.h / 2 - cy) * zoom) / H,
        -1,
        2,
      )
    }
    select('hero')
  }
  el('layerFit').onclick = () => arrange(false)
  el('layerAuto').onclick = () => arrange(true)
  el('layerReset').onclick = () => {
    editing = initial(...dimensions())
    select(selected)
  }
  el('layerCancel').onclick = () => dialog.close()
  el('layerScene').onclick = () => {
    dialog.close()
    el('scene').click()
  }
  el('layerApply').onclick = () => {
    if (JSON.stringify(saved) !== JSON.stringify(editing)) {
      commit(editing)
      Scene.layersChanged()
    }
    el('frame').value = 'layers'
    dialog.close()
    convert()
  }
  button.onclick = () => {
    if (!art) art = build(selection)
    if (!Object.keys(art.images).length) {
      document.querySelector('[role=alert]').textContent =
        '当前选区没有可排布的内容。'
      return
    }
    editing = saved ? clone(saved) : initial(...dimensions())
    past.length = future.length = 0
    last = JSON.stringify(editing)
    gesture = null
    dialog.showModal()
    select(
      editing.layers.find((l) => l.visible && l.id === 'hero')?.id ??
        editing.layers.find((l) => l.visible)?.id,
    )
  }
  return {
    get active() {
      return !!saved
    },
    layout,
    reset,
    restore,
    serialize: () => clone(saved),
    validate,
  }
})()
