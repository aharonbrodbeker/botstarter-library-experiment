# oss-library

A small Python client for an HTTP quote service.

```python
from oss_library import QuoteClient

quote = QuoteClient("http://127.0.0.1:8081").fetch_quote()
```

## Run locally

```sh
docker compose up
```

Compose builds the image on the first run and starts the sample with a mock of the quote service named in `.env.example`. The sample writes JSON logs to stdout. After it is healthy, open `http://127.0.0.1:8080/health`.

## License

MIT. See [LICENSE](LICENSE). Contributions certify the [Developer Certificate of Origin 1.1](DCO). See [CONTRIBUTING.md](CONTRIBUTING.md).
