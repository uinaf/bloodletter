import hashlib
import json
import os
from pathlib import Path
import platform
import re
import subprocess
import sys
import tarfile
import tempfile


def archive(version: str, arch: str) -> str:
    return f"bloodletter-{version}-linux-{arch}.tar.gz"


def pack(version: str, output: Path) -> None:
    arch = {"x86_64": "x64", "aarch64": "arm64"}[platform.machine()]
    if platform.system() != "Linux":
        raise ValueError("Release builds require Linux")
    output.mkdir()
    path = output / archive(version, arch)
    with tarfile.open(path, "w:gz") as bundle:
        bundle.add("bloodletter")
    with tempfile.TemporaryDirectory() as tmp, tarfile.open(path) as bundle:
        if bundle.getnames() != ["bloodletter"] or not bundle.getmember("bloodletter").isreg():
            raise ValueError("Expected one executable")
        bundle.extractall(tmp, filter="data")
        binary = Path(tmp) / "bloodletter"
        if binary.read_bytes() != Path("bloodletter").read_bytes():
            raise ValueError("Changed binary")
        (Path(tmp) / "verified.json").write_text(json.dumps({
            "repo": "invalid", "sha": "", "tag": "", "assets": [],
        }))
        result = subprocess.run([binary, "inspect"], cwd=tmp, capture_output=True, timeout=10)
        if result.returncode != 1 or json.loads(result.stdout) != {"state": "conflict"}:
            raise ValueError("Packaged inspector accepted an invalid plan")


def collect(version: str, output: Path) -> None:
    names = [archive(version, arch) for arch in ("arm64", "x64")]
    if sorted(p.name for p in output.iterdir()) != names:
        raise ValueError("Unexpected release payload")
    hashes = {name: hashlib.sha256((output / name).read_bytes()).hexdigest() for name in names}
    checksums = "".join(f"{digest}  {name}\n" for name, digest in hashes.items()).encode()
    (output / "SHA256SUMS").write_bytes(checksums)
    hashes["SHA256SUMS"] = hashlib.sha256(checksums).hexdigest()
    Path("verified.json").write_text(json.dumps({
        "repo": os.environ["GITHUB_REPOSITORY"], "sha": os.environ["GITHUB_SHA"],
        "tag": f"v{version}", "assets": [{"name": k, "digest": f"sha256:{v}"} for k, v in hashes.items()],
    }))


if __name__ == "__main__":
    version = os.environ["VERSION"]
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("Invalid version")
    {"pack": pack, "collect": collect}[sys.argv[1]](version, Path("dist"))
