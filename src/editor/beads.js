;(() => {
  const dialog = $('beadDialog'),
    canvas = $('beadCanvas'),
    select = $('sheetIndex')
  const actions = dialog.querySelector('.sheetActions')
  let image,
    chart,
    tiles,
    opt,
    busy = false,
    zoom = false
  const status = (message) => ($('beadStatus').textContent = message)
  function draw() {
    const idx = select.selectedIndex,
      tile = tiles[idx]
    $('sheetPrev').disabled = !idx
    $('sheetNext').disabled = idx === tiles.length - 1
    BeadSheets.preview(canvas, chart, tile, opt)
    $('beadSummary').textContent =
      chart.w +
      ' × ' +
      chart.h +
      ' 格 · ' +
      chart.total +
      ' 颗 · ' +
      chart.legend.length +
      ' 色'
    $('sheetHint').textContent =
      '成品约 ' +
      ((chart.w * opt.mm) / 10).toFixed(1) +
      ' × ' +
      ((chart.h * opt.mm) / 10).toFixed(1) +
      ' cm。本板 ' +
      tile.count +
      ' 颗。空格不放豆，粗线每 5 格。' +
      (opt.mode === 'own'
        ? '按自有色卡近似匹配。'
        : '编号仅供本图对照，不代表厂商品牌色号。')
    canvas.parentElement.scrollTo(0, 0)
  }
  function refresh() {
    const page = select.selectedIndex
    const board = +$('boardSize').value
    const mode = $('beadMode').value
    $('ownPanel').hidden = mode !== 'own'
    status('')
    try {
      const palette =
        mode === 'own'
          ? BeadChart.parse($('ownColors').value)
          : mode === 'bead'
            ? palettes.bead.map((hex) => ({ hex: hex.toUpperCase(), code: '' }))
            : null
      chart = BeadChart.make(image, palette, $('beadMirror').checked)
      tiles = BeadChart.boards(chart, board)
      select.replaceChildren(
        ...tiles.map(
          (t, i) =>
            new Option(
              i +
                1 +
                ' / ' +
                tiles.length +
                ' · 第 ' +
                t.row +
                ' 行 ' +
                t.col +
                ' 列',
              i,
            ),
        ),
      )
      select.selectedIndex = board === opt?.board && page >= 0 ? page : 0
      opt = { board, mode, ids: $('beadIds').checked, mm: +$('beadSize').value }
      $('beadList').replaceChildren(
        ...chart.legend.map((c) => {
          const row = document.createElement('div')
          const swatch = document.createElement('i')
          swatch.style.background = '#' + c.hex
          const code = document.createElement('b')
          code.textContent = c.id
          const count = document.createElement('span')
          count.textContent = c.count + ' 颗'
          row.append(
            swatch,
            code,
            (c.code ? c.code + '  ' : '') + '#' + c.hex,
            count,
          )
          return row
        }),
      )
      actions.hidden = false
      canvas.parentElement.parentElement.hidden = false
      draw()
    } catch (e) {
      chart = null
      canvas.parentElement.parentElement.hidden = true
      $('beadSummary').textContent = '暂时无法生成图纸'
      $('beadList').replaceChildren()
      $('sheetHint').textContent = ''
      actions.hidden = true
      status(e.message)
    }
  }
  $('beads').onclick = () => {
    image = pixels
      .getContext('2d')
      .getImageData(0, 0, pixels.width, pixels.height)
    select.replaceChildren()
    $('beadMode').value = 'source'
    $('beadMirror').checked = false
    setZoom(false)
    refresh()
    dialog.showModal()
  }
  $('closeBeads').onclick = () => dialog.close()
  dialog.oncancel = (e) => {
    if (busy) e.preventDefault()
  }
  dialog.onclose = () => {
    image = chart = tiles = null
    canvas.width = 1
  }
  for (const id of [
    'boardSize',
    'beadMode',
    'beadSize',
    'beadMirror',
    'beadIds',
  ])
    $(id).onchange = refresh
  $('ownColors').oninput = refresh
  select.onchange = draw
  $('sheetNext').onclick = () => {
    select.selectedIndex++
    draw()
  }
  $('sheetPrev').onclick = () => {
    select.selectedIndex--
    draw()
  }
  function setZoom(enabled) {
    zoom = enabled
    canvas.classList.toggle('enlarged', zoom)
    $('sheetZoom').textContent = zoom ? '适应' : '放大'
  }
  $('sheetZoom').onclick = () => setZoom(!zoom)
  async function save(kind) {
    if (!chart || busy) return
    busy = true
    dialog.querySelector('.beadLayout').inert = true
    $('closeBeads').disabled = true
    status('正在生成文件…')
    try {
      const blob =
        kind === 'pdf'
          ? await BeadSheets.pdf(chart, opt, tiles, (i) =>
              status('正在生成第 ' + i + ' / ' + tiles.length + ' 页…'),
            )
          : kind === 'png'
            ? await BeadSheets.png(chart, opt)
            : new Blob([BeadChart.csv(chart, Language.en)], {
                type: 'text/csv;charset=utf-8',
              })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download =
        '像素炼金-' +
        (kind === 'csv' ? '用量' : '拼豆') +
        '-' +
        chart.w +
        'x' +
        chart.h +
        (chart.mirror ? '-镜像' : '') +
        '.' +
        kind
      a.download = Language.text(a.download).replace(/ /g, '')
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 30000)
      status('')
    } catch (e) {
      status('导出失败。' + e.message)
    } finally {
      busy = false
      dialog.querySelector('.beadLayout').inert = false
      $('closeBeads').disabled = false
    }
  }
  $('sheetCsv').onclick = () => save('csv')
  $('sheetPng').onclick = () => save('png')
  $('sheetPdf').onclick = () => save('pdf')
})()
