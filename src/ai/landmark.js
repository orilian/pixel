// Optional inference on the detected or manually drawn face boxes.
// The model is loaded on demand. Only heatmap coordinates survive the worker.
const Landmark = (() => {
  const modelHash =
    '3fecee7b06c4239ba2c424b3d8b26fbfacfe35c9bef56b3de6b9618a20d6a613'
  const el = (id) => document.getElementById(id)
  function inWorker() {
    const blob = (bytes, type = 'text/javascript') =>
      URL.createObjectURL(new Blob([bytes], { type }))
    self.onmessage = async ({ data: { runtime, model, crops } }) => {
      try {
        const [js, module, wasm] = runtime
        importScripts(blob(js))
        ort.env.wasm.numThreads = 1
        ort.env.wasm.wasmPaths = {
          mjs: blob(module),
          wasm: blob(wasm, 'application/wasm'),
        }
        const net = await ort.InferenceSession.create(model, {
          executionProviders: ['wasm'],
        })
        const output = []
        for (const crop of crops) {
          const input = new ort.Tensor('float32', crop, [1, 3, 256, 256])
          const result = await net.run({ face: input })
          const values = result[net.outputNames[0]].data
          if (values.length !== 28 * 4096) throw Error('关键点输出异常')
          const face = []
          for (let j = 0; j < 28; j++) {
            const start = j * 4096
            let peak = 0
            for (let k = 1; k < 4096; k++)
              if (values[start + k] > values[start + peak]) peak = k
            const x = peak % 64,
              y = Math.floor(peak / 64)
            const refine = (d) =>
              Math.sign(values[start + peak + d] - values[start + peak - d]) *
              0.25
            const u = x + (x > 0 && x < 63 ? refine(1) : 0),
              v = y + (y > 0 && y < 63 ? refine(64) : 0)
            face.push([
              (u / 32 - 1) * 1.25,
              (v / 32 - 1) * 1.25,
              values[start + peak],
            ])
          }
          output.push(face)
        }
        self.postMessage({ output })
      } catch (error) {
        self.postMessage({ error: String(error) })
      }
    }
  }
  async function weights() {
    if (!window.pixelFaceWeights)
      await new Promise((resolve, reject) => {
        const tag = document.createElement('script')
        tag.src = 'assets/models/landmark-model.js'
        tag.onload = () => {
          tag.remove()
          resolve()
        }
        tag.onerror = () => {
          tag.remove()
          reject(Error('模型文件缺失'))
        }
        document.head.append(tag)
      })
    const raw = atob(window.pixelFaceWeights)
    const result = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) result[i] = raw.charCodeAt(i)
    const hash = await crypto.subtle.digest('SHA-256', result)
    if (
      Array.from(new Uint8Array(hash), (v) =>
        v.toString(16).padStart(2, '0'),
      ).join('') !== modelHash
    )
      throw Error('校验失败')
    return result
  }
  async function predict(image, faces) {
    const model = await weights()
    const runtime = await AnimeAI.runtime(() => {})
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const ctx = c.getContext('2d', { willReadFrequently: true })
    const crops = faces.map(({ x, y, r }) => {
      const radius = r * 1.25
      ctx.clearRect(0, 0, 256, 256)
      ctx.drawImage(
        image,
        x - radius,
        y - radius,
        radius * 2,
        radius * 2,
        0,
        0,
        256,
        256,
      )
      const rgba = ctx.getImageData(0, 0, 256, 256).data
      const crop = new Float32Array(3 * 65536)
      const mean = [0.485, 0.456, 0.406],
        std = [0.229, 0.224, 0.225]
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 65536; i++)
          crop[j * 65536 + i] = (rgba[i * 4 + j] / 255 - mean[j]) / std[j]
      return crop
    })
    const url = URL.createObjectURL(
      new Blob(['(' + inWorker.toString() + ')()'], {
        type: 'text/javascript',
      }),
    )
    const worker = new Worker(url)
    URL.revokeObjectURL(url)
    let timer
    try {
      return await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(Error('推理超时')), 60000)
        worker.onerror = (e) => reject(Error(e.message))
        worker.onmessage = ({ data }) =>
          data.error ? reject(Error(data.error)) : resolve(data.output)
        worker.postMessage({ model, runtime, crops }, [
          model.buffer,
          ...runtime.map((v) => v.buffer),
          ...crops.map((v) => v.buffer),
        ])
      })
    } finally {
      clearTimeout(timer)
      worker.terminate()
    }
  }
  function draw(ctx, faces) {
    ctx.save()
    ctx.fillStyle = '#fff4a6'
    ctx.strokeStyle = '#43274e'
    for (const f of faces) {
      if (!f.points) continue
      const radius = Math.max(
        ctx.canvas.width / 540,
        Math.min(f.r / 23, ctx.canvas.width / 215),
      )
      ctx.lineWidth = radius * 0.42
      for (const [x, y] of f.points) {
        ctx.beginPath()
        ctx.arc(f.x + x * f.r, f.y + y * f.r, radius, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }
    }
    ctx.restore()
  }
  function init() {
    const button = document.createElement('button')
    button.id = 'landmark'
    button.textContent = '定位五官 · 28 点'
    button.title = '本机运行，按需加载约 13 MB 模型文件与 11 MB WASM 组件'
    el('protect').closest('label').after(button)
    button.onclick = async () => {
      const message = (text) => (el('aiInfo').textContent = text)
      if (el('infer').disabled || el('applyScene').disabled) return
      const draft = Scene.currentDraft,
        image = Scene.faceImage
      if (!draft?.faces.length) {
        message('请先框选脸部，再定位五官。')
        return
      }
      const dialog = el('separate')
      const panel = dialog.querySelector('.sceneBody')
      panel.inert = true
      el('scene').disabled = true
      try {
        message('正在本机定位五官，首次需读取模型及推理组件…')
        const faces = draft.faces.slice(0, 8)
        const output = await predict(image, faces)
        if (!dialog.open || Scene.currentDraft !== draft) return
        let count = 0
        const updated = draft.faces.map((face, i) => {
          const pts = output[i]
          if (!pts || pts.filter((p) => p[2] > 0.25).length < 16) return face
          count++
          return { ...face, points: pts.map(([x, y]) => [x, y]) }
        })
        if (count) Scene.updatePoints(updated)
        message(
          count
            ? '已标出 ' +
                count +
                ' 个脸区的眉眼、鼻、嘴与下颌。智能保真会保护五官。如有偏差，可重新框选。'
            : '未获得可靠结果，仍使用原脸框保护。可尝试重新框选正脸。',
        )
      } catch (err) {
        message(
          '五官模型不可用，仍使用原脸框保护。' +
            String(err.message).slice(0, 60),
        )
      } finally {
        panel.inert = false
        el('scene').disabled = false
      }
    }
  }
  if (el('protect')) init()
  return { predict, draw }
})()
