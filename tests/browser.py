from pathlib import Path
import os
from playwright.sync_api import sync_playwright
from PIL import Image

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel='chrome',headless=True)
    page = browser.new_page(viewport={'width':1280, 'height':900})
    page.set_default_timeout(4000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(os.getenv('PIXELKIT_URL') or Path('index.html').resolve().as_uri(),timeout=60000)
    def download():
        with page.expect_download() as item:
            page.click('#save')
        return Image.open(item.value.path()).convert('RGBA')

    page.click('#compare')
    assert page.locator('#results button').count()==6
    page.locator('#results button').nth(2).click()
    original=download()
    assert original.size==(16,16)
    assert original.getpixel((0,0))[3]==0
    page.click('#touchup')
    page.locator('#brush').fill('#00ff00')
    def cell(x,y):
        box=page.locator('#draftCanvas').bounding_box()
        page.mouse.click(box['x']+(x+.5)*box['width']/16,box['y']+(y+.5)*box['height']/16)
    cell(0,0)
    page.click('#undo')
    page.click('#redo')
    page.click('#pick')
    cell(0,0)
    cell(0,1)
    page.click('#erase')
    cell(8,8)
    page.click('#commitPaint')
    changed=download()
    assert changed.getpixel((0,0))==changed.getpixel((0,1))==(0,255,0,255)
    assert changed.getpixel((8,8))[3]==0
    page.select_option('#outline','off')
    assert download().getpixel((0,0))[3]==0
    page.select_option('#outline','auto')
    assert download().tobytes()==changed.tobytes()
    page.click('#touchup')
    page.click('#clearPaint')
    page.click('#discard')
    assert download().tobytes()==changed.tobytes()
    page.click('#touchup')
    page.click('#clearPaint')
    page.click('#commitPaint')
    assert download().tobytes()==original.tobytes()
    page.select_option('#palette','8')
    assert len(download().getcolors())<=9
    page.select_option('#scale','8')
    assert download().size==(128,128)
    page.set_viewport_size({'width':375,'height':812})
    page.click('#compare')
    page.locator('#results button').nth(4).click()
    assert page.input_value('#outline')=='off'
    assert page.input_value('#width')=='32'
    page.click('#touchup')
    assert page.evaluate("document.querySelector('#paint').scrollWidth<=document.querySelector('#paint').clientWidth")
    page.click('#discard')
    assert page.evaluate("document.documentElement.scrollWidth")<=375
    page.click('#examples summary')
    page.click('#lakeDemo')
    page.click('#compare')
    assert page.locator('#results strong').all_text_contents()==['16 × 11 px','32 × 21 px']
    page.click('#dismiss')
    page.click('#examples summary')
    page.click('#foxDemo')
    page.select_option('#outline','bold')
    page.select_option('#scale','1')
    assert download().size==(32,32)
    for ratio, dimensions in [('16:9',(160,90)), ('3:4',(120,160)), ('1:1',(160,160))]:
        page.select_option('#ratio', ratio)
        page.fill('#height' if ratio=='3:4' else '#width', '160')
        assert download().size == dimensions
    page.select_option('#ratio','free')
    page.fill('#height','83')
    assert download().size == (160,83)
    before = download().tobytes()
    for bg in ['light','dark','check']:
        page.click('[data-bg='+bg+']')
        assert download().tobytes() == before
    assert not errors,errors
    browser.close()
    print('Export, comparison, paint history, palette and mobile checks passed.')
