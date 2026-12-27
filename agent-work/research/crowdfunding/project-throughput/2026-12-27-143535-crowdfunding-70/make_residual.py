"""Reproduce the native-ID residual of the frozen merged Kickstarter pitch corpus."""
import argparse
import json
from pathlib import Path
import reconcile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    _, prior = reconcile.replay(args.repo, args.checkpoint)
    with args.archive.open() as source, args.output.open("w") as residual:
        for line in source:
            key, _ = reconcile.record_identity(json.loads(line), args.archive)
            if key not in prior:
                residual.write(line)


if __name__ == "__main__":
    main()
