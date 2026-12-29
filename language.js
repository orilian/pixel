// Remember the source text on each live node so language changes do not
// recreate controls, lose a selection or translate an imported filename.
const Language = (() => {
  const root = document.documentElement
  let en = false
  const original = new WeakMap()
  const keys = Object.keys(english).sort((a, b) => b.length - a.length)
  const tokens = new RegExp(
    keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
    'g',
  )
  const attrs = ['title', 'aria-label', 'alt', 'label', 'placeholder']
  function text(s) {
    if (!en || typeof s !== 'string' || !/[一-鿿]/.test(s)) return s
    const key = s.trim().replace(/\s+/g, ' ')
    if (key.startsWith('已打开项目 · '))
      return 'Opened · ' + s.slice(s.indexOf('·') + 1).trim()
    const value =
      english[key] ??
      key
        .replace(tokens, (k) => ' ' + english[k] + ' ')
        .replace(/、/g, ', ')
        .replace(/ +/g, ' ')
        .trim()
    return s.replace(s.trim(), value)
  }
  function translate(node, attr) {
    const value = attr ? node.getAttribute(attr) : node.data
    if (!value) return
    const memo = original.get(node) || {}
    const before = memo[attr]?.shown === value ? memo[attr].source : value
    if (!/[一-鿿]/.test(before)) return
    const shown =
      node.parentElement?.closest('#outline') && before === '关闭' && en
        ? 'Off'
        : text(before)
    memo[attr] = { source: before, shown }
    original.set(node, memo)
    if (shown !== value) {
      if (attr) node.setAttribute(attr, shown)
      else node.data = shown
    }
  }
  function scan(node) {
    if (node.nodeType === 3) {
      if (
        node.parentElement?.closest(
          'script,style,textarea,#name[data-file],#diagnostics',
        )
      )
        return
      translate(node, '')
    } else if (node.nodeType === 1) {
      for (const attr of attrs)
        if (node.hasAttribute(attr)) translate(node, attr)
      for (const child of node.childNodes) scan(child)
    }
  }
  function set(value) {
    en = value
    root.lang = en ? 'en' : 'zh-CN'
    document.getElementById('language').textContent = en
      ? '简体中文'
      : 'English'
    scan(root)
  }
  function init() {
    let saved
    try {
      saved = localStorage.getItem('pixel.language')
    } catch {}
    set(saved === 'en')
    document.getElementById('language').onclick = () => {
      set(!en)
      try {
        localStorage.setItem('pixel.language', root.lang)
      } catch {}
    }
    new MutationObserver((records) => {
      if (!en) return
      for (const r of records) {
        if (r.type === 'attributes') translate(r.target, r.attributeName)
        else if (r.type === 'characterData') scan(r.target)
        else for (const child of r.addedNodes) scan(child)
      }
    }).observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: attrs,
    })
  }
  return {
    init,
    text,
    get en() {
      return en
    },
  }
})()
