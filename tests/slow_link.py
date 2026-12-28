"""Simulate a progressing transfer longer than five minutes and a stalled one."""
from playwright.sync_api import sync_playwright
import os

with sync_playwright() as pw:
    b = pw.chromium.launch(channel="chrome")
    t = b.new_page()
    t.clock.install()
    t.goto(os.environ["PIXELKIT_URL"], timeout=60000)
    t.evaluate("""async () => {
        const real = window.fetch
        const bytes = new Uint8Array(await (await real(aiFiles['ort.wasm.min.js'][0][0])).arrayBuffer())
        window.fetch = (url, options) => new Response(new ReadableStream({
          start(stream) {
            options.signal.addEventListener('abort',()=>stream.error(Error('abort')))
            window.sendPart = ()=>stream.enqueue(bytes.slice(0,1))
          }
        }))
        window.startTest = () => {
          window.result = 'running'
          AnimeAI.runtime(()=>{}).then(()=>window.result='ok', e=>window.result=e.message)
        }
        startTest()
    }""")
    for _ in range(6):
        t.clock.fast_forward(65000)
        t.evaluate('sendPart()')
        assert t.evaluate("result") == 'running'
    t.clock.fast_forward(91000)
    assert '没有进度' in t.evaluate('result'), t.evaluate("result")
    t.evaluate('startTest()')
    t.evaluate('sendPart()')
    assert t.evaluate('result') == 'running'
    print('Simulated transfer, idle abort and retry passed')
    b.close()
