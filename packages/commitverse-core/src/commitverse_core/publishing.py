"""Single-file, optimistic edits for bare repositories."""

from commitverse_core.commits import Commit, CommitIdentity, read_commit, write_commit
from commitverse_core.objects.store import write_object
from commitverse_core.refs import branch_ref_name, compare_and_swap_ref
from commitverse_core.repository import Repository
from commitverse_core.trees import TreeEntry, read_tree, serialize_tree


def commit_readme(repository: Repository, branch: str, expected: str | None,
                  content: str, identity: CommitIdentity) -> str:
    """Preserve every other root entry. Reject stale edits and non-files."""
    ref = branch_ref_name(branch)
    if not repository.bare:
        raise ValueError("bare repository required")
    objects = repository.objects_dir
    entries = {}
    if expected:
        parent = read_commit(objects, expected)
        entries = {entry.name: entry for entry in read_tree(objects, parent.tree_id)}
    name = b"README.md"
    previous = entries.get(name)
    if previous and previous.mode not in {"100644", "100755"}:
        raise ValueError("README.md is not a regular file")
    blob = write_object(objects, "blob", content.encode())
    if previous and previous.object_id == blob:
        raise ValueError("README.md is unchanged")
    entries[name] = TreeEntry(previous.mode if previous else "100644", name, blob)
    tree = write_object(objects, "tree", serialize_tree(entries.values()))
    commit = Commit(tree, (expected,) if expected else (), identity, identity,
                    b"Update README.md\n" if previous else b"Add README.md\n")
    target = write_commit(objects, commit)
    compare_and_swap_ref(repository, ref, expected, target)
    return target
