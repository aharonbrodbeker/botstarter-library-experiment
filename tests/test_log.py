import io
import json
import sys
import unittest
from contextlib import redirect_stdout
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from oss_library.log import log_json


class LogJsonTest(unittest.TestCase):
    def test_writes_one_json_object_to_stdout(self) -> None:
        buffer = io.StringIO()
        with redirect_stdout(buffer):
            log_json("info", "quote_fetched", quote="Stay curious.")
        line = buffer.getvalue().strip()
        record = json.loads(line)
        self.assertEqual(record["level"], "info")
        self.assertEqual(record["message"], "quote_fetched")
        self.assertEqual(record["quote"], "Stay curious.")
        self.assertIn("time", record)


if __name__ == "__main__":
    unittest.main()
