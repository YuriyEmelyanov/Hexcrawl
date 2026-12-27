"""HexCrawl 2.0 draft. Read-only aggregation of normalized evidence."""
import json
import sys
from decimal import Decimal as D

CAP = {f"{b}{i:02}.{j}": D(2 if b == "D" else 5)
       for b, count in zip("ABCD", (6, 12, 6, 20))
       for i in range(1, count+1) for j in range(1, 6)}
A_WEIGHTS = (20, 20, 35, 30, 25, 20)
CAP.update({f"A{i:02}.{j}": D(w)/5 for i,w in enumerate(A_WEIGHTS,1) for j in range(1,6)})
B_WEIGHTS = (35, 20, 35, 30, 30, 25, 20, 25, 15, 25, 25, 15)
CAP.update({f"B{i:02}.{j}": D(w)/5 for i,w in enumerate(B_WEIGHTS,1) for j in range(1,6)})
CAP.update({f"E{i:02}": D(25) for i in range(1, 9)})


def unit(x):
    if isinstance(x, bool) or not isinstance(x, (int, float, D)):
        raise ValueError("Expected number")
    v = D(str(x))
    if not v.is_finite() or not 0 <= v <= 1:
        raise ValueError("Outside [0,1]")
    return v


def score(rows):
    seen = set()
    used = dict.fromkeys(CAP, D(0))
    totals = {b: dict(confirmed=D(0), unmet=D(0),
                      unknown=sum(v for k, v in CAP.items() if k.startswith(b)))
              for b in "ABCDE"}
    for r in rows:
        k, fact = r["id"], r["fact"].strip()
        w = unit(r["weight"])
        if k not in CAP or not fact or fact in seen or w <= 0 or used[k]+w > 1:
            raise ValueError(f"Unknown, duplicate or overweight: {k} {fact}")
        used[k] += w
        seen.add(fact)
        if r["value"] is None:
            continue
        if not r.get("evidence", "").strip():
            raise ValueError(f"Missing evidence for {fact}")
        v = unit(r["value"])
        a = totals[k[0]]
        a["confirmed"] += CAP[k]*w*v
        a["unmet"] += CAP[k]*w*(1-v)
        a["unknown"] -= CAP[k]*w
    totals["total"] = {key: sum(a[key] for a in totals.values())
                       for key in totals["A"]}
    return totals


def test():
    assert sum(CAP.values()) == 1000
    assert [sum(CAP[f"B{i:02}.{j}"] for j in range(1,6)) for i in range(1,13)] == list(B_WEIGHTS)
    assert sum(B_WEIGHTS) == 300
    assert [v["unknown"] for v in score([]).values()] == [150,300,150,200,200,1000]
    full = [dict(id=k, fact=k, weight=1, value=1, evidence="synthetic") for k in CAP]
    assert score(full)["total"]["confirmed"] == 1000
    assert score([r for r in full if not r["id"].startswith("D") or
                  r["id"].startswith("D01.")])["total"]["confirmed"] == 810
    row = dict(id="B09.3", fact="hero", weight=1, value=0.6, evidence="test")
    before = [row, dict(row,id="D01.3",fact="rules",weight=0.25,value=0),
              dict(row,id="A04.4",fact="retry",value=1)]
    after = [dict(r,value=v) for r,v in zip(before,[0.8,0.5,0.5])]
    assert score(after)["total"]["confirmed"]-score(before)["total"]["confirmed"] == D("-2.15")
    assert score([dict(row,value=None)]) == score([])
    part = score([dict(row,weight=0.8,value=0.75)])["B"]
    assert part == dict(confirmed=D("1.8"), unmet=D("0.6"), unknown=D("297.6"))
    for bad in ([row,dict(row,id="C02.4")], [row,dict(row,fact="extra")],
                [dict(row,evidence="")], [dict(row,value=2)], [dict(row,id="D21.1")]):
        try:
            score(bad)
        except ValueError:
            continue
        raise AssertionError(bad)
    print("OK", len(CAP), "positions, 1000 points")


if __name__ == "__main__":
    if sys.argv[1:] == ["--test"]:
        test()
    else:
        from pathlib import Path
        import subprocess
        if Path(sys.argv[1]).resolve()==Path(__file__).with_name('snapshot.json').resolve():
            subprocess.run([sys.executable,'-B',str(Path(__file__).parent/'E/measure.py'),'--check'],check=True,stdout=subprocess.PIPE)
        else:
            print('Arithmetic only. Evidence has not been verified.',file=sys.stderr)
        with open(sys.argv[1], encoding="utf-8") as f:
            data = json.load(f, parse_float=D)
        print(json.dumps(score(data["observations"]), default=lambda d: format(d, ".2f"), indent=2))
