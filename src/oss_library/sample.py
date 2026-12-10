"""Local sample: fetch one quote and serve a health check."""

import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from oss_library.client import QuoteClient, QuoteError
from oss_library.log import log_json


def main() -> None:
    base_url = os.environ.get("QUOTE_API_URL", "http://mock-quote-api:8081")
    level = os.environ.get("LOG_LEVEL", "info")
    host = os.environ.get("SAMPLE_HOST", "0.0.0.0")
    port = int(os.environ.get("SAMPLE_PORT", "8080"))
    client = QuoteClient(base_url)

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            if self.path.split("?", 1)[0] != "/health":
                self.send_response(404)
                self.end_headers()
                return
            body = b'{"status":"ok"}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, format: str, *args: object) -> None:
            return

    try:
        quote = client.fetch_quote()
    except QuoteError as error:
        log_json("error", "quote_fetch_failed", error=str(error))
    else:
        log_json(level, "quote_fetched", quote=quote)

    server = ThreadingHTTPServer((host, port), Handler)
    log_json(level, "sample_listening", host=host, port=port)
    server.serve_forever()


if __name__ == "__main__":
    main()
