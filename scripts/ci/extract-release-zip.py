"""Extract only regular files in an immutable HexCrawl Actions artifact."""
import pathlib
import shutil
import stat
import sys
import zipfile

MAX_BYTES = 950_000_000
MAX_FILES = 25_000


def extract(archive, target):
    target = pathlib.Path(target)
    with zipfile.ZipFile(archive) as source:
        entries = source.infolist()
        if len(entries) > MAX_FILES or sum(x.file_size for x in entries) > MAX_BYTES:
            raise ValueError("Artifact exceeds release extraction limits")
        seen, files, directories = set(), [], []
        for record in entries:
            raw = record.orig_filename
            name = raw[:-1] if record.is_dir() else raw
            parts = name.split("/")
            if (not name or any(part in {"", ".", ".."} for part in parts)
                    or any(ord(char) < 32 or char in "\\:" for char in raw)):
                raise ValueError("Unsafe ZIP path")
            if name in seen:
                raise ValueError("Duplicate ZIP path")
            seen.add(name)
            mode = stat.S_IFMT(record.external_attr >> 16)
            if record.is_dir():
                if parts[0] != "dist" or mode not in {0, stat.S_IFDIR} or record.file_size:
                    raise ValueError("Unexpected ZIP directory")
                directories.append(name)
            else:
                if mode not in {0, stat.S_IFREG}:
                    raise ValueError("ZIP contains a non-regular file")
                if name == "manifest.json":
                    if record.file_size > 4_000_000:
                        raise ValueError("Release manifest is too large")
                elif len(parts) < 2 or parts[0] != "dist":
                    raise ValueError("Unexpected ZIP file outside dist")
                files.append((name, record))
        file_names = {name for name, _ in files}
        if "manifest.json" not in file_names or "dist/index.html" not in file_names or "dist/vtt-play.html" not in file_names:
            raise ValueError("Incomplete release bundle")
        prefixes = {str(parent) for name in file_names for parent in pathlib.PurePosixPath(name).parents}
        if file_names & prefixes or any(folder not in prefixes for folder in directories):
            raise ValueError("Invalid directory structure in release bundle")
        target.mkdir(mode=0o700, parents=False, exist_ok=False)
        for name, record in files:
            path = target / name
            path.parent.mkdir(parents=True, exist_ok=True)
            with source.open(record) as incoming, path.open("xb") as outgoing:
                shutil.copyfileobj(incoming, outgoing, length=1024 * 1024)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: extract-release-zip.py <archive> <new-directory>")
    try:
        extract(sys.argv[1], sys.argv[2])
    except (OSError, ValueError, zipfile.BadZipFile) as error:
        sys.exit(f"Release ZIP rejected: {error}")
