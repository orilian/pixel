const AnimeAI = (() => {
  function workerMain() {
    let session, decoder, embeddings
    const script = (bytes) =>
      URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }))
    self.onmessage = async ({ data: { parts, input, point } }) => {
      try {
        if (parts) {
          const [js, module, wasm, weights] = parts
          importScripts(script(js))
          ort.env.wasm.numThreads = 1
          ort.env.wasm.wasmPaths = {
            mjs: script(module),
            wasm: URL.createObjectURL(
              new Blob([wasm], { type: 'application/wasm' }),
            ),
          }

          if (point)
            decoder = await ort.InferenceSession.create(parts[4], {
              executionProviders: ['wasm'],
            })
          session = await ort.InferenceSession.create(weights, {
            executionProviders: ['wasm'],
          })
        }
        if (point) {
          if (input)
            embeddings = await session.run({
              pixel_values: new ort.Tensor(
                'float32',
                input,
                [1, 3, 1024, 1024],
              ),
            })
          const outputs = await decoder.run({
            ...embeddings,
            input_points: new ort.Tensor(
              'float32',
              Float32Array.from(point),
              [1, 1, 1, 2],
            ),
            input_labels: new ort.Tensor(
              'int64',
              BigInt64Array.from([1n]),
              [1, 1, 1],
            ),
          })
          const scores = outputs.iou_scores.data,
            raw = outputs.pred_masks.data
          const order = [0, 1, 2].sort((a, b) => scores[b] - scores[a])
          const result = order.map((i) =>
            Uint8Array.from(raw.subarray(i * 65536, (i + 1) * 65536), (v) =>
              v > 0 ? 255 : 0,
            ),
          )
          self.postMessage(
            { result },
            result.map((m) => m.buffer),
          )
          return
        }
        const outputs = await session.run({
          [session.inputNames[0]]: new ort.Tensor(
            'float32',
            input,
            [1, 3, 1024, 1024],
          ),
        })
        const result = outputs[session.outputNames[0]].data
        if (result.length !== 1024 * 1024) throw Error('分割输出尺寸异常')
        self.postMessage({ result }, [result.buffer])
      } catch (err) {
        self.postMessage({ error: String(err) })
      }
    }
  }
  const script = (url) =>
    new Promise((resolve, reject) => {
      const element = document.createElement('script')
      element.src = url
      element.onload = () => {
        element.remove()
        resolve()
      }
      element.onerror = () => {
        element.remove()
        reject(Error('本地模型包未安装'))
      }
      document.head.append(element)
    })
  // Local pack scripts share one temporary window.pixelPart buffer.
  let pending = Promise.resolve()
  function assets(...args) {
    const job = pending.then(() => readAssets(...args))
    pending = job.catch(() => {})
    return job
  }
  // Pages serves verified binary chunks from this origin. A bounded pool
  // avoids both sequential round trips and 30 simultaneous model requests.
  async function loadChunks(paths, size, progress) {
    const result = new Uint8Array(size)
    const block = 6 * 1024 * 1024
    let next = 0,
      received = 0
    const controller = new AbortController()
    // Reset on every received packet. Even on slow links a progressing
    // download must not time out just because the model is large.
    let timer,
      stalled = false
    function heartbeat() {
      clearTimeout(timer)
      timer = setTimeout(() => {
        stalled = true
        controller.abort()
      }, 90000)
    }
    heartbeat()
    async function load() {
      while (next < paths.length) {
        const i = next++
        const response = await fetch(paths[i], {
          mode: 'same-origin',
          credentials: 'omit',
          redirect: 'error',
          cache: 'force-cache',
          signal: controller.signal,
        })
        if (!response.ok) throw Error('读取模型失败 ' + response.status)
        const reader = response.body.getReader()
        const start = i * block,
          limit = Math.min(block, size - start)
        let offset = 0
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          if (offset + value.length > limit) throw Error('模型分片大小异常')
          result.set(value, start + offset)
          offset += value.length
          received += value.length
          heartbeat()
          if (offset === limit || received % 262144 < value.length)
            progress(received)
        }
        if (offset !== limit) throw Error('模型分片不完整')
      }
    }
    try {
      await Promise.all(Array.from({ length: Math.min(4, paths.length) }, load))
      return result
    } catch (err) {
      if (stalled) throw Error('下载长时间没有进度，请检查网络后重试。')
      throw err
    } finally {
      clearTimeout(timer)
      controller.abort()
    }
  }
  async function readAssets(status, sam, runtimeOnly = false) {
    const buffers = []
    const offline = document.documentElement.hasAttribute('data-offline')
    if (offline || location.protocol === 'file:') {
      try {
        await script('ai-pack/index.js')
      } catch {
        if (offline) throw Error('请完整解压离线版，保留 ai-pack 文件夹。')
        status('未安装离线包，尝试在线读取模型…')
      }
    }
    if (offline && !window.pixelPack) throw Error('离线包不完整')
    let loaded = 0
    for (const [index, [url, digest, size]] of Object.values(
      aiFiles,
    ).entries()) {
      if (runtimeOnly && index >= 3) break
      if (sam ? index === 3 : index > 3) continue
      let bytes
      if (window.pixelPack) {
        const [size, chunks] = window.pixelPack[index]
        bytes = new Uint8Array(size)
        let offset = 0
        for (const name of chunks) {
          await script('ai-pack/' + name)
          const binary = atob(window.pixelPart)
          delete window.pixelPart
          for (let i = 0; i < binary.length; i++)
            bytes[offset++] = binary.charCodeAt(i)
          status(
            '正在读取离线包 ' +
              Math.round((loaded + offset) / 1e6) +
              (sam ? ' / 25 MB' : ' / 187 MB'),
          )
        }
      } else if (Array.isArray(url)) {
        if (!loaded) status('正在连接本站，准备读取模型…')
        bytes = await loadChunks(url, size, (count) =>
          status(
            '正在读取本站模型 ' +
              Math.round((loaded + count) / 1e6) +
              ' / ' +
              (runtimeOnly ? 11 : sam ? 25 : 187) +
              ' MB',
          ),
        )
      } else {
        status(
          '正在下载推理组件和权重 ' +
            (buffers.length + 1) +
            (sam ? ' / 5（约 25 MB）' : ' / 4（约 187 MB）'),
        )
        const response = await fetch(url, {
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'force-cache',
        })
        if (!response.ok) throw Error('模型下载失败 ' + response.status)
        bytes = new Uint8Array(await response.arrayBuffer())
      }
      const sum = await crypto.subtle.digest('SHA-256', bytes)
      if (
        [...new Uint8Array(sum)]
          .map((v) => v.toString(16).padStart(2, '0'))
          .join('') !== digest
      )
        throw Error('模型校验失败')
      buffers.push(bytes)
      loaded += bytes.length
    }
    return buffers
  }
  let worker,
    usingSam = false,
    encoded
  function release() {
    worker?.terminate()
    worker = encoded = null
  }
  async function infer(img, status, click) {
    const sam = !!click
    if (sam !== usingSam) release()
    usingSam = sam
    const parts = worker ? null : await assets(status, sam)
    status(sam ? '正在识别点选区域…' : '正在本地识别动漫角色…')
    const c = document.createElement('canvas')
    c.width = c.height = 1024
    const ctx = c.getContext('2d')
    const scale = 1024 / Math.max(img.width, img.height)
    const w = Math.max(1, Math.floor(img.width * scale)),
      h = Math.max(1, Math.floor(img.height * scale))
    const x = sam ? 0 : (1024 - w) >> 1,
      y = sam ? 0 : (1024 - h) >> 1
    ctx.drawImage(img, x, y, w, h)
    const data = ctx.getImageData(0, 0, 1024, 1024)
    const area = 1024 ** 2
    const input = sam && encoded === img ? null : new Float32Array(3 * area)
    const mean = [0.485, 0.456, 0.406],
      std = [0.229, 0.224, 0.225]
    if (input)
      for (let v = 0; v < h; v++)
        for (let u = 0; u < w; u++) {
          const i = (v + y) * 1024 + u + x
          for (let j = 0; j < 3; j++) {
            const val = data.data[i * 4 + j] / 255
            input[j * area + i] = sam ? (val - mean[j]) / std[j] : val
          }
        }
    const point = sam
      ? [(click[0] * w) / img.width, (click[1] * h) / img.height]
      : null
    if (!worker) {
      const url = URL.createObjectURL(
        new Blob(['(' + workerMain.toString() + ')()'], {
          type: 'text/javascript',
        }),
      )
      worker = new Worker(url)
      URL.revokeObjectURL(url)
    }
    const mask = await new Promise((resolve, reject) => {
      const fail = (e) => {
        clearTimeout(timer)
        release()
        reject(Error(e))
      }
      const timer = setTimeout(() => fail('设备推理超时'), 150000)
      worker.onerror = (e) => fail(e.message || '推理组件异常')
      worker.onmessage = ({ data }) => {
        clearTimeout(timer)
        if (data.error) fail(data.error)
        else resolve(data.result)
      }
      worker.postMessage({ input, parts, point }, [
        ...(input ? [input.buffer] : []),
        ...(parts || []).map((a) => a.buffer),
      ])
    })
    if (sam) {
      encoded = img
      return mask.map((m) => {
        const out = new Uint8Array(img.width * img.height)
        for (let v = 0; v < img.height; v++)
          for (let u = 0; u < img.width; u++)
            out[v * img.width + u] =
              m[
                Math.floor((v * h) / img.height / 4) * 256 +
                  Math.floor((u * w) / img.width / 4)
              ]
        return out
      })
    }
    for (let i = 0; i < area; i++) {
      data.data[i * 4] = 255 * mask[i]
      data.data[i * 4 + 3] = 255
    }
    ctx.putImageData(data, 0, 0)
    const out = document.createElement('canvas')
    out.width = img.width
    out.height = img.height
    const dest = out.getContext('2d')
    dest.drawImage(c, x, y, w, h, 0, 0, img.width, img.height)
    const raw = dest.getImageData(0, 0, img.width, img.height).data
    return Uint8Array.from({ length: raw.length / 4 }, (_, i) => raw[i * 4])
  }
  return { infer, release, runtime: (status) => assets(status, false, true) }
})()
