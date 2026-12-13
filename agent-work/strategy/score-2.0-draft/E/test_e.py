from tempfile import TemporaryDirectory
from measure import *
def test():
    with TemporaryDirectory() as tmp:
        f=Path(tmp)
        def put(name,rows):
            key=name+'.csv'
            (f/key).write_text((root/key).read_text().splitlines()[0]+'\n'+'\n'.join(rows)+'\n')
        conf=dict(cutoff='2026-12-13',games=['CROWS'],starts_source='test',campaign_source='test',
                  reach_coverage='test',survey_method='test',survey_start='2026-12-01',survey_end='2026-12-10')
        (f/'study.json').write_text(json.dumps(conf))
        for file in ('starts','campaigns','sessions','market'):put(file,[])
        def calc():return run(f)[1]
        assert score(run(f)[0])['E']['unknown']==200
        ss=[f'g{i},CROWS,pc,3,2026-12-01,300,1,1,1,0,1,0,0,2026-12-05,30,0,1,,new,1' for i in range(30)]
        put('starts',ss[:-1]);assert calc()['E01/300']['value'] is None
        put('starts',ss)
        assert all(calc()[k]['value']==1 for k in ['E01/300','E02','E03'])
        ss[0]=ss[0].replace(',300,',',301,').replace(',30,',',31,')
        for i in range(1,5):ss[i]=ss[i].replace(',300,1,',',,0,')
        put('starts',ss)
        _,a,x=run(f)
        assert [a[k]['hits'] for k in ('E01/300','E01/600','E02','E03')]==[25,26,26,29]
        assert x['start']['all']['p90']=='>1800'
        camps=[];days=[]
        for i in range(30):
            for j,dt0 in enumerate(['2026-09-14','2025-12-01','2024-12-01']):
                c=f'c{i}-{j}';camps.append(f'g{i},{c},{dt0},1')
                ds=[dt0]+(['2026-09-16','2026-09-17','2026-09-18','2026-12-12'] if j==0 else ['2026-11-30'])
                for n,d in enumerate(ds):days.append(f'g{i},{c},{d},s{n}')
        put('campaigns',camps);put('sessions',days)
        a=calc()
        assert a['E04']['hits']==a['E05/12']['hits']==a['E05/24']['hits']==30
        assert a['E06/30']['value']==1 and a['E06/100']['value']==0 and a['E06/30']['n']==30
        put('sessions',days+[days[0]])
        try:calc()
        except ValueError:pass
        else:raise AssertionError('duplicate session')
        put('sessions',days)
        survey=[f'g{i},ch{i%2},2026-12-04,2026-12-01,{int(i<30)},'+('hexcrawl' if i<20 else 'peer' if i<60 else 'paper') for i in range(100)]
        put('market',survey[:99]);assert calc()['E07']['value'] is None
        put('market',survey);assert calc()['E07']['value']==1 and calc()['E08']['value']==.5
        put('market',[x.replace('peer','none') for x in survey]);assert calc()['E08']['value'] is None
        put('market',[x.replace('ch1','ch0') for x in survey]);assert calc()['E07']['value'] is None
        print('E01–08 OK')
if __name__=='__main__':test()
