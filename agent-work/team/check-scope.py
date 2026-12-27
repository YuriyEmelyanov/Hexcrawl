"""Validate original scope, evidence and independent sign-off. Python 3."""
import json, sys

def source_rows(task, shared, ids):
    rows = {}
    for item in [task, *task.get("scope_items", [])]:
        prefix = item.get("source_task_id") or item["task_id"]
        for field in ("requirements", "acceptance_outline"):
            for i, text in enumerate(item.get(field, []), 1):
                key = f"{prefix}/{field}/{i}"
                if key in rows or not text:
                    raise ValueError(key)
                rows[key] = text
    for i, text in enumerate(shared, 1):
        rows[f"shared/{i}"] = text
    for key in ids:
        if key in rows:
            raise ValueError(key)
        rows[key] = key
    if not rows:
        raise ValueError("empty scope")
    return rows

def check(task, shared, ids, report, version, phase):
    def require(ok, name):
        if not ok:
            raise ValueError(name)
    def filled(value):
        return isinstance(value, str) and value.strip() not in ("", "-", "TODO", "TBD")
    require(phase in ("plan","implementation","technical","product","stand"), "phase")
    require(report.get("task_id") == task["task_id"], "task")
    expected = source_rows(task, shared, ids)
    rows = report["rows"]
    require(set(rows) == set(expected), sorted(set(rows) ^ set(expected)))
    if phase != "plan":
        require(len(version)==3 and all(len(v)==40 and all(c in '0123456789abcdef' for c in v) for v in version), "SHA")
        require(report.get("version") == version, "version")
    for key, text in expected.items():
        row = rows[key]
        require(row.get("source") == text and filled(row.get("test")), key)
        if phase == "plan":
            continue
        require(row.get("status") in ("implemented","existing","excluded_by_owner"), key)
        if row["status"]=="excluded_by_owner":
            require(filled(row.get("owner_decision_ref")), key)
        for field in ("location","observed","evidence_ref"):
            require(filled(row.get(field)), (key,field))
        if phase not in ("plan","implementation"):
            require(row.get("technical")=="pass" and filled(row.get("technical_ref")), key)
        if phase in ("product","stand") and task.get("product_cycle",{}).get("category") in ("interface","product"):
            require(row.get("product")=="pass" and filled(row.get("product_ref")), key)
    return len(rows)

if __name__ == "__main__":
    # Frozen original backlog, owner decision, acceptance manifest, report, phase, head base tree
    backlog, decision, manifest, report = [json.load(open(p,encoding="utf-8")) for p in sys.argv[1:5]]
    task = next(t for t in backlog["tasks"] if t["task_id"]==report["task_id"])
    if task.get("shared_acceptance_ref") and not decision.get("shared_acceptance"):
        sys.exit("missing shared acceptance")
    if task.get("acceptance_ref") and not manifest.get("required_ids"):
        sys.exit("missing acceptance manifest")
    print(check(task,decision.get("shared_acceptance",[]),manifest.get("required_ids",[]),report,sys.argv[6:],sys.argv[5]),"rows OK")
