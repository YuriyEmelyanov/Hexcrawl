"""Advance only the current crowdfunding research projections."""
from copy import deepcopy
from datetime import datetime
from zoneinfo import ZoneInfo
import json
from pathlib import Path
import re
import sys

remote, local = map(Path, sys.argv[1:3])
directory, prior, result_sha = sys.argv[3:6]
latest_only = len(sys.argv)>6
def read(p): return json.loads(p.read_text())
def write(p,x): p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+"\n")
summary=read(local/"summary.json")
t=summary["project_throughput"]
path=directory+"/summary.json"
report=directory+"/report.md"
status="awaiting_70_percent_and_v8"
msg="Продолжить разбор по сохранённой точке. Пересчитать четыре рейтинга v8 после подтверждения 70% известных запусков."
def number(x): return f"{x:,}".replace(",","\u202f")
def percent(n,k):
    whole,frac=divmod(n*10**7//k,100000)
    return f"{whole},{frac:05d}"
if not latest_only:
    f=remote/"agent-work/research/state.json"
    d=read(f); c=d["crowdfunding_project_throughput"]
    if c["summary_ref"]!=prior: raise ValueError(f"Unexpected current state pointer: {c['summary_ref']}")
    c.update(deepcopy(t))
    c.update(summary_ref=path,report_ref=report,last_run_ref=path,last_run_result_ref=report,
             run_id=summary["run_id"],platform_coverage=summary["platform_coverage"],
             other_eight=summary["other_eight"],next=summary["next"],target_result_status=status)
    write(f,d)
    f=remote/"agent-work/research/README.md"
    d=f.read_text()
    n,k=t["reviewed_unique"],t["known_unique"]
    instant=datetime.fromisoformat(summary["recorded_at"])
    date=instant.astimezone(ZoneInfo("Europe/Moscow")).strftime("%d.%m.%Y")
    removed=summary["hourly_launch_delta"].get("duplicate_counts_removed_from_prior_checkpoints",0)
    adjustment=f" Сверка сняла {number(removed)} повторных начислений." if removed else ""
    line=(f"**Спринт до 70% · {date}.** Разобрано {number(n)} из {number(k)} известных запусков "
          f"({percent(n,k)}%), +{number(summary['hourly_launch_delta'].get('unique_new_decisions',summary['hourly_launch_delta']['reviewed_added']))} за запуск."
          f"{adjustment} До порога осталось {number(t['target_remaining'])}. "
          f"[Контрольная точка]({path.removeprefix('agent-work/research/')}), [отчёт]({report.removeprefix('agent-work/research/')}).")
    d,count=re.subn(r"^\*\*Спринт до 70%[^\n]*",lambda _:line,d,count=1,flags=re.M)
    if count!=1: raise ValueError("Research sprint banner missing")
    f.write_text(d)
f=remote/"agent-work/latest.json"
d=read(f)
c=d["research_agent"]["completion"]["crowdfunding"]
if c["checkpoint_ref"]!=prior: raise ValueError(f"Unexpected latest pointer: {c['checkpoint_ref']}")
c.update(checkpoint_ref=path,last_result_ref=report,source_checkpoint_ref=path,project_throughput=t,
         coverage_status="incomplete",result_status=status,next=msg)
write(f,d)
