"""E pilot. Run on a private copy. Publish aggregate totals only."""
import csv,json,sys
from pathlib import Path
from datetime import date,timedelta
from collections import Counter,defaultdict
from math import ceil
from fractions import Fraction as F
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parent))
from score import score
from E.gates import assess
DAY=timedelta(days=1)
def require(cond):
    if not cond: raise ValueError('Invalid or duplicate observation / missing study metadata')
def anniversary(d,n):
    try:return d.replace(year=d.year+n)
    except ValueError:return date(d.year+n,2,28)
def read(folder,file):
    with (folder/(file+'.csv')).open(encoding='utf-8-sig',newline='') as f:
        rows=csv.DictReader(f)
        require(rows.fieldnames==(root/(file+'.csv')).read_text().splitlines()[0].split(','))
        data=list(rows)
    require(all(None not in r and None not in r.values() and r['gm'].strip()==r['gm'] and r['gm'] for r in data))
    return data
def flag(r,k):
    require(r[k] in ('0','1'))
    return int(r[k])
def seconds(s):
    if not s:return None
    v=int(s);require(v>=0);return v
def run(folder):
    cfg=json.loads((folder/'study.json').read_text())
    require(isinstance(cfg['games'],list) and cfg['games'] and len(set(cfg['games']))==len(cfg['games']))
    dt=date.fromisoformat
    end=dt(cfg['cutoff'])
    starts,campaigns,sessions,market=[read(folder,k) for k in ('starts','campaigns','sessions','market')]
    facts=[];report={};extra={}
    def point(k,n,hits,target,part='',weight=1,ready=True,minimum=30,step=False):
        name=k+part
        ok=ready and n>=minimum and target>0
        value=None
        if ok:value=int(hits>=target) if step else float(min(F(1),F(hits,n)/target))
        facts.append(dict(id=k,fact=name,weight=weight,value=value,evidence='aggregate.json#'+name))
        report[name]=dict(n=n,hits=hits,minimum=minimum,ready=bool(ok),value=value)
    def unique(rows):
        require(len({r['gm'] for r in rows})==len(rows))
    unique(starts);unique(market)
    times=[];done=[];resume=[];splits=defaultdict(list);sizes=Counter()
    for r in starts:
        day=dt(r['day'])
        require(cfg['starts_source'] and day<end and int(r['players'])>=2 and r['device'] in ('phone','pc') and r['game'] in cfg['games'])
        if (end-day).days>180:continue
        sizes[int(r['players'])]+=1
        decision,all_in,heroes,prep,cycle,external,helped=[flag(r,k) for k in ('decision','all_in','heroes','prep','cycle','external','help')]
        valid=decision and all_in and heroes and not (prep or external or helped)
        sec=seconds(r['seconds'])
        require(not valid or sec is not None)
        t=sec if valid and sec<=1800 else 1801
        times.append(t);splits[r['game']+'/'+r['device']].append(t)
        done.append(bool(valid and cycle and not external and not helped))
        if r['next_day']:
            nxt=dt(r['next_day']);require(nxt>=day)
            if nxt<end:
                s=seconds(r['resume_seconds'])
                resume.append(s is not None and s<=30 and r['homework']=='0' and r['intact']=='1')
    def describe(ts):
        a=sorted(ts)
        def q(p):
            x=a[ceil(len(a)*p)-1] if a else None
            return '>1800' if x==1801 else x
        return dict(n=len(a),by300=sum(t<=300 for t in a),median=q(.5),p90=q(.9))
    extra['start']={'all':describe(times),'splits':{k:describe(v) for k,v in splits.items()},'players':dict(sizes)}
    for t in [1800,1200,900,600,300]:
        point('E01',len(times),sum(x<=t for x in times),F(9,10),'/'+str(t),.2)
    point('E02',len(done),sum(done),F(9,10))
    point('E03',len(resume),sum(resume),F(4,5))
    reg={};played=defaultdict(list);seen=set()
    for r in campaigns:
        k=r['campaign'];first=dt(r['first'])
        require(k and k not in reg and first<end and cfg['campaign_source'])
        reg[k]=(r['gm'],first,flag(r,'complete'))
    for r in sessions:
        k=r['campaign'];d=dt(r['day']);sid=r['session']
        require(k in reg and r['gm']==reg[k][0] and reg[k][1]<=d<end and sid and (k,sid) not in seen)
        seen.add((k,sid));played[k].append(d)
    verified=cfg.get('verified_same_day',{})
    require(isinstance(verified,dict) and all(k in reg and isinstance(v,str) and v.strip() for k,v in verified.items()))
    fifth=[];year={1:[],2:[]};active=set();gaps=0
    for k,(gm,first,complete) in reg.items():
        days=played[k]
        require(not complete or first in days)
        if len(set(days))!=len(days) and k not in verified:
            complete=0
            reg[k]=(gm,first,0)
        gaps+=not complete
        if any(end-30*DAY<=d<end for d in days):active.add(gm)
        if 90<=(end-first).days<180:
            fifth.append((gm,complete,sum(d<first+90*DAY for d in days)>=5))
        for y in year:
            mark=anniversary(first,y)
            if end-90*DAY<=mark<end:year[y].append((gm,complete,any(mark-90*DAY<=d<mark for d in days)))
    def cohort(key,group,goal,suffix='',w=1):
        point(key,len(group),sum(hit for _,_,hit in group),goal,suffix,w,all(c for _,c,_ in group) and len({gm for gm,_,_ in group})>=30)
    cohort('E04',fifth,F(1,2))
    cohort('E05',year[1],F(3,10),'/12',.5)
    cohort('E05',year[2],F(15,100),'/24',.5)
    extra['promise']=assess(starts,reg,played,end,anniversary,cfg['games'])
    extra['reach']={'masters':len(active),'incomplete':gaps}
    for t in [30,100,300,1000,3000]:
        point('E06',len(active),len(active),t,'/'+str(t),.2,bool(cfg['reach_coverage']) and not gaps,step=True)
    ch=Counter();tools=Counter();recall=0
    if market:
        start,finish=dt(cfg['survey_start']),dt(cfg['survey_end'])
        require(cfg['survey_method'] and start<=finish<end)
        for r in market:
            d=dt(r['day']);require(start<=d<=finish and r['channel'] and r['primary'])
            require(dt(r['last_game'])<=d)
            if (d-dt(r['last_game'])).days>=90:continue
            ch[r['channel']]+=1;tools[r['primary']]+=1;recall+=flag(r,'recall')
    n=sum(ch.values())
    ready=bool(market) and len(ch)>=2 and (end-finish).days<=180
    rivals={k:v for k,v in tools.items() if k not in ('hexcrawl','paper','none','unknown')}
    lead=max(rivals.values(),default=0)
    extra['market']=dict(channels=dict(ch),channel_shares={k:v/n for k,v in ch.items()},primary=dict(tools),leader_count=lead)
    digital=sum(rivals.values())+tools['hexcrawl']
    # Wilson interval describes sampling imprecision only, not selection bias.
    interval=None
    if n:
        p=tools['hexcrawl']/n
        z=1.96
        radius=z*(p*(1-p)/n+z*z/(4*n*n))**.5
        interval=[(p+z*z/(2*n)+sign*radius)/(1+z*z/n) for sign in (-1,1)]
    extra['market'].update(wilson95=interval,digital=digital,minimum_digital=50,absolute_share=tools['hexcrawl']/n if n else None,
                           leadership='unverified')
    point('E07',n,recall,F(3,10),ready=ready,minimum=100)
    point('E08',n,tools['hexcrawl'],F(lead,n or 1),ready=ready and digital>=50 and lead+tools['hexcrawl']>=30 and 'unknown' not in tools,minimum=100)
    return facts,report,extra

