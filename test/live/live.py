import json
import subprocess
import tempfile
from pathlib import Path
from fixtures import ROOT, TARGETS

for name, tag, sha, _ in TARGETS:
    release = json.loads((ROOT / f"{name}.json").read_text())
    assets = [{k: a[k] for k in ("name", "digest")} for a in release["assets"]]
    plan = dict(repo=f"uinaf/{name}", tag=tag, sha=sha, assets=assets)
    for case in ("wrong-commit", "wrong-digest", "original"):
        target = dict(plan)
        if case == "wrong-commit":
            target["sha"] = "0" * 40
        if case == "wrong-digest":
            target["assets"] = [dict(assets[0], digest="sha256:"+"0"*64), *assets[1:]]
        with tempfile.TemporaryDirectory() as directory:
            (Path(directory)/"verified.json").write_text(json.dumps(target))
            result = subprocess.run([ROOT.parent/"bloodletter","inspect"], cwd=directory, stdout=subprocess.PIPE, timeout=180)
            state = json.loads(result.stdout)["state"]
            print(name, tag, case, state, flush=True)
            if (state,result.returncode) != (("complete",0) if case=="original" else ("conflict",1)):
                raise SystemExit("unexpected inspection result")
