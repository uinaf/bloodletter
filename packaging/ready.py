import json
import os
import subprocess


def get(path: str) -> dict:
    return json.loads(subprocess.check_output([
        "gh", "api", f"repos/{os.environ['GITHUB_REPOSITORY']}/{path}",
    ], timeout=30))


if get("git/ref/heads/main")["object"]["sha"] != os.environ["GITHUB_SHA"]:
    raise SystemExit("main moved; leave publication to the next run")
tags = subprocess.check_output(["git", "tag", "--sort=-version:refname", "--list", "v*"], text=True).splitlines()
if tags:
    tag = tags[0]
    release = get(f"releases/tags/{tag}")
    if release["draft"] or not release["immutable"]:
        raise SystemExit(f"Reconcile {tag} before publishing")
