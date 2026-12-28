"""Build an optional local inference pack for file:// use. No images are read."""
import base64
import hashlib
import json
import sys
from pathlib import Path
from urllib.request import urlopen

root = Path(__file__).resolve().parents[1]
out = root / "ai-pack"
out.mkdir(exist_ok=True)
names = []
for filename, (url, digest) in json.loads((root / "src/ai/models.js").read_text().split("=",1)[1]).items():
    print("Checking", filename, flush=True)
    if len(sys.argv)>1:
        data = (Path(sys.argv[1]) / filename).read_bytes()
    else:
        with urlopen(url, timeout=300) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("Unexpected file: " + filename)
    size = 6 * 1024 * 1024
    parts = []
    for start in range(0,len(data),size):
        name = filename + str(start//size) + ".js"
        parts.append(name)
        b64 = base64.b64encode(data[start:start+size])
        (out / name).write_bytes(b'window.pixelPart="' + b64 + b'"')
    names.append([len(data),parts])
(out / "index.js").write_text("window.pixelPack=" + json.dumps(names))
print("Local inference pack ready.")
