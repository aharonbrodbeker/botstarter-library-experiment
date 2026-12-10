"""Container health check. Reads HEALTH_URL and exits 0 only on HTTP 200."""

import os
import sys
import urllib.request


def main() -> None:
    url = os.environ.get("HEALTH_URL")
    if not url:
        sys.exit(1)
    try:
        with urllib.request.urlopen(url, timeout=2) as response:
            if response.status != 200:
                sys.exit(1)
    except OSError:
        sys.exit(1)


if __name__ == "__main__":
    main()
