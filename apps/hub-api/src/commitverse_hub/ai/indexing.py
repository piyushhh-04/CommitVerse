"""Permission-bound repository text indexing foundation."""

from __future__ import annotations

import ast
from pathlib import Path

from commitverse_core.commits import read_commit
from commitverse_core.objects.store import read_object_bounded
from commitverse_core.refs import resolve_head
from commitverse_core.repository import Repository
from commitverse_core.trees import read_tree

_TEXT_SUFFIXES = {".py", ".js", ".ts", ".tsx", ".jsx", ".json", ".yaml", ".yml", ".md"}
_IGNORED_PARTS = {"node_modules", ".git", "dist", "build", "__pycache__", ".venv", "venv"}


def index_repository_text(root: Path) -> dict[str, str]:
    result: dict[str, str] = {}
    if not root.is_dir():
        return result
    for path in sorted(root.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in _TEXT_SUFFIXES:
            continue
        if any(part in _IGNORED_PARTS for part in path.relative_to(root).parts):
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        result[path.relative_to(root).as_posix()] = text
    return result


def extract_python_symbols(root: Path) -> dict[str, list[str]]:
    symbols: dict[str, list[str]] = {}
    for path, text in index_repository_text(root).items():
        if not path.endswith(".py"):
            continue
        try:
            tree = ast.parse(text)
        except SyntaxError:
            continue
        names: list[str] = []
        for node in ast.walk(tree):
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                names.append(node.name)
        symbols[path] = sorted(set(names))
    return symbols


def index_bare_repository(repository: Repository) -> dict[str, str]:
    commit_id = resolve_head(repository)
    if commit_id is None:
        return {}
    commit = read_commit(repository.objects_dir, commit_id)
    result: dict[str, str] = {}

    entries = total_bytes = 0

    def visit(tree_id: str, prefix: str) -> None:
        nonlocal entries, total_bytes
        if prefix.count("/") >= 64:
            raise ValueError("Repository nesting limit exceeded.")
        for entry in read_tree(repository.objects_dir, tree_id):
            entries += 1
            if entries > 5000:
                raise ValueError("Repository entry limit exceeded.")
            name = entry.name.decode("utf-8", errors="replace")
            path = f"{prefix}{name}"
            if entry.mode == "40000":
                visit(entry.object_id, f"{path}/")
                continue
            if Path(path).suffix.lower() not in _TEXT_SUFFIXES:
                continue
            if any(part in _IGNORED_PARTS for part in Path(path).parts):
                continue
            try:
                object_type, payload, _ = read_object_bounded(
                    repository.objects_dir, entry.object_id,
                    max_compressed_size=2**21, max_decompressed_size=2**21,
                )
            except (OSError, ValueError):
                continue
            total_bytes += len(payload)
            if total_bytes > 8 * 1024**2:
                raise ValueError("Repository index size limit exceeded.")
            if object_type != "blob":
                continue
            try:
                result[path] = payload.decode("utf-8")
            except UnicodeDecodeError:
                continue

    visit(commit.tree_id, "")
    return result
