"""Continue disjoint archived creator-story queues with exact native-ID checkpoints."""
from collections import Counter, deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
import gzip
import json
import os
import sys
import time

root = Path(__file__).parent
before = root.parent / 'hx1920'
sys.path.insert(0,str(before))
from recent_worker import one
modes = {'recent_warc':'recent','extra_warc':'extra','early_warc':'earlytail','early_markup_recovery':'replay'}

def load_plan(slot, files):
    name = modes[slot]
    with gzip.open(before / (name+'-plan.json.gz'),'rt') as stream:
        plan=json.load(stream)['jobs']
    with gzip.open(before / (name+'-meta.json.gz'),'rt') as stream:
        facts={int(k):v for k,v in json.load(stream).items()}
    universe={j[0] for j in plan}
    assert len(universe)==len(plan) and universe<=facts.keys()
    done=set()
    for file in files:
        p=before/file
        if not p.exists():
            p=before.parent/'hx1725'/file.replace('.json.gz','.json')
        if not p.exists(): raise FileNotFoundError(file)
        with (gzip.open(p,'rt') if p.suffix=='.gz' else p.open()) as f:
            done.update(row['native_id'] for row in json.load(f))
    jobs=deque(j for j in plan if j[0] not in done)
    return jobs, facts, universe, done

def main():
    parallel=int(os.environ.get('HX_ARCHIVE_CONCURRENCY','18'))
    queues={}
    ident=set()
    declared=json.loads((before/'run2120-queues.json').read_text())
    for slot,files in declared.items():
        jobs,facts,universe,done=load_plan(slot,files)
        work={j[0] for j in jobs}
        assert not (work & ident)
        ident.update(work)
        queues[slot]=jobs,facts
        print(slot,len(jobs),flush=True)
    order=['recent_warc','extra_warc','recent_warc','extra_warc','early_warc']
    if (root/'archive-results.jsonl').exists():
        raise FileExistsError('Archive log already exists')
    blocked=0
    idx=0
    counters=Counter()
    last_status=deque(maxlen=parallel*2)
    with (root/'archive-results.jsonl').open('x') as out, ThreadPoolExecutor(max_workers=parallel) as pool:
        while queues and not (root/'stop').exists():
            active=[q for q in order if q in queues]
            if not active:
                active=list(queues)
            unit=[]
            for _ in range(parallel):
                available=[q for q in active if queues[q][0]]
                if not available: break
                slot=available[idx % len(available)]
                idx+=1
                jobs,facts=queues[slot]
                job=jobs.popleft()
                unit.append((slot,job,pool.submit(one,job,facts[job[0]])))
            if not unit: break
            for slot,job,future in unit:
                r=future.result()
                r['source_queue']=slot
                failed=r['status']=='U:source_request_failed'
                last_status.append(failed)
                if failed:
                    # Transport failures remain replayable from their saved exact WARC pointers.
                    r['continuation']='pending_transport'
                r['checked_at']=datetime.now(timezone.utc).isoformat()
                counters[(slot,r['status'])]+=1
                out.write(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n')
                out.flush()
            queues={q:v for q,v in queues.items() if v[0]}
            if len(last_status)==last_status.maxlen and all(last_status):
                blocked+=1
                print('Source transport interruption',blocked,unit[-1][2].result().get('observed_error'),flush=True)
                # Returned HTTP errors are outside the completed-attempt cursor.
                if blocked>=5:break
                for _ in range(min(25*blocked,80)):
                    if (root/'stop').exists():break
                    time.sleep(1)
                last_status.clear()
            if sum(counters.values())//parallel % 8 == 0:
                print(sum(counters.values()),sum(v for (_,k),v in counters.items() if k.startswith('W:')),flush=True)
    print('Exit',sum(counters.values()),sum(v for (_,k),v in counters.items() if k.startswith('W:')),flush=True)
if __name__=='__main__':main()
