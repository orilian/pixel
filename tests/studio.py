"""Full offline studio flow. Run after preparing ai-pack."""
from base64 import b64decode
from pathlib import Path
import tempfile
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', headless=True)
    t = browser.new_page(viewport=dict(width=1430, height=1020))
    t.set_default_timeout(8000)
    errors = []
    t.on('pageerror', lambda e: errors.append(str(e)))
    t.on('dialog', lambda d: d.accept())
    site = os.getenv('PIXELKIT_URL')
    def inspect(req):
        if req.url.startswith(('http:', 'https:')):
            if not site or not req.url.startswith(site) or req.method!='GET' or '?' in req.url:
                errors.append(req.url[:80])
    t.on('request', inspect)
    completed = []
    def progress(req):
        if '/assets/' in req.url:
            completed.append(req.url)
            if len(completed)%5==0: print(len(completed), 'asset requests finished', flush=True)
    t.on('requestfinished', progress)
    if not site:
        t.context.set_offline(True)
    t.goto(site or Path('index.html').resolve().as_uri(), timeout=90000)
    t.set_default_timeout(60000 if site else 8000)

    def shot(selector, name):
        t.locator(selector).screenshot(path=Path(tempfile.gettempdir()) / ('studio-' + name + '.png'))

    def point(x, y):
        canvas = t.locator('#matte')
        box = canvas.bounding_box()
        canvas.click(position={'x': box['width'] * x, 'y': box['height'] * y})

    def pixels():
        return t.evaluate('pixels.toDataURL()')

    baseline = pixels()
    t.click('#openLooks')
    t.click('#mapExample')
    assert t.locator('#lookCards button').count() == 6
    t.click('#closeLooks')
    assert baseline == pixels() and t.input_value('#look') == 'none'
    ref = b64decode(t.evaluate("referenceMap().toDataURL().split(',')[1]"))
    t.set_input_files('#pixelRefs', [
        dict(name=f'map{i}.png', mimeType='image/png', buffer=ref) for i in range(2)
    ])
    t.wait_for_selector("#refMetrics:has-text('2 张')")
    t.click('#examples summary')
    t.click('#battleDemo')
    t.wait_for_selector('text=示例 · 剑光')
    t.select_option('#ratio','free')
    t.fill('#width','100')
    t.fill('#height','70')
    t.select_option('#frame','focus')
    t.check('#simplify')
    assert t.input_value('#look') == 'ref'
    t.click('#scene')
    t.click('#infer')
    t.wait_for_selector("#infer:enabled", timeout=1200000)
    assert '分割完成' in t.inner_text('#aiInfo'), t.inner_text('#aiInfo')
    t.click('#landmark')
    t.wait_for_selector(".sceneBody:not([inert])", timeout=240000)
    assert t.evaluate('Scene.currentDraft.faces[0].points?.length===28'), t.inner_text('#aiInfo')
    t.click('#sam')
    t.check('#showSource')
    point(.175, .452)
    t.wait_for_selector("#infer:enabled", timeout=1200000)
    assert t.is_visible('#samPanel'), t.inner_text('#aiInfo')
    t.click('#acceptMask')
    t.click('[data-action=glow]')
    t.check('#showSource')
    t.evaluate("document.querySelector('#pen').value=10")
    point(.06, .57)
    t.click('#applyScene')
    t.click('#layers')
    assert t.locator('.layerItem').count() == 4, t.inner_text('#layerList')
    t.click('#layerAuto')
    shot('#layerDialog', 'layout')
    t.click('#layerPortrait')
    t.click('#layerApply')
    assert t.input_value('#frame') == 'layers'
    assert t.evaluate('cache.plan.features.some(Boolean)')
    t.click('#openLooks')
    assert t.locator('#lookCards button').count() == 6
    shot('#stylesDialog', 'styles')
    stats = t.evaluate('''() => {
        const allowed = new Set(PixelStyle.current.reference.colors.map(c => c.join()))
        return [...document.querySelectorAll('#lookCards img')].map(img => {
            const c=document.createElement('canvas')
            c.width=img.naturalWidth; c.height=img.naturalHeight
            const ctx=c.getContext('2d')
            ctx.drawImage(img,0,0)
            const data=ctx.getImageData(0,0,c.width,c.height).data
            const codes=Array.from({length:c.width*c.height},(_,i)=>
                data[4*i+3]?data.slice(i*4,i*4+3).join():null)
            const colors=new Set(codes.filter(Boolean))
            let lonely=0
            codes.forEach((color,i)=>{
                if(!color)return
                for(let delta=-1;delta<=1;delta++)for(let dx=-1;dx<=1;dx++){
                    const x=i%c.width+dx
                    if(x<0||x>=c.width||(!delta&&!dx))continue
                    if(codes[i+delta*c.width+dx]===color)return
                }
                lonely++
            })
            return [colors.size,lonely,[...colors].every(c=>allowed.has(c))]
        })
    }''')
    print('Color count, isolated pixels, subset of reference', stats, flush=True)
    assert all(0 < n <= 24 for n, _, _ in stats)
    assert stats[-2][2] and stats[-1][2]
    assert stats[-1][1] < stats[-2][1]
    t.locator('#lookCards button').last.click()
    raw = pixels()
    t.check('#justColors')
    assert raw != pixels()
    t.uncheck('#justColors')
    assert raw == pixels()
    t.click('#touchup')
    t.locator('#brush').fill('#12fa88')
    t.click('#draftCanvas')
    t.click('#commitPaint')
    painted = pixels()
    assert raw != painted
    with t.expect_download() as d:
        t.click('#saveProject')
    saved = d.value.path().read_bytes()
    print('Project bytes', len(saved), flush=True)

    def restore(data):
        t.set_input_files('#projectFile', dict(name='test.pixelkit', mimeType='application/octet-stream', buffer=data))

    t.select_option('#look', 'town')
    other = pixels()
    assert other != painted
    restore(saved[:-1] + bytes([saved[-1] ^ 1]))
    t.wait_for_selector("#projectNote:has-text('校验失败')")
    assert other == pixels()
    t.reload(timeout=60000)
    restore(saved)
    t.wait_for_selector("#projectNote:has-text('已打开项目')")
    assert painted == pixels()
    assert t.evaluate('Scene.active.faces[0].points.length===28 && Layers.serialize().layers.length===4')
    t.select_option('#look', 'town')
    assert other == pixels()
    t.select_option('#look', 'ref')
    assert painted == pixels()
    t.set_viewport_size(dict(width=375, height=812))
    for button, dialog, close in [('layers', 'layerDialog', 'layerCancel'), ('openLooks', 'stylesDialog', 'closeLooks')]:
        t.click('#' + button)
        assert t.locator('#' + dialog).evaluate('d=>d.scrollWidth<=d.clientWidth'), dialog
        t.click('#' + close)
    assert not errors, errors
    print('Studio OK', site or 'offline')
    browser.close()
