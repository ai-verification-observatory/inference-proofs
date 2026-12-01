"""Record strings reach the pages escaped, a record's link address is http(s), relative or a
fragment, and the local preview never redirects to another host or serves a file outside web/
(docs/spec/06-security.md)."""

import http.client
import runpy
import threading
from collections.abc import Iterator
from http.server import ThreadingHTTPServer
from pathlib import Path
from typing import Any

import pytest

WEB = Path(__file__).resolve().parent


def precision(basis: str, source: str | None) -> dict[str, Any]:
    return {"precision": {"record": "workloads/x.json", "proved": "copy", "proved_words": "",
                          "bits": 8, "bits_basis": basis, "bits_covers": "all",
                          "bits_source": source}}  # fmt: skip


def test_bits_basis_is_escaped_with_or_without_a_source(board_site: Any) -> None:
    proved_html = board_site.build.draw.pages.proved_html
    bad = "<img src=x onerror=alert(1)>"
    for source in (None, "https://example.org/p"):
        out = proved_html(precision(bad, source))
        assert "<img" not in out, source
        assert "&lt;img" in out, source


@pytest.mark.parametrize(
    "url",
    [
        "javascript:alert(1)",
        "JavaScript:alert(1)",
        "java\tscript:alert(1)",
        " javascript:alert(1)",
        "data:text/html,<b>x</b>",
        "vbscript:x",
    ],
)
def test_a_link_from_the_records_with_another_scheme_stops_the_build(
    board_site: Any, url: str
) -> None:
    with pytest.raises(ValueError, match="not http"):
        board_site.build.draw.words.safe_href(url)
    with pytest.raises(ValueError, match="not http"):
        board_site.build.draw.pages.proved_html(precision("measured", url))


def test_http_relative_and_fragment_links_pass(board_site: Any) -> None:
    safe_href = board_site.build.draw.words.safe_href
    for url in ("https://example.org/a?b=c#d", "http://example.org", "/sash#ck-run", "#x", "a/b"):
        assert safe_href(url) == url


def test_a_url_in_style_cannot_close_it(board_site: Any) -> None:
    css_url = board_site.build.draw.words.css_url
    assert css_url("/members/a.svg?v=0123abcd") == "/members/a.svg?v=0123abcd"
    out = css_url("/a.svg)</style><script>alert(1)</script>")
    assert ")" not in out
    assert "<" not in out


@pytest.fixture
def preview(tmp_path: Path) -> Iterator[tuple[str, int]]:
    """serve.py's handler on a free port, over a folder that holds a page, the 404 page and a
    link to a file outside the folder."""
    site, outside = tmp_path / "web", tmp_path / "secret.html"
    site.mkdir()
    outside.write_text("secret")
    (site / "404.html").write_text("not found")
    (site / "sash.html").write_text("sash")
    (site / "escape.html").symlink_to(outside)
    serve = runpy.run_path(str(WEB / "serve.py"))
    serve["served"].__globals__["HERE"] = site.resolve()
    server = ThreadingHTTPServer(
        ("127.0.0.1", 0), lambda *a: serve["Handler"](*a, directory=str(site))
    )
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield str(server.server_address[0]), int(server.server_address[1])
    finally:
        server.shutdown()
        server.server_close()


def get(where: tuple[str, int], path: str) -> http.client.HTTPResponse:
    conn = http.client.HTTPConnection(*where, timeout=5)
    conn.request("GET", path)
    return conn.getresponse()


def test_preview_never_redirects_to_another_host(preview: tuple[str, int]) -> None:
    # Python's own handler folds a leading "//" to "/"; a "/\\" a browser reads as "//"
    for path in ("//example.com/", "//example.com/x.html", "/\\example.com/", "/\\example.com"):
        location = get(preview, path).getheader("Location") or ""
        assert not location.startswith(("//", "/\\")), (path, location)
    assert get(preview, "/sash/").getheader("Location") == "/sash"


def test_preview_does_not_follow_a_link_out_of_web(preview: tuple[str, int]) -> None:
    assert get(preview, "/sash").status == 200
    r = get(preview, "/escape")
    assert r.status == 404
    assert b"secret" not in r.read()
