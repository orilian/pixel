;(() => {
  const icons = {
    open: 'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',
    save: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
    openProject: 'M3 19V5h7l2 3h9v3M3 19l3-8h16l-3 8Z',
    saveProject: 'M4 3h12l4 4v14H4ZM8 3v6h8V3M8 21v-7h8v7',
    crop: 'M6 3v15h15M3 6h15v15',
    layers: 'm12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5',
    scene:
      'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M9 10a3 3 0 1 0 6 0 3 3 0 1 0-6 0M7 17q5-6 10 0',
    touchup: 'M4 16 17 3l4 4L8 20l-5 1ZM14 6l4 4',
    openLooks: 'M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h6v6h-6Z',
    useRef: 'M3 5h18v14H3ZM3 16l6-6 5 5 3-3 4 4M15 9h1',
    reset: 'M4 5v6h6M4 11a8 8 0 1 1 2 7',
    compare: 'M3 5h18v14H3ZM12 2v20',
  }
  for (const [id, d] of Object.entries(icons)) {
    const el = document.getElementById(id)
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="black" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
      d +
      '"/></svg>'
    el.classList.add('withIcon')
    el.style.setProperty(
      '--icon',
      'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")',
    )
  }
  const surfaces = document.querySelectorAll('[data-bg]')
  for (const b of surfaces)
    b.onclick = () => {
      document.getElementById('stage').dataset.surface = b.dataset.bg
      for (const item of surfaces) item.setAttribute('aria-pressed', item === b)
    }
  const presets = document.querySelectorAll('.presets button')
  const markSize = () => {
    const edge = Math.max(pixels.width, pixels.height)
    for (const b of presets)
      b.setAttribute('aria-pressed', Number(b.textContent) === edge)
  }
  new MutationObserver(markSize).observe(pixels, {
    attributes: true,
    attributeFilter: ['width', 'height'],
  })
  markSize()
})()
;(() => {
  // Tiny original pixel icons for the three built-in examples.
  const icons = {
    foxDemo: [
      '.o........o.',
      '.ooo....ooo.',
      '.orooooooro.',
      '.oooooooooo.',
      'ooo.oooo.ooo',
      'ooodoooodooo',
      '.wwwwwwwwww.',
      '..wwwddwww..',
      '...wwwwww...',
      '...tttttt...',
      '....bbbb....',
    ],
    lakeDemo: [
      'pppppppppppp',
      'ppppppowwopp',
      'rrrppowwwwop',
      'rrrrowwwwwwr',
      'ooorowwwwwor',
      'bdboororrrob',
      'ddbboooorbbd',
      'bttttoootttb',
      'bbttbbottbbb',
      'dbbbbtttbbdd',
      'ddbbbbbbbddd',
    ],
    battleDemo: [
      '..........ww',
      '.........wtw',
      '........wtb.',
      '.......wtb..',
      '......wtb...',
      '..o..wtb....',
      '..oowtb.....',
      '...oob......',
      '..rroo......',
      '.rr..oo.....',
      'oo..........',
    ],
  }
  const colors = {
    o: '#ff9d46',
    r: '#ec5974',
    d: '#15152c',
    p: '#a884fc',
    w: '#fff5da',
    t: '#72e4d2',
    b: '#5378be',
  }
  for (const [id, rows] of Object.entries(icons)) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('viewBox', '0 0 12 11')
    svg.setAttribute('shape-rendering', 'crispEdges')
    for (const [letter, color] of Object.entries(colors)) {
      let d = ''
      rows.forEach((row, y) =>
        [...row].forEach((pixel, x) => {
          if (pixel === letter) d += 'M' + x + ' ' + y + 'h1v1h-1Z'
        }),
      )
      if (!d) continue
      const path = document.createElementNS(svg.namespaceURI, 'path')
      path.setAttribute('fill', color)
      path.setAttribute('d', d)
      svg.append(path)
    }
    document.getElementById(id).prepend(svg)
  }
})()

const exampleMenu = document.getElementById('examples')
document.addEventListener('click', (e) => {
  if (!exampleMenu.contains(e.target) || e.target.closest('button'))
    exampleMenu.open = false
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') exampleMenu.open = false
})

if (location.protocol === 'https:' || location.protocol === 'http:') {
  document.getElementById('downloadOffline').hidden =
    document.documentElement.hasAttribute('data-offline')
}

document.getElementById('guideOpen').onclick = () =>
  document.getElementById('guide').showModal()
document.getElementById('guideClose').onclick = () =>
  document.getElementById('guide').close()
if (document.documentElement.hasAttribute('data-offline')) {
  document.getElementById('networkNote').textContent =
    '离线版内置模型，无需联网。请保留解压后的完整文件夹。'
}
