"""Build the downloadable browser edition after running setup_ai.py."""
import base64
import hashlib
import json
from pathlib import Path
import re
import sys
from urllib.request import urlopen
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent
folder = root / "dist"
folder.mkdir(exist_ok=True)
archive = folder / "PixelKit-offline.zip"
ort = "https://raw.githubusercontent.com/microsoft/onnxruntime/v1.20.1/"
licenses = {
    "Apache-2.0.txt": ("https://www.apache.org/licenses/LICENSE-2.0.txt",
                       "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30"),
    "ORT-LICENSE.txt": (ort+"LICENSE",
                        "2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c"),
    "ORT-NOTICES.txt": (ort+"ThirdPartyNotices.txt",
                        "cf7342f7ba482ef715ae58f5f497a8d3564fa255164175aea324cd293c5701a0")
}
html = (root / "index.html").read_text(encoding="utf8")
policy = ("default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; "
          "worker-src blob:; connect-src blob:; img-src 'self' data: blob:; "
          "style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'")
html = html.replace('<html lang=', '<html data-offline lang=').replace(
    '<title>', f'<meta http-equiv="Content-Security-Policy" content="{policy}"><title>')
html = html.replace("本机推理。无离线包时下载约 187 MB，图片不上传。", "使用内置离线模型，图片不上传。")
html = html.replace("本地处理</span>", "离线版</span>")
html = re.sub(r'<a\s+id="downloadOffline".*?</a\s*>', '', html, flags=re.S)
assets = re.findall(r'(?:href|src)="([\w.-]+\.(?:css|js))"', html)
assets += ["battle.js", "landmark-model.js", "landmark-LICENSE.txt"]
pack = root / "ai-pack"
manifest = json.loads((pack / "index.js").read_text().split("=",1)[1])
models = json.loads((root / "models.js").read_text().split("=",1)[1])
if len(manifest) != len(models):
    raise ValueError("Run setup_ai.py first")
with ZipFile(archive.with_suffix(".tmp"), "w", ZIP_DEFLATED, compresslevel=2) as z:
    z.writestr("PixelKit/index.html", html)
    z.writestr("PixelKit/README.txt", """请完整解压文件夹，再用桌面 Chrome 或 Edge 打开 index.html。
请保留同目录下的所有文件，包括 ai-pack。无需安装、登录或联网。
如需保存进度请选择保存项目。项目包含原图，分享成图请只发送 PNG。

ONNX Runtime Web 1.20.1, Microsoft (MIT). See ORT-LICENSE.txt and ORT-NOTICES.txt.
jellybox/isnet-anime and Xenova/slimsam-77-uniform (Apache-2.0).
Model URLs and revisions are recorded in models.js. ONNX bytes are unchanged,
packaged as base64 chunks for offline use. See Apache-2.0.txt.
HRNetV2 from hysts, converted and quantized. See landmark-LICENSE.txt.
Anime face cascade by nagadomi. See license in anime-lbp.js.
""")
    for name in assets:
        z.write(root / name, "PixelKit/"+name)
    for name,(url,digest) in licenses.items():
        data = ((Path(sys.argv[1]) / name).read_bytes() if len(sys.argv)>1
                else urlopen(url,timeout=45).read())
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(name)
        z.writestr("PixelKit/"+name,data)
    z.writestr("PixelKit/ai-pack/index.js","window.pixelPack="+json.dumps(manifest))
    for (filename,(_,expected)),(size,chunks) in zip(models.items(),manifest):
        digest = hashlib.sha256()
        total = 0
        for i,name in enumerate(chunks):
            if name != filename+str(i)+".js":
                raise ValueError(name)
            data = (pack/name).read_bytes()
            raw = base64.b64decode(data.split(b'"')[1],validate=True)
            total += len(raw)
            digest.update(raw)
            z.writestr("PixelKit/ai-pack/"+name,b'window.pixelPart="'+base64.b64encode(raw)+b'"')
        if digest.hexdigest()!=expected or total!=size:
            raise ValueError(filename)
archive.with_suffix(".tmp").replace(archive)
digest = hashlib.sha256()
with archive.open("rb") as src:
    for block in iter(lambda:src.read(1024*1024), b''):
        digest.update(block)
(folder/"SHA256SUMS.txt").write_text(digest.hexdigest()+"  "+archive.name+"\n")
print(archive,archive.stat().st_size,digest.hexdigest())
