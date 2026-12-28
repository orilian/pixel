"""Check the public build against a known origin, using a synthetic image."""
import io
import os
from pathlib import Path
import tempfile
from urllib.parse import urlsplit
from PIL import Image
from playwright.sync_api import sync_playwright

site = os.getenv("PIXELKIT_URL", "https://orilian.github.io/pixel/")
out = Path(tempfile.mkdtemp(prefix="pixelkit-web-"))
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1360, "height": 900})
    page.set_default_timeout(25000)
    requests, errors = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text[:150]) if m.type=="error" else None)
    page.on("request", lambda req: requests.append(req) if req.url.startswith("http") else None)
    response = page.goto(site, timeout=60000)
    assert response.ok and response.url == site
    assert page.locator('meta[http-equiv="Content-Security-Policy"]').count()==1
    assert page.locator('meta[name="referrer"]').get_attribute("content") == "no-referrer"
    link = page.locator("#downloadOffline")
    assert link.is_visible()
    assert link.get_attribute("href")=="https://github.com/orilian/pixel/releases/latest/download/PixelKit-offline.zip"
    assert not any('/assets/' in r.url or 'landmark-model' in r.url for r in requests)
    page.click("#guideOpen")
    assert "IP" in page.inner_text("#networkNote")
    page.locator("#guide").screenshot(path=out/"privacy.png")
    page.click("#guideClose")
    data = io.BytesIO()
    im = Image.new("RGB",(640,320),"navy")
    im.paste("orange",(160,0,480,320))
    im.save(data,format="PNG")
    with page.expect_file_chooser() as choice:
        page.click("#open")
    choice.value.set_files(dict(name="test-local-only.png",mimeType="image/png",buffer=data.getvalue()))
    page.wait_for_selector("text=test-local-only.png")
    page.click("#crop")
    page.click("#square")
    page.click("#apply")
    page.wait_for_selector("#editor",state="hidden")
    assert page.evaluate("selection.width===320 && selection.height===320")
    page.select_option("#ratio","16:9")
    page.fill("#width","160")
    page.select_option("#frame","focus")
    page.click("#before")
    page.click("#after")
    page.check("#grid")
    page.click("#actual")
    page.click("#actual")
    for method in ["smooth","classic","detail","smart"]:
        page.select_option("#method",method)
        with page.expect_download() as export:
            page.click("#save")
        image = Image.open(export.value.path()).convert("RGBA")
        assert image.size == (160,90)
        assert image.getpixel((80,45))[0]>220
    assert all(r.url.startswith(site) and not urlsplit(r.url).query and r.method=="GET" and
               not r.post_data and "test-local-only" not in r.url for r in requests)
    assert not any('/assets/' in r.url for r in requests)
    for w in (1440,375,320):
        page.set_viewport_size({"width":w,"height":812})
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.click("#guideOpen")
        assert page.locator("#guide").evaluate("g=>g.scrollWidth<=g.clientWidth")
        page.keyboard.press("Escape")
    assert not errors, errors
    print("Verified",site,len(requests),"static GETs, no model requests on basic path.",out)
    browser.close()
