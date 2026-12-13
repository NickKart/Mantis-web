"""Static server that mimics prod nginx: .mjs served as application/octet-stream.
Usage: python3 tests/nginx-mime-check.py [dist_dir] [port]
Playwright opens A (/) and B (/b/), starts the built detector worker and waits for 'ready'.
"""
import functools
import http.server
import json
import sys
import threading

from playwright.sync_api import sync_playwright

DIST = sys.argv[1] if len(sys.argv) > 1 else "dist"
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 5199


class Handler(http.server.SimpleHTTPRequestHandler):
    def guess_type(self, path):
        if path.endswith(".mjs"):
            return "application/octet-stream"   # как nginx без строки mjs в mime.types
        return super().guess_type(path)

    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        super().end_headers()

    def log_message(self, *args):
        pass


def probe(page, worker_path, model_path):
    return page.evaluate(
        """async ([workerPath, modelPath]) => {
            const w = new Worker(workerPath, { type: 'module' });
            const out = await new Promise((resolve) => {
                const t = setTimeout(() => resolve({ status: 'timeout' }), 120000);
                w.onmessage = (e) => {
                    if (e.data.type === 'ready') { clearTimeout(t); resolve({ status: 'ready', backend: e.data.backend }); }
                    if (e.data.type === 'error') { clearTimeout(t); resolve({ status: 'error', message: e.data.message }); }
                };
                w.onerror = (e) => { clearTimeout(t); resolve({ status: 'worker-error', message: e.message }); };
                w.postMessage({ type: 'init', modelUrl: new URL(modelPath, location.href).href, preferGpu: false, threads: 1 });
            });
            w.terminate();
            return out;
        }""",
        [worker_path, model_path],
    )


def main():
    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", PORT), functools.partial(Handler, directory=DIST)
    )
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/"
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        for path, worker, model in [("", "/assets/", "/models/"), ("b/", "/b/assets/", "/b/models/")]:
            page = browser.new_page()
            page.goto(base + path, wait_until="domcontentloaded")
            # имя воркера лежит в собранном JS
            import glob, re
            name = None
            for f in glob.glob(f"{DIST}/{path}assets/*.js"):
                m = re.search(r"detector\.worker-([\w-]+)\.js", open(f, encoding="utf8").read())
                if m:
                    name = m.group(1)
                    break
            assert name, f"не нашёл имя воркера для {path or '/'}"
            result = probe(page, f"{worker}detector.worker-{name}.js", f"{model}yolo11n-pose.onnx")
            print(("A" if not path else "B"), "->", json.dumps(result, ensure_ascii=False))
            assert result["status"] == "ready", result
            page.close()
        browser.close()
    server.shutdown()
    print("нейросеть стартует при octet-stream для .mjs — MIME-проблема обойдена")


if __name__ == "__main__":
    main()
