import os
from pathlib import Path
from urllib.parse import urljoin
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
# Run against a built edition (the source tree uses upstream license links).
local = Path("index.html") if Path("rights.html").exists() else root / "dist/pages/index.html"
site = os.getenv("PIXELKIT_URL") or local.resolve().as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    ctx = browser.new_context(viewport={"width": 320, "height": 800})
    if site.startswith("file:"):
        ctx.set_offline(True)
    requests = []
    ctx.on("request", lambda r: requests.append(r.url))
    page = ctx.new_page()
    page.goto(site, timeout=60000)
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    with ctx.expect_page() as tab:
        page.click("#rightsOpen")
    legal = tab.value
    legal.wait_for_load_state()
    assert legal.evaluate("!window.opener && document.documentElement.scrollWidth<=innerWidth")
    assert legal.locator('#contact').is_visible()
    assert legal.locator('a[href*="issues/new?template=rights.yml"]').count() == 1
    files = legal.locator('a[href$=".txt"]').evaluate_all("els=>els.map(el=>el.href)")
    assert len(files) == 7
    for url in files:
        name = url.split("/")[-1]
        expected = (root / "dist/pages" / name).read_bytes()
        if url.startswith("file:"):
            doc = ctx.new_page()
            doc.goto(url)
            assert len(doc.locator("body").inner_text()) > 120
            doc.close()
        else:
            response = ctx.request.get(url)
            assert response.ok and response.body() == expected, url
    assert all(not u.startswith("http") or u.startswith(urljoin(site, "./")) for u in requests)
    assert page.evaluate("pixels.width > 0")
    print("Rights OK", site, len(files), "local documents")
    browser.close()
