const Scene = (() => {
  const el = (id) => document.getElementById(id)
  const dialog = el('separate'),
    view = el('matte'),
    ctx = view.getContext('2d')
  let active = null,
    work = null,
    draft,
    tool,
    drag,
    version = 0,
    busy = false
  const steps = [],
    future = []
  const status = (msg) => (el('aiInfo').textContent = msg)
  const flags = [
    'muted',
    'cleanMask',
    'isolate',
    'objects',
    'effects',
    'protect',
  ]
  function reset() {
    if (!busy) AnimeAI.release()
    steps.length = future.length = 0
    draft = null
    proposals = null
    if (typeof Layers !== 'undefined') Layers.reset()
    active = work = null
    version++
    dialog.close()
    el('sceneState').textContent = '全景'
    el('shift').value = 50
  }
  function prepare(input) {
    if (!work || work.input !== input) {
      const scale = Math.min(1, 1536 / Math.max(input.width, input.height))
      const img = document.createElement('canvas')
      const w = (img.width = Math.max(1, Math.round(input.width * scale))),
        h = (img.height = Math.max(1, Math.round(input.height * scale)))
      const dest = img.getContext('2d')
      dest.imageSmoothingQuality = 'high'
      dest.drawImage(input, 0, 0, w, h)
      const data = dest.getImageData(0, 0, w, h)
      work = { input, img, data, w, h, faces: detectAnimeFaces(img) }
    }
  }
  function open(input) {
    if (busy) return
    prepare(input)
    const { w, h } = work
    draft = active
      ? { ...active, marks: active.marks.slice(), faces: [...active.faces] }
      : {
          marks: new Uint8Array(w * h),
          faces: work.faces,
          isolate: false,
          muted: false,
          objects: true,
          effects: true,
          protect: true,
          threshold: 150,
          cleanMask: true,
        }
    view.width = w
    view.height = h
    for (const id of flags) el(id).checked = draft[id]
    el('threshold').value = draft.threshold
    el('showSource').checked = false
    proposal(null)
    steps.length = future.length = 0
    drag = null
    setTool('add')
    status(
      work.mask
        ? '已有本地分割结果。勾选去掉背景可使用。'
        : '可先识别角色，或直接框选脸部和手动画选区。',
    )
    dialog.showModal()
    preview()
  }
  function read() {
    for (const id of flags) draft[id] = el(id).checked
    draft.threshold = +el('threshold').value
  }

  // Discard small disconnected islands from the automatic result only. Explicit
  // brush and color marks always override this filter.
  function foreground(d) {
    const { mask, w, h } = work
    if (!(d.isolate || d.muted) || !mask) return null
    if (!d.cleanMask) return mask
    if (work.filtered?.threshold === d.threshold) return work.filtered.data
    const data = mask.slice(),
      seen = new Uint8Array(w * h),
      queue = new Int32Array(w * h)
    const minArea = Math.max(4, Math.round(0.0018 * w * h))
    for (let i = 0; i < data.length; i++) {
      if (seen[i] || data[i] < d.threshold) continue
      let first = 0,
        last = 0
      function add(j) {
        if (!seen[j] && data[j] >= d.threshold) {
          queue[last++] = j
          seen[j] = 1
        }
      }
      add(i)
      while (first < last) {
        const k = queue[first++]
        if (k % w) add(k - 1)
        if (k % w < w - 1) add(k + 1)
        if (k >= w) add(k - w)
        if (k < w * h - w) add(k + w)
      }
      if (last < minArea) for (let j = 0; j < last; j++) data[queue[j]] = 0
    }
    work.filtered = { threshold: d.threshold, data }
    return data
  }
  function composite(d) {
    const { w, h, data } = work,
      mask = foreground(d)
    const output = new ImageData(data.data.slice(), w, h)
    let left = w,
      top = h,
      right = -1,
      bottom = -1
    for (let i = 0; i < w * h; i++) {
      const m = d.marks[i]
      const subject = mask && mask[i] >= d.threshold
      const visible =
        m === 2
          ? false
          : m === 1
            ? true
            : m === 3
              ? d.objects
              : m === 4
                ? d.effects
                : !d.isolate || subject
      if (d.muted && !subject && !m && work.backdrop) {
        for (let c = 0; c < 3; c++)
          output.data[i * 4 + c] = work.backdrop[i * 4 + c]
      }
      if (!visible) output.data[i * 4 + 3] = 0
      else if (output.data[i * 4 + 3] > 30) {
        const x = i % w,
          y = Math.floor(i / w)
        left = Math.min(left, x)
        top = Math.min(top, y)
        right = Math.max(right, x)
        bottom = Math.max(bottom, y)
      }
    }
    return {
      output,
      rect:
        right < 0
          ? null
          : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 },
    }
  }
  let proposals,
    index = 0
  function proposal(value) {
    proposals = value
    index = 0
    el('samPanel').hidden = !value
    el('applyScene').disabled = busy || !!value
  }
  async function chooseObject(x, y) {
    const job = work
    proposal(null)
    busy = true
    el('scene').disabled =
      el('infer').disabled =
      el('applyScene').disabled =
        true
    try {
      const masks = await AnimeAI.infer(work.img, status, [x, y])
      if (job !== work || !dialog.open) return
      proposal(masks)
      status('绿色区域为候选，可换选区或点击其他位置。')
      preview()
    } catch (err) {
      status('点选失败，可用物品画笔。' + err.message.slice(0, 90))
    } finally {
      busy = false
      el('scene').disabled = el('infer').disabled = false
      el('applyScene').disabled = !!proposals
    }
  }
  el('altMask').onclick = () => {
    index = (index + 1) % 3
    preview()
  }
  el('stopMask').onclick = () => {
    proposal(null)
    preview()
  }
  for (const id of ['acceptMask', 'subtractMask'])
    el(id).onclick = () => {
      remember()
      const add = id === 'acceptMask'
      for (let i = 0; i < draft.marks.length; i++)
        if (proposals[index][i]) draft.marks[i] = add ? 3 : 2
      if (add) el('objects').checked = true
      proposal(null)
      el('showSource').checked = false
      status(add ? '已加入物品，可切换显示或撤销。' : '已移除选区，可撤销。')
      preview()
    }
  function preview() {
    read()
    ctx.putImageData(
      el('showSource').checked ? work.data : composite(draft).output,
      0,
      0,
    )
    if (proposals) {
      const data = new ImageData(work.data.data.slice(), work.w, work.h)
      for (let i = 0; i < work.w * work.h; i++)
        if (proposals[index][i]) {
          data.data[i * 4] *= 0.45
          data.data[i * 4 + 1] = 130 + data.data[i * 4 + 1] * 0.45
          data.data[i * 4 + 2] *= 0.65
        }
      ctx.putImageData(data, 0, 0)
      el('altMask').textContent = '换选区 ' + (index + 1) + '/3'
    }
    el('faceCount').textContent = '· ' + draft.faces.length + ' 个区域'
    el('backMask').disabled = !steps.length
    el('redoMask').disabled = !future.length
    el('muted').disabled = !work.mask
    el('cleanMask').disabled = el('threshold').disabled =
      !work.mask || !(draft.isolate || draft.muted)
    if (draft.protect) {
      ctx.lineWidth = Math.max(1, view.width / 450)
      ctx.strokeStyle = '#54ffab'
      for (const f of draft.faces)
        ctx.strokeRect(f.x - f.r, f.y - f.r, 2 * f.r, 2 * f.r)
      if (typeof Landmark !== 'undefined') Landmark.draw(ctx, draft.faces)
    }
  }
  function remember() {
    future.length = 0
    if (steps.length >= 12) steps.shift()
    steps.push({
      ...draft,
      marks: draft.marks.slice(),
      faces: [...draft.faces],
    })
  }
  function setTool(name) {
    if (busy) return
    if (proposals) {
      proposal(null)
      preview()
    }
    tool = name
    for (const btn of document.querySelectorAll('[data-action]'))
      btn.setAttribute('aria-pressed', btn.dataset.action === tool)
    el('tip').textContent = {
      sam: '点击物品，预览三个候选范围。加入物品后可独立切换显示。',
      add: '在原图上涂抹，强制保留该区域。',
      remove: '涂抹移除残余背景，或擦掉不需要的角色。',
      object: '沿武器或道具涂抹，之后可独立切换这部分。',
      glow: '点亮色特效取样，整图补选相近颜色。若误选可撤销。',
      face: '拖出正方形框替换自动脸框。重复拖动可追加。',
      only: '点击保留一个相连的主体，分离的武器或特效可再补选。',
    }[tool]
    el('penLabel').textContent = tool === 'glow' ? '色差' : '笔刷'
    el('pen').disabled = ['face', 'only', 'sam'].includes(tool)
  }
  for (const b of document.querySelectorAll('[data-action]'))
    b.onclick = () => setTool(b.dataset.action)
  for (const id of [...flags, 'threshold', 'showSource'])
    el(id).oninput = () => {
      if (id === 'muted' && el(id).checked) el('isolate').checked = false
      if (id === 'isolate' && el(id).checked) el('muted').checked = false
      preview()
    }
  el('exitScene').onclick = () => dialog.close()
  el('backMask').onclick = () => step(steps, future)
  el('redoMask').onclick = () => step(future, steps)
  function step(from, to) {
    if (!from.length || busy) return
    to.push(draft)
    draft = from.pop()
    for (const id of flags) el(id).checked = draft[id]
    el('threshold').value = draft.threshold
    preview()
  }
  el('resetMask').onclick = () => {
    remember()
    draft.marks.fill(0)
    draft.faces = work.faces
    draft.manual = false
    preview()
  }
  function point(e) {
    const r = view.getBoundingClientRect()
    return [
      Math.floor(
        Math.min(
          view.width - 1,
          Math.max(0, ((e.clientX - r.left) * view.width) / r.width),
        ),
      ),
      Math.floor(
        Math.min(
          view.height - 1,
          Math.max(0, ((e.clientY - r.top) * view.height) / r.height),
        ),
      ),
    ]
  }
  function single(x, y) {
    const { w, h } = work,
      raw = composite(draft).output.data
    const seen = new Uint8Array(w * h),
      queue = new Int32Array(w * h)
    let first = 0,
      last = 0
    function add(i) {
      if (!seen[i] && raw[4 * i + 3]) {
        seen[i] = 1
        queue[last++] = i
      }
    }
    add(y * w + x)
    if (!last) {
      status('请点在可见的主体上。')
      return
    }
    while (first < last) {
      const i = queue[first++]
      if (i % w) add(i - 1)
      if (i % w < w - 1) add(i + 1)
      if (i >= w) add(i - w)
      if (i < w * h - w) add(i + w)
    }
    for (let i = 0; i < seen.length; i++)
      if (!seen[i] && raw[4 * i + 3]) draft.marks[i] = 2
  }
  function glow(x, y) {
    const {
        w,
        h,
        data: { data: p },
      } = work,
      k = 4 * (y * w + x),
      tol = +el('pen').value * 2
    for (let i = 0; i < w * h; i++) {
      const j = i * 4
      if (
        (p[j] - p[k]) ** 2 +
          (p[j + 1] - p[k + 1]) ** 2 +
          (p[j + 2] - p[k + 2]) ** 2 <
        tol * tol
      )
        draft.marks[i] = 4
    }
    el('effects').checked = true
  }
  function dab(x, y) {
    const { w, h } = work,
      r = Math.max(
        1,
        Math.round(
          (+el('pen').value * view.width) /
            view.getBoundingClientRect().width /
            2,
        ),
      )
    const n = Math.max(
      1,
      Math.ceil((Math.hypot(x - drag.x, y - drag.y) / r) * 2),
    )
    const label = tool === 'add' ? 1 : tool === 'remove' ? 2 : 3
    for (let i = 1; i <= n; i++) {
      const u = Math.round(drag.x + ((x - drag.x) * i) / n),
        v = Math.round(drag.y + ((y - drag.y) * i) / n)
      for (let b = Math.max(0, v - r); b <= Math.min(h - 1, v + r); b++) {
        const span = Math.floor(Math.sqrt(r * r - (b - v) ** 2))
        draft.marks.fill(
          label,
          b * w + Math.max(0, u - span),
          b * w + Math.min(w, u + span + 1),
        )
      }
    }
    drag.x = x
    drag.y = y
    if (label === 3) el('objects').checked = true
  }
  view.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || busy) return
    if (tool === 'sam') {
      chooseObject(...point(e))
      return
    }
    remember()
    const [x, y] = point(e)
    if (tool === 'only') single(x, y)
    else if (tool === 'glow') glow(x, y)
    else {
      drag = { x, y, id: e.pointerId }
      view.setPointerCapture(e.pointerId)
      if (tool !== 'face') dab(x, y)
    }
    el('showSource').checked = false
    preview()
  }
  function faceBox(x, y) {
    const r = Math.max(
      1,
      Math.max(Math.abs(x - drag.x), Math.abs(y - drag.y)) / 2,
    )
    return {
      x: drag.x + Math.sign(x - drag.x) * r,
      y: drag.y + Math.sign(y - drag.y) * r,
      r,
    }
  }
  view.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const xy = point(e)
    if (tool === 'face') {
      preview()
      const f = faceBox(...xy)
      ctx.strokeStyle = '#54ffab'
      ctx.strokeRect(f.x - f.r, f.y - f.r, 2 * f.r, 2 * f.r)
    } else {
      dab(...xy)
      preview()
    }
  }
  view.onpointerup = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    if (tool === 'face') {
      const f = faceBox(...point(e))
      if (f.r > 3) {
        if (!draft.manual) draft.faces = []
        draft.manual = true
        if (draft.faces.length < 128) draft.faces.push(f)
        else status('脸框已达 128 个。可撤销或重置选区。')
        el('protect').checked = true
      }
    }
    drag = null
    preview()
  }
  view.onlostpointercapture = () => (drag = null)
  function buildBackdrop() {
    if (!work.backdrop) {
      const back = document.createElement('canvas')
      back.width = work.w
      back.height = work.h
      const brush = back.getContext('2d')
      brush.filter =
        'blur(' +
        Math.max(1, work.w / 260) +
        'px) saturate(55%) brightness(72%)'
      brush.drawImage(work.img, 0, 0)
      work.backdrop = brush.getImageData(0, 0, work.w, work.h).data
      for (let k = 0; k < work.backdrop.length; k++)
        work.backdrop[k] = Math.round(work.backdrop[k] / 28) * 28
    }
  }
  el('infer').onclick = async () => {
    proposal(null)
    const job = work
    busy = true
    el('infer').disabled =
      el('scene').disabled =
      el('applyScene').disabled =
        true
    try {
      if (!job.mask) job.mask = await AnimeAI.infer(job.img, status)
      if (job !== work || !dialog.open) return
      buildBackdrop()
      el('isolate').checked = true
      el('muted').checked = false
      el('showSource').checked = false
      preview()
      status('分割完成。检查手指、道具与光效。绿色脸框不会导出。')
    } catch (err) {
      status(
        '识别失败。可手动补回或擦除，或下载完整离线版。' +
          err.message.slice(0, 90),
      )
    } finally {
      busy = false
      el('infer').disabled =
        el('scene').disabled =
        el('applyScene').disabled =
          false
    }
  }
  el('applyScene').onclick = () => {
    read()
    const { output, rect } = composite(draft)
    if (!rect) {
      status('选区为空。请运行角色识别，或在原图上补回主体。')
      return
    }
    if (
      active &&
      active.mask === work.mask &&
      active.threshold === draft.threshold &&
      flags.every((k) => draft[k] === active[k]) &&
      JSON.stringify(draft.faces) === JSON.stringify(active.faces) &&
      draft.marks.every((v, i) => v === active.marks[i])
    ) {
      dialog.close()
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = work.w
    canvas.height = work.h
    canvas.getContext('2d').putImageData(output, 0, 0)
    active = { ...draft, mask: work.mask, canvas, rect }
    if (
      !draft.isolate &&
      !draft.muted &&
      !draft.marks.some(Boolean) &&
      !draft.protect
    )
      active = null
    if (typeof Layers !== 'undefined') Layers.reset()
    version++
    el('sceneState').textContent = !active
      ? '全景'
      : draft.isolate
        ? '已抠图'
        : '已应用'
    center()
    dialog.close()
    convert()
  }
  function center() {
    const f = active?.protect && active.faces[0]
    if (!f) {
      el('shift').value = 50
      return
    }
    const a = active.canvas,
      scale = focusScale(
        +el('width').value,
        +el('height').value,
        a.width,
        a.height,
      )
    const horiz = a.width * scale > +el('width').value + 0.01
    const size = horiz ? a.width : a.height,
      span = +(horiz ? el('width') : el('height')).value / scale
    el('shift').value =
      size - span > 0.01
        ? (100 * ((horiz ? f.x : f.y) - span / 2)) / (size - span)
        : 50
  }
  function focusScale(W, H, w, h) {
    const t = +el('coverage').value / 100
    return Math.min(W / w, H / h) * (1 - t) + Math.max(W / w, H / h) * t
  }
  function layout(source, W, H, mode, locked) {
    if (mode === 'layers' && typeof Layers !== 'undefined' && Layers.active)
      return Layers.layout(W, H)
    const img = active?.canvas || source
    let { width: w, height: h } = img,
      x = 0,
      y = 0
    if (mode === 'fit' && active) ({ x, y, w, h } = active.rect)
    if (mode === 'focus') {
      const scale = focusScale(W, H, w, h),
        ratio = +el('shift').value / 100
      x = Math.max(0, w - W / scale) * ratio
      y = Math.max(0, h - H / scale) * ratio
      w = Math.min(w, W / scale)
      h = Math.min(h, H / scale)
    }
    const factor = mode === 'fit' ? 0.94 : 1,
      scale = Math.min(W / w, H / h) * factor
    const fill = mode === 'contain' && locked
    const width = fill ? W : Math.max(1, Math.round(w * scale)),
      height = fill ? H : Math.max(1, Math.round(h * scale))
    const faces = (active?.protect ? active.faces : []).map((f) => ({
      points: f.points,
      x: ((f.x - x) * width) / w,
      y: ((f.y - y) * height) / h,
      r: (f.r * width) / w,
    }))
    return { img, x, y, w, h, width, height, faces }
  }
  // Mask bytes are kept separate from the source image so projects can be
  // restored without model downloads or another round of inference.
  function encode(bytes) {
    if (!bytes) return null
    const parts = []
    for (let k = 0; k < bytes.length; k += 16384)
      parts.push(String.fromCharCode(...bytes.subarray(k, k + 16384)))
    return btoa(parts.join(''))
  }
  function serialize() {
    const layers = Layers.serialize()
    if (!active && !layers) return null
    const controls = active
      ? Object.fromEntries(flags.map((k) => [k, active[k]]))
      : null
    return {
      layers,
      w: work.w,
      h: work.h,
      mask: encode(active?.mask),
      scene: active
        ? {
            ...controls,
            manual: !!active.manual,
            threshold: active.threshold,
            faces: active.faces,
            marks: encode(active.marks),
          }
        : null,
    }
  }
  function validate(data, width, height) {
    const scale = Math.min(1, 1536 / Math.max(width, height))
    const check = (valid) => {
      if (!valid) throw Error('场景选区数据无效')
    }
    check(
      data &&
        data.w === Math.max(1, Math.round(width * scale)) &&
        data.h === Math.max(1, Math.round(height * scale)),
    )
    const bytes = (s, isMarks) => {
      check(
        typeof s === 'string' &&
          s.length === Math.ceil((data.w * data.h) / 3) * 4,
      )
      const raw = atob(s)
      check(
        raw.length === data.w * data.h &&
          (!isMarks || !/[^\x00-\x04]/.test(raw)),
      )
    }
    if (data.mask !== null) bytes(data.mask, false)
    const d = data.scene
    if (d !== null) {
      check(
        d &&
          flags.every((k) => typeof d[k] === 'boolean') &&
          typeof d.manual === 'boolean',
      )
      check(
        Number.isInteger(d.threshold) &&
          d.threshold >= 12 &&
          d.threshold <= 245,
      )
      check(!d.muted || data.mask !== null)
      check(Array.isArray(d.faces) && d.faces.length <= 128)
      for (const f of d.faces) {
        check(
          f &&
            [f.x, f.y, f.r].every(
              (v) => Number.isFinite(v) && Math.abs(v) <= 3072,
            ) &&
            f.r > 0,
        )
        if (f.points != null)
          check(
            Array.isArray(f.points) &&
              f.points.length === 28 &&
              f.points.every(
                (p) =>
                  Array.isArray(p) &&
                  p.length === 2 &&
                  p.every((v) => Number.isFinite(v) && Math.abs(v) <= 2),
              ),
          )
      }
      bytes(d.marks, true)
    }
    if (data.layers !== null) Layers.validate(data.layers)
    check(d !== null || data.layers !== null)
  }
  function restore(data, input) {
    validate(data, input.width, input.height)
    reset()
    prepare(input)
    const decode = (value) =>
      Uint8Array.from(atob(value), (c) => c.charCodeAt(0))
    if (data.mask) {
      work.mask = decode(data.mask)
      buildBackdrop()
    }
    if (data.scene) {
      const d = data.scene
      const state = {
        ...Object.fromEntries(flags.map((k) => [k, d[k]])),
        manual: d.manual,
        threshold: d.threshold,
        faces: d.faces,
        marks: decode(d.marks),
      }
      const { output, rect } = composite(state)
      if (!rect) throw Error('项目的场景选区为空')
      const canvas = document.createElement('canvas')
      canvas.width = data.w
      canvas.height = data.h
      canvas.getContext('2d').putImageData(output, 0, 0)
      active = { ...state, mask: work.mask, rect, canvas }
      el('sceneState').textContent = state.isolate ? '已抠图' : '已应用'
    }
    if (data.layers) Layers.restore(data.layers, input)
  }
  function layerSource(input) {
    prepare(input)
    const { data, img, w, h, backdrop } = work
    const d = active
    return {
      data,
      img,
      w,
      h,
      backdrop,
      d,
      mask: d?.mask ? foreground({ ...d, isolate: true }) : null,
    }
  }
  return {
    serialize,
    validate,
    restore,
    layerSource,
    layersChanged() {
      version++
    },
    get currentDraft() {
      return draft
    },
    get faceImage() {
      return work?.img
    },
    updatePoints(faces) {
      remember()
      draft.faces = faces
      el('protect').checked = true
      preview()
    },
    open,
    reset,
    layout,
    center,
    get version() {
      return version
    },
    get active() {
      return active
    },
  }
})()
