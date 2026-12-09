"""The service image leaves out research modules; main must still import without them."""

import ast
import pathlib

API = pathlib.Path(__file__).resolve().parent.parent


def _excluded() -> set[str]:
    lines = (API / ".dockerignore").read_text().splitlines()
    return {l[:-3] for l in lines if l.endswith(".py") and "/" not in l}


def test_main_never_imports_an_excluded_module():
    local = {p.stem for p in API.glob("*.py")}
    seen, todo = set(), ["main"]
    while todo:
        name = todo.pop()
        if name in seen:
            continue
        seen.add(name)
        for node in ast.walk(ast.parse((API / f"{name}.py").read_text())):
            if isinstance(node, ast.Import):
                todo += [a.name.split(".")[0] for a in node.names if a.name.split(".")[0] in local]
            elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0 and node.module.split(".")[0] in local:
                todo.append(node.module.split(".")[0])
    assert _excluded() and not seen & _excluded()
    assert (API / ".gcloudignore").read_text().count(".py") >= len(_excluded())
