"""Verify exact dist bytes after GitHub's Pages packaging; never extract the tar."""
import hashlib
import json
import pathlib
import sys
import tarfile


def verify(archive, manifest):
    expected = {entry['path']: (entry['size'], entry['sha256']) for entry in manifest['files']}
    if len(expected) != len(manifest['files']):
        raise ValueError('Duplicate manifest path')
    actual = {}
    with tarfile.open(archive, 'r:*') as payload:
        for entry in payload:
            name = entry.name.removeprefix('./')
            if entry.isdir() and name in ('', '.'):
                continue
            parts = name.split('/')
            if not name or any(part in ('', '.', '..', '.git', '.github') for part in parts) or '\\' in name:
                raise ValueError('Unsafe Pages path: ' + name)
            if entry.isdir():
                continue
            if not entry.isfile() or name in actual or name not in expected:
                raise ValueError('Unexpected, duplicate or linked Pages entry: ' + name)
            if entry.size != expected[name][0]:
                raise ValueError('Wrong Pages size: ' + name)
            digest = hashlib.sha256()
            with payload.extractfile(entry) as stream:
                while chunk := stream.read(1024 * 1024):
                    digest.update(chunk)
            actual[name] = (entry.size, digest.hexdigest())
    if actual != expected:
        raise ValueError('Pages tar does not exactly match approved manifest')
    return len(actual)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('usage: verify-pages-tar.py <artifact.tar> <manifest.json>')
    manifest = json.loads(pathlib.Path(sys.argv[2]).read_text(encoding='utf-8'))
    print(f'Pages payload verified: {verify(sys.argv[1], manifest)} exact files')