def build():
    from verify import preflight
    preflight()
    facts,report,extra=run(root)
    rows=[];release=None
    for b in 'ABCD':
        data=json.loads((root.parent/b/'snapshot.json').read_text())
        require(release in (None,data['release']))
        release=data['release'];rows+=data['observations']
    total=score(rows+facts)
    cutoff=json.loads((root/'study.json').read_text())['cutoff']
    incidents=json.loads((root.parent/'incidents.json').read_text())
    require(incidents['release']==release)
    blocked=[]
    for incident in incidents['open']:
        require(incident['kind'] in ('data_loss','secret_leak') and any(
            r['fact']==incident['fact'] and r['value']==0 and r['evidence'] for r in rows))
        blocked.append(incident['fact'])
    guard=dict(promise=extra['promise'],release_status='blocked' if blocked else 'not_assessed',
               blockers=blocked,market=extra['market']['leadership'])
    snap=dict(model='2.0-pilot-2',cutoff=cutoff,release=release,observations=facts,gates=guard)
    out=['# HexCrawl 2.0 · Сводный расчёт на '+cutoff,'','[Протокол E](README.md) · [Аудит источников](sources.md) · [Наблюдения](aggregate.json) · [Общий снимок](../snapshot.json)','',
    '| Блок | Подтверждено | Не выполнено | Неизвестно | Вес |','|---|---:|---:|---:|---:|']
    for k,v in total.items():
        out.append('| '+('Итого' if k=='total' else k)+' | '+' | '.join(f'{a:.2f}' for a in v.values())+f' | {sum(v.values()):.0f} |')
    labels={'unknown':'нет данных','fail':'не выполнено','pass':'выполнено в выборке'}
    out+=['','## Независимые условия','', 'Выпуск заблокирован — '+', '.join(blocked) if blocked else 'Готовность выпуска оценивается отдельно. Открытых блокировок в реестре нет.',
          '', 'Лидерство не подтверждено. Цифровых ответов — '+str(extra['market']['digital'])+' при минимуме 50. Для сравнения пары нужно хотя бы 30 ответов.','']
    for game,g in guard['promise'].items():
        out.append(f"**{game}** · обещание — "+labels[g['status']]+'. Подробности в [агрегатах](aggregate.json).')
    out+=['','## Фактические наблюдения E','','Прочерк означает отсутствие оценки. Число наблюдений относится к загруженному набору, оно не показывает полную аудиторию продукта.','','| Проверка | В выборке | Успехов | Доля | Баллы |','|---|---:|---:|---:|---:|']
    for f in facts:
        m=report[f['fact']];n=m['n'];h=m['hits'];v=m['value']
        absolute=f['id']=='E06'
        cells=[f['fact'],str(n),str(h) if n else '—',f'{h/n:.1%}' if n and not absolute else '—',f"{v*25*f['weight']:.2f}" if v is not None else '—']
        out.append('| '+' | '.join(cells)+' |')
    if extra['market']['absolute_share'] is not None:
        m=extra['market']
        lo,hi=m['wilson95']
        out.append(f"\nДоля в выборке {m['absolute_share']:.1%}. Интервал Уилсона 95% от {lo:.1%} до {hi:.1%}. Смещение отбора не учтено.")
    if not any(r['n'] for r in report.values()):
        out+=['','По E нет пригодных наблюдений. Все 200 баллов остаются неизвестными. Веса A–D сохранены.']
    out+=['','E01 указан в секундах, E05 в месяцах, E06 в мастерах. Для E08 показана доля HexCrawl среди всех участников. В формуле она сравнивается с долей ведущей цифровой альтернативы. Итоги считаются до округления.']
    for name,obj in [('aggregate.json',dict(report,details=extra)),('snapshot.json',snap),('../snapshot.json',dict(snap,observations=rows+facts)),('result.md','\n'.join(out))]:
        text=(obj if isinstance(obj,str) else json.dumps(obj,ensure_ascii=False,indent=2))+'\n'
        if '--check' in sys.argv:require((root/name).read_text()==text)
        else:(root/name).write_text(text)
    print(total['total'])
if __name__=='__main__':build()
