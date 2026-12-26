#!/usr/bin/python3
import os
from pathlib import Path
import sys
from urllib.parse import urlsplit

args = sys.argv[1:]
assert os.environ["GH_TOKEN"] == "fixture"
if Path(sys.argv[0]).name == "gh":
    if args[:2] == ["attestation", "verify"]:
        assert args[2].startswith("input/") and args[2].endswith(".tar.gz")
        assert args[3:] == ["-R", "uinaf/recall", "--source-digest", os.environ["GITHUB_SHA"],
                            "--source-ref", "refs/heads/main", "--signer-workflow",
                            "uinaf/recall/.github/workflows/release.yml"]
        sys.exit(0)
    assert args[:-1] == ["api", "--hostname", "github.com", "--method", "GET"]
    path = "/" + args[-1]
    args = ["--disable", "--silent", "--show-error", "--fail"]
else:
    url = urlsplit(args.pop())
    assert url.scheme == "https"
    upload = url.path.endswith("/assets") and url.query.startswith("name=")
    assert url.netloc == ("uploads.github.com" if upload else "api.github.com")
    assert args[args.index("--variable")+1] == "%GH_TOKEN"
    assert args[args.index("--expand-header")+1] == "Authorization: Bearer {{GH_TOKEN}}"
    assert "--retry" not in args and "--location-trusted" not in args
    args[args.index("--proto")+1] = "=http"
    path = url.path + ("?" + url.query if url.query else "")
os.execv("/usr/bin/curl", ["curl", *args, "--unix-socket", "github.sock", "http://localhost" + path])
