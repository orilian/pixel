"""Collect runtime files only. Keep the flat public URLs used by released builds."""
import json
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
lazy_scripts = {
    "app.js": "assets/examples/battle.js",
    "landmark.js": "assets/models/landmark-model.js",
}


def model_specs():
    source = (root / "src/ai/models.js").read_text(encoding="utf8")
    return json.loads(source.split("=", 1)[1])


def runtime_files():
    html = (root / "index.html").read_text(encoding="utf8")
    paths = re.findall(r'(?:href|src)="((?:src|assets)/[\w./-]+\.(?:css|js))"', html)
    paths.extend(lazy_scripts.values())
    paths.append("assets/models/landmark-LICENSE.txt")
    assets = {}
    for path in paths:
        name = Path(path).name
        if name in assets:
            raise ValueError(f"Duplicate public asset name: {name}")
        data = (root / path).read_bytes().replace(b"\r\n", b"\n")
        if name in lazy_scripts:
            lazy = lazy_scripts[name]
            if lazy.encode() not in data:
                raise ValueError(f"Check lazy import in {path}: {lazy}")
            data = data.replace(lazy.encode(), Path(lazy).name.encode())
        assets[name] = data
        html = html.replace(f'"{path}"', f'"{name}"')
    # All legal documents stay local, even when the offline ZIP is opened via file://.
    for name in ("examples.txt", "anime-LICENSE.txt"):
        assets[name] = (root / "docs/legal" / name).read_bytes()
    assets["LICENSE.txt"] = (root / "LICENSE").read_bytes()
    rights = (root / "docs/legal/rights.html").read_text(encoding="utf8")
    rights = rights.replace("../../LICENSE", "LICENSE.txt").replace("../../assets/models/", "")
    rights = rights.replace("https://orilian.github.io/pixel/", "")
    assets["rights.html"] = rights.encode("utf8")
    return html.replace("docs/legal/rights.html", "rights.html"), assets
