"""One JSON object per line on stdout."""

import json
import sys
from datetime import datetime, timezone


def log_json(level: str, message: str, **fields: object) -> None:
    record = {
        "time": datetime.now(timezone.utc).isoformat(),
        "level": level,
        "message": message,
        **fields,
    }
    sys.stdout.write(json.dumps(record, separators=(",", ":")) + "\n")
    sys.stdout.flush()
