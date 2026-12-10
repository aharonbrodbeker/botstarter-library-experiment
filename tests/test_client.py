import json
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from oss_library import QuoteClient
from oss_library.client import QuoteError


class QuietHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        return


class QuoteHandler(QuietHandler):
    def do_GET(self) -> None:
        body = json.dumps({"text": "Stay curious."}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class ErrorHandler(QuietHandler):
    def do_GET(self) -> None:
        self.send_response(500)
        self.end_headers()


class ReusableServer(ThreadingHTTPServer):
    allow_reuse_address = True


def serve(handler: type[BaseHTTPRequestHandler]) -> tuple[ReusableServer, threading.Thread]:
    server = ReusableServer(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, thread


class QuoteClientTest(unittest.TestCase):
    def test_fetch_quote(self) -> None:
        server, thread = serve(QuoteHandler)
        try:
            port = server.server_address[1]
            client = QuoteClient(f"http://127.0.0.1:{port}")
            self.assertEqual(client.fetch_quote(), "Stay curious.")
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)

    def test_http_error_raises(self) -> None:
        server, thread = serve(ErrorHandler)
        try:
            port = server.server_address[1]
            client = QuoteClient(f"http://127.0.0.1:{port}", timeout=1)
            with self.assertRaises(QuoteError):
                client.fetch_quote()
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
