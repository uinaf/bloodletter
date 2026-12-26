import json
import subprocess
import tempfile
from pathlib import Path
from fixtures import ROOT

for name, run, sha in [
    ("recall", 51954156168, "8862753025194370803641c6f0ca4cffed45a869"),
    ("git-ship", 51954156644, "adaf64dcbb7a6edbc53088cba355335434783ca7"),
    ("recall", 51427965740, "59cdf9add1156b2981e504cccaf247dee12c6086"),
    ("git-ship", 51386015277, "176c5dd9bc54fe9ba3e663d25dd715d7a14aa104"),
]:
    fixture = json.loads((ROOT / f"{name}.json").read_text())
    assets = [{k: a[k] for k in ("name", "digest")} for a in fixture["assets"]]
    with tempfile.TemporaryDirectory() as cwd:
        plan = dict(repo=f"uinaf/{name}", sha=sha, tag=fixture["tag_name"], assets=assets)
        (Path(cwd) / "verified.json").write_text(json.dumps(plan))
        result = subprocess.run([ROOT.parent / "bloodletter", "history", str(run), "2"],
                                cwd=cwd, stdout=subprocess.PIPE, timeout=60)
        status = json.loads(result.stdout)["state"]
        print(name, run, status)
        if status != "reconcile":
            raise SystemExit("unexpected historical decision")
