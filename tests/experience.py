import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    t = browser.new_page(viewport=dict(width=1280, height=850))
    t.set_default_timeout(7000)
    errors = []
    t.on('pageerror', lambda e: errors.append(str(e)))
    t.goto(os.getenv('PIXELKIT_URL') or Path('index.html').resolve().as_uri(),timeout=60000)
    def image():
        return t.evaluate("pixels.toDataURL()")

    before = image()
    t.click('#language')
    assert t.inner_text('#open') == 'Import' and image() == before
    t.select_option('#palette','game')
    changed = image()
    assert before != changed and t.is_visible('#unsaved')
    t.click('#undoSettings')
    assert before == image() and not t.is_visible('#unsaved')
    t.keyboard.press('Control+Shift+z')
    assert changed == image()
    t.click('label[for=palette] + button')
    assert t.input_value('#palette') == 'auto'
    t.click('#feedbackOpen')
    diag = t.input_value('#diagnostics')
    assert 'Canvas 32 × 32' in diag and 'Fox' not in diag and 'data:' not in diag
    t.click('#feedbackClose')
    t.click('#touchup')
    t.fill('#brush','#fe6715')
    t.click('#draftCanvas')
    t.keyboard.press('Control+z')
    assert t.is_enabled('#redo')
    t.keyboard.press('Control+y')
    t.click('#commitPaint')
    painted = image()
    assert before != painted
    t.click('#undoSettings')
    assert before == image()
    t.click('#redoSettings')
    assert painted == image()
    t.click('#layers')
    prev=t.input_value('#layerSize')
    t.locator('#layerSize').evaluate("s=>{s.value=80;s.dispatchEvent(new Event('input'))}")
    t.click('#layerUndo')
    assert t.input_value('#layerSize')==prev
    t.click('#layerRedo')
    assert t.input_value('#layerSize')=='80'
    t.click('#layerCancel')
    t.fill('#width','256')
    large = image()
    assert t.evaluate('''() => {
        document.getElementById("openLooks").click()
        const open=document.getElementById("workProgress").open
        document.getElementById("stopWork").click()
        return open
    }''')
    t.wait_for_timeout(100)
    assert not t.is_visible('#stylesDialog') and large == image()
    assert not t.evaluate("window.dispatchEvent(new Event('beforeunload',{cancelable:true}))")
    with t.expect_download() as item:
        t.click('#saveProject')
    assert item.value.suggested_filename.endswith('.pixelkit')
    assert not t.is_visible('#unsaved')
    assert t.evaluate("window.dispatchEvent(new Event('beforeunload',{cancelable:true}))")
    t.set_viewport_size(dict(width=320,height=812))
    for trigger, panel in [('guideOpen','guide'),('beads','beadDialog'),('crop','editor'),
                           ('scene','separate'),('touchup','paint'),('layers','layerDialog'),
                           ('feedbackOpen','feedback')]:
        t.click('#'+trigger)
        assert t.locator('#'+panel).evaluate('e=>e.scrollWidth<=e.clientWidth+1'), panel
        t.keyboard.press('Escape')
    t.click('#language')
    assert t.inner_text('#open')=='导入原画' and image()==large
    assert not errors, errors
    print('Language, undo, resets, project guard, cancellation and mobile UI passed')
    browser.close()
