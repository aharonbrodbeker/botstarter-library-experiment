"""Mock of the external quote service declared as QUOTE_API_URL."""

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from oss_library.log import log_json

QUOTE_TEXT = "Stay curious."


def main() -> None:
    host = os.environ.get("MOCK_HOST", "0.0.0.0")
    port = int(os.environ.get("MOCK_PORT", "8081"))

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            path = self.path.split("?", 1)[0]
            if path == "/health":
                body = b'{"status":"ok"}'
            elif path == "/quote":
                body = json.dumps({"text": QUOTE_TEXT}).encode()
            else:
                self.send_response(404)
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, format: str, *args: object) -> None:
            return

    server = ThreadingHTTPServer((host, port), Handler)
    log_json("info", "mock_listening", host=host, port=port)
    server.serve_forever()


if __name__ == "__main__":
    main()
