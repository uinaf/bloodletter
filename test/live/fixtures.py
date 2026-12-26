"""Download and verify the two public test releases. No publishing commands."""
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
TARGETS = [
    ("recall", "v0.7.4", "a54eba31ccb35f6d009a358e5aa279612e0f7bff", "SHA256SUMS"),
    ("git-ship", "v0.4.1", "2b52d6d3404dc88ede6ea77768e5cfba0b181463", "checksums.txt"),
]


def gh(*args):
    return subprocess.check_output(["gh", *args], timeout=90)


def require(condition, label):
    if not condition:
        raise ValueError(label)


def collect(name, tag, sha, checksums, directory):
    repo = f"uinaf/{name}"
    release = json.loads(gh("api", f"repos/{repo}/releases/tags/{tag}"))
    require(release["immutable"] and not release["draft"] and not release["prerelease"], tag)
    ref = json.loads(gh("api", f"repos/{repo}/git/ref/tags/{tag}"))
    require(ref["object"]["type"] == "commit" and ref["object"]["sha"] == sha, "tag")
    proof = json.loads(gh("release", "verify", tag, "-R", repo, "--format", "json"))
    subjects = proof["verificationResult"]["statement"]["subject"]
    subjects.remove({"uri": f"pkg:github/{repo}@{tag}", "digest": {"sha1": sha}})
    fixture = json.loads((ROOT/f"{name}.json").read_text())
    require(fixture["tag_name"] == tag and fixture["id"] == release["id"], "release id")
    expected = {item["name"]: item["digest"] for item in fixture["assets"]}
    require(len(expected) == len(release["assets"]) == 4 and checksums in expected, "asset set")
    require(expected == {a["name"]: a["digest"] for a in release["assets"]}, "metadata")
    gh("release", "download", tag, "-R", repo, "--dir", directory)
    require(sorted(expected) == sorted(p.name for p in directory.iterdir()), "filenames")
    rows = []
    for filename, digest in expected.items():
        path = directory/filename
        actual = hashlib.sha256(path.read_bytes()).hexdigest()
        require(digest == "sha256:" + actual, filename)
        subjects.remove({"name": filename, "digest": {"sha256": actual}})
        if filename != checksums:
            rows.append(actual + "  " + filename)
            gh("attestation", "verify", path, "-R", repo, "--source-digest", sha,
               "--source-ref", "refs/heads/main", "--signer-workflow", f"{repo}/.github/workflows/release.yml")
    require(not subjects, "unexpected signed asset")
    require(sorted(rows) == sorted((directory/checksums).read_text().splitlines()), "checksum list")
    print(repo, tag, "verified")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(dir=ROOT) as scratch:
        staging = Path(scratch)/"inputs"
        for name, tag, sha, checksums in TARGETS:
            collect(name, tag, sha, checksums, staging/name)
        target = ROOT / "inputs"
        if target.exists():
            for path in staging.glob("*/*"):
                require(path.read_bytes() == (target/path.relative_to(staging)).read_bytes(), path.name)
        else:
            staging.rename(target)
