import csv, os, re
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    page = pw.chromium.launch(channel='chrome').new_page(viewport=dict(width=1440,height=960))
    page.set_default_timeout(7000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    url = os.getenv('PIXELKIT_URL') or Path('index.html').resolve().as_uri()
    if url.startswith('file:'):
        page.context.set_offline(True)
    page.goto(url, timeout=60000)
    assert '像素炼金' in page.title()
    assert page.locator('#palette option').count() == 21
    source = page.evaluate('pixels.toDataURL()')
    total = page.evaluate('Array.from(pixels.getContext("2d").getImageData(0,0,pixels.width,pixels.height).data).filter((v,i)=>i%4===3&&v>=128).length')
    page.click('#beads')

    def export(button):
        with page.expect_download(timeout=25000) as download:
            page.click('#sheet'+button)
        return download.value.path()

    assert Image.open(export('Png')).format == 'PNG'
    page.select_option('#boardSize','29')
    assert page.locator('#sheetIndex option').count() == 4
    page.click('#sheetNext')
    page.check('#beadMirror')
    page.select_option('#beadMode','bead')
    assert page.locator('#sheetIndex').input_value() == '1'
    page.select_option('#beadMode','own')
    page.fill('#ownColors','A01 #FFFFFF\nA01 #FFF000')
    assert not page.is_visible('#sheetPdf')
    page.fill('#ownColors','A01 #FFFFFF\nB02 #111111')
    rows = list(csv.reader(export('Csv').read_text('utf-8-sig').splitlines()))[1:]
    assert {r[1] for r in rows} == {'A01','B02'}
    assert sum(int(r[3]) for r in rows) == total
    pdf = export('Pdf').read_bytes()
    assert pdf.count(b'/Type /Page ') == 4
    assert pdf[int(re.search(rb'startxref\s+(\d+)',pdf)[1]):].startswith(b'xref')
    for pos in re.findall(rb'(\d{10}) 00000 n',pdf):
        assert re.match(rb'\d+ 0 obj',pdf[int(pos):])
    page.click('#closeBeads')
    assert page.evaluate('pixels.toDataURL()') == source
    for value in page.locator('#palette option').evaluate_all('opts=>opts.map(o=>o.value)'):
        page.select_option('#palette',value)
    page.set_viewport_size(dict(width=375,height=812))
    page.click('#beads')
    assert page.evaluate('beadDialog.scrollWidth <= beadDialog.clientWidth+1')
    page.click('#sheetZoom')
    assert page.evaluate('beadCanvas.parentElement.scrollWidth>1000')
    page.click('#closeBeads')
    assert not errors, errors
    print('Beads OK',total,'cells, 4 boards, PNG, PDF, CSV, mobile')
