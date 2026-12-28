"""Build a minimal Pages tree. Run setup_ai.py and build_offline.py first."""
import base64
import hashlib
import json
from pathlib import Path
import re
from zipfile import ZipFile

root = Path(__file__).resolve().parent
out = root / "dist" / "pages"
out.mkdir(parents=True, exist_ok=True)
(out / ".nojekyll").touch()
models = json.loads((root / "models.js").read_text().split("=", 1)[1])
files = {}
with ZipFile(root / "dist/PixelKit-offline.zip") as package:
    for license_name in ("Apache-2.0.txt", "ORT-LICENSE.txt", "ORT-NOTICES.txt"):
        (out / license_name).write_bytes(package.read("PixelKit/" + license_name))
    manifest = json.loads(package.read("PixelKit/ai-pack/index.js").split(b"=",1)[1])
    if len(manifest) != len(models):
        raise ValueError("Model manifest mismatch")
    for (name, (_, expected)), (size, parts) in zip(models.items(), manifest):
        digest = hashlib.sha256()
        paths = []
        total = 0
        for i, part in enumerate(parts):
            data = base64.b64decode(package.read("PixelKit/ai-pack/" + part).split(b'"')[1], validate=True)
            digest.update(data)
            total += len(data)
            path = "assets/" + expected[:16] + "-" + str(i) + ".bin"
            (out/path).parent.mkdir(exist_ok=True)
            (out/path).write_bytes(data)
            paths.append(path)
        if digest.hexdigest() != expected or total != size:
            raise ValueError(name)
        files[name] = [paths, expected, size]
(out / "models.js").write_bytes(("const aiFiles = " + json.dumps(files, indent=2) + "\n").encode())
html = (root/"index.html").read_text(encoding="utf8")
for name in re.findall(r'(?:href|src)="([\w.-]+\.(?:css|js))"', html) + [
    "battle.js", "landmark-model.js", "landmark-LICENSE.txt"
]:
    if name != "models.js":
        (out/name).write_bytes((root/name).read_bytes().replace(b"\r\n", b"\n"))
policy = ("default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; "
          "worker-src blob:; connect-src 'self' blob:; img-src 'self' data: blob:; "
          "style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'")
html = html.replace('<title>', f'<meta http-equiv="Content-Security-Policy" content="{policy}"><title>')
html = re.sub(r'<p id="networkNote">.*?</p>', """<p id="networkNote">网页由 GitHub Pages 托管，GitHub 会记录访问 IP。打开页面会请求本站静态文件，使用 AI 时按需下载本站模型。首次识别角色约 187 MB，点选物品约 25 MB，定位五官约 24 MB。点击离线下载将访问 GitHub Releases。</p>
<p>网络受限时可用完整离线版。下载约 210 MB，完整解压后用桌面浏览器打开 index.html，无需联网。</p>""",html,flags=re.S)
html = html.replace("本机推理。无离线包时下载约 187 MB，图片不上传。", "首次使用从本站下载约 187 MB，图片在本机处理。")
(out/"index.html").write_bytes(html.encode("utf8"))
