"""Fetch a quote from an HTTP service."""

import json
import urllib.request


class QuoteError(Exception):
    """The quote service did not return a usable quote."""


class QuoteClient:
    def __init__(self, base_url: str, timeout: float = 5.0) -> None:
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout

    def fetch_quote(self) -> str:
        request = urllib.request.Request(
            f"{self.base_url}/quote",
            headers={"Accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:
                payload = json.loads(response.read().decode())
        except (OSError, json.JSONDecodeError) as error:
            raise QuoteError(str(error)) from error
        if not isinstance(payload, dict):
            raise QuoteError("quote response has no text")
        text = payload.get("text")
        if not isinstance(text, str) or not text:
            raise QuoteError("quote response has no text")
        return text
