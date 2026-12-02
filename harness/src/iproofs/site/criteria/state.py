"""What the criteria are drawn against: the view, the names of the records' ids, and the repository
and branch a file of it is linked at. `setup` sets them; every module of the package reads them
as `S.<name>` (`from . import state as S`), as web/draw's pages read theirs."""

from collections.abc import Mapping
from typing import Any

from iproofs.site.names import Names

V: Mapping[str, Any] = {}
NAMES: Names | None = None
REPO_URL = LINK_REF = ""


def setup(view: Mapping[str, Any], names: Names) -> None:
    global V, NAMES, REPO_URL, LINK_REF  # the package's one state, set here only
    V, NAMES = view, names
    REPO_URL, LINK_REF = view["repository"], view["link_ref"]


def names() -> Names:
    """The names, once `setup` has run."""
    if NAMES is None:
        raise RuntimeError("criteria: setup has not run")
    return NAMES
