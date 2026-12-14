"""Convert local STEP files to the browser's compressed millimetre mesh format."""

import argparse
import gzip
import json
import shutil
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import quote, unquote

def convert(source, folder, executable, catalog):
    code = unquote(source.stem)
    dest = folder / (quote(code, safe="-_") + ".optomech")
    with tempfile.TemporaryDirectory(dir=folder) as work:
        report = Path(work) / "report.json"
        mesh = Path(work) / "triangles.bin"
        result = Path(work) / "model.gz"
        subprocess.run([executable, source, report, mesh], check=True)
        if not mesh.stat().st_size or mesh.stat().st_size % 36:
            raise ValueError("Empty or incomplete triangle mesh")
        info = json.loads(report.read_bytes())
        product = catalog.get(code, {})
        info.update(code=code, title=product.get("title"), thread=product.get("thread"))
        info["drawing"] = next(
            (a["optiUrl"] for a in product.get("assets", []) if a["group"] == "CAD PDF"),
            None,
        )
        with gzip.open(result, "wb", compresslevel=1) as out, mesh.open("rb") as triangles:
            out.write(json.dumps(info, separators=(",", ":")).encode() + b"\n")
            shutil.copyfileobj(triangles, out)
        result.replace(dest)
    return dest

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", type=Path, nargs="+")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--catalog", type=Path, help="Optional local catalog.jsonl")
    parser.add_argument("--extractor", type=Path, default=Path(__file__).with_name("extract"))
    args = parser.parse_args()
    catalog = {}
    if args.catalog:
        with args.catalog.open(encoding="utf-8") as records:
            catalog = {record["code"]: record for record in map(json.loads, records)}
    args.out.mkdir(parents=True, exist_ok=True)
    for source in args.files:
        print(convert(source, args.out, args.extractor.resolve(), catalog))
