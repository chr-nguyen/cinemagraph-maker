"""Serve only the editor and its optional local SegFormer assets."""
import argparse
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import copyfileobj
from urllib.request import urlopen
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
CACHE = Path.home() / '.cache' / 'cinemagraph' / '3.7.2'
PACKAGE = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/'
MODEL = 'Xenova/segformer-b0-finetuned-ade-512-512'
WEIGHTS = ('config.json', 'preprocessor_config.json', 'onnx/model_quantized.onnx')
RUNTIME = ('transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs',
           'ort-wasm-simd-threaded.jsep.wasm', 'ort-wasm-simd-threaded.mjs',
           'ort-wasm-simd-threaded.wasm')
FILES = {'/': ROOT / 'index.html', '/index.html': ROOT / 'index.html'}
for name in RUNTIME:
    FILES['/runtime/' + name] = CACHE / 'runtime' / name
for name in WEIGHTS:
    FILES[f'/models/{MODEL}/{name}'] = CACHE / 'models' / MODEL / name


def download(url, path):
    if path.is_file() and path.stat().st_size:
        return
    print('Installing', path.name, flush=True)
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + '.part')
    with urlopen(url, timeout=120) as response, temp.open('wb') as out:
        copyfileobj(response, out)
        length = response.headers.get('Content-Length')
        if not out.tell() or (length and int(length) != out.tell()):
            raise OSError(f'Incomplete download of {path.name}')
    temp.replace(path)


def install():
    with urlopen(PACKAGE + 'package.json', timeout=30) as response:
        version = json.load(response)['dependencies']['onnxruntime-web'].lstrip('^~')
    for name in RUNTIME:
        base = PACKAGE if name.startswith('transformers') else f'https://cdn.jsdelivr.net/npm/onnxruntime-web@{version}/'
        download(base + 'dist/' + name, FILES['/runtime/' + name])
    for name in WEIGHTS:
        download(f'https://huggingface.co/{MODEL}/resolve/main/{name}', FILES[f'/models/{MODEL}/{name}'])


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {'.wasm': 'application/wasm', '.mjs': 'text/javascript', '.js': 'text/javascript'}

    def translate_path(self, path):
        return str(FILES[urlsplit(path).path])

    def send_head(self):
        if self.headers.get('Host') not in ('127.0.0.1:8765', 'localhost:8765'):
            self.send_error(403)
            return
        path = FILES.get(urlsplit(self.path).path)
        if not path or not path.is_file():
            self.send_error(404)
            return
        return super().send_head()

    def end_headers(self):
        self.send_header('Content-Security-Policy', "default-src 'self'; connect-src 'self' blob:; img-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'unsafe-inline'; worker-src 'self' blob:")
        super().end_headers()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--install', action='store_true', help='Download missing runtime and model files once')
    if parser.parse_args().install:
        try:
            install()
        except OSError as error:
            raise SystemExit(f'Installation failed. Retry with --install when online. {error}')
    with ThreadingHTTPServer(('127.0.0.1', 8765), Handler) as server:
        print('Open http://127.0.0.1:8765/ in your browser. Ctrl+C stops the editor.', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
