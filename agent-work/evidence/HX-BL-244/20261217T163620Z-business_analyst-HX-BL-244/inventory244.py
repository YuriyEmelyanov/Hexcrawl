# Analytical fixture only. Quantities from Cornath CROWS POI v4, end of spring.
import json
from copy import deepcopy
def run(events, day):
    s=dict(flower=1,camp=8,ore=480,coal=12,wood=1,shutters=3,cache=1)
    done=set()
    for t,i,kind in events:
        if t>day or i in done: continue
        done.add(i)
        if kind=="pick" and s["flower"] and s["camp"]<24:
            s["flower"]-=1
            s["camp"]+=1
        if kind=="summer_growth":s["flower"]=min(1,s["flower"]+1)
        if kind=="shift":
            q=min(6,s["ore"])
            s["ore"]-=q
        if kind=="fire_complete" and s["wood"]:
            s["wood"]-=1
            s["coal"]+=8
        if kind=="collect" and s["cache"]:
            s["cache"]=0
            s["shutters"]-=2
    return s
events=[(1,"a","pick"),(1,"a","pick"),(1,"b","collect"),(1,"c","pick")]
s=run(events,1)
assert (s["flower"],s["camp"])==(0,9)
assert s==run(json.loads(json.dumps(events)),1)
assert run([],1)==run(events,0)
assert run([e for e in events if e[1]!="a" and e[1]!="c"],1)["camp"]==8
print("transfer",s)
events+=[(2,"d","summer_growth"),(2,"e","summer_growth"),(7,"f","fire_complete"),(8,"g","fire_complete")]
events.extend((i+1,"shift"+str(i),"shift") for i in range(81))
assert run(events,79)["ore"]==6 and run(events,80)["ore"]==run(events,81)["ore"]==0
assert run(events,8)["coal"]==20 and run(events,6)["coal"]==12
assert run(events,1)["flower"]==0 and run(events,2)["flower"]==1
assert run(events,81)==run(json.loads(json.dumps(events)),81)
assert run(events,81)["shutters"]==1 and run(events,81)["cache"]==0
print("end",run(events,81))
def nest(weeks,alive=True,next_year=False):
    if next_year and not alive:return 0
    return 6*(36*40*(weeks<8)+4*3*(weeks<1))
assert [nest(w) for w in [0,1,8]]==[8712,8640,0]
assert nest(0,False,True)==0
assert nest(0)+25+10+17+15+2==8781
assert 6+12*5+2*25+11+5+3+3*10+3*40==285
assert 300+25+2+120+18+4*2==473
assert 473-327==146
assert 120+80==200
print("nest 8712 -> 8640 -> 0; kiln 285; market 473 -> 146; shaft winch 200")

