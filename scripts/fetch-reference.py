"""Fetch only the public visual reference modules and planet sprite catalogue."""
import concurrent.futures
import hashlib
import json
from pathlib import Path
import re
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
BASE = 'https://reborn.hyperiums.com'
SOURCES = {
    'texture': ('2300-b0fd4a12c9c466dd.js', 23320),
    'sprites': ('2300-b0fd4a12c9c466dd.js', 18652),
    'viewer': ('4857-92774b8643e123a2.js', 86518),
    'rotation': ('4857-92774b8643e123a2.js', 56374),
    'scale': ('5219-867550a6f43f7176.js', 92001),
}

def fetch(url):
    with urllib.request.urlopen(url, timeout=45) as response:
        return response.read()

def main():
    reference = ROOT / 'docs/reference'
    reference.mkdir(parents=True, exist_ok=True)
    chunks = {}
    records = []
    for name, (chunk, module_id) in SOURCES.items():
        url = f'{BASE}/_next/static/chunks/{chunk}'
        if chunk not in chunks:
            chunks[chunk] = fetch(url).decode()
        text = chunks[chunk]
        start = text.index(f'{module_id}:') + len(str(module_id)) + 1
        boundary = re.search(r'},\d+:\(', text[start:])
        end = start + boundary.start() + 1 if boundary else text.rindex('}]);')
        module = text[start:end]
        # Keep only the visual size function, excluding unrelated game rules.
        if name == 'scale':
            module = re.search(r'function eu\(e\)\{return [^}]+}', module).group()
        (reference / f'{name}.txt').write_text(module + '\n')
        records.append({'name': name, 'source': url, 'moduleId': module_id,
                        'sha256': hashlib.sha256(module.encode()).hexdigest()})
    catalogue_text = re.search(r"JSON.parse\('([^']+)'\)", (reference / 'sprites.txt').read_text()).group(1)
    catalogue = json.loads(catalogue_text)
    (ROOT / 'src/planet/catalogue.json').write_text(json.dumps(catalogue, indent=2) + '\n')
    files = [name for names in catalogue.values() for name in names]
    destination = ROOT / 'public/planets/sprites'
    destination.mkdir(parents=True, exist_ok=True)
    def download(name):
        url = f'{BASE}/planets/sprites/{name}'
        data = fetch(url)
        if not data.startswith(b'\x89PNG\r\n\x1a\n'):
            raise ValueError(f'Not a PNG: {name}')
        (destination / name).write_bytes(data)
        return {'file': name, 'source': url, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as executor:
        assets = list(executor.map(download, files))
    manifest = {'inspectedOn': '2026-11-12', 'origin': BASE, 'modules': records, 'sprites': assets}
    (ROOT / 'docs/provenance.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(f'Downloaded {len(assets)} sprites ({sum(a["bytes"] for a in assets):,} bytes) and 5 reference excerpts.')

if __name__ == '__main__':
    main()
