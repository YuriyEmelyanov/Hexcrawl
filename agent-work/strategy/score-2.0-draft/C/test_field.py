import tempfile
from pathlib import Path
from field import collect

def check():
    with tempfile.TemporaryDirectory() as work:
        path=Path(work)/'field.csv'
        header=Path(__file__).with_name('field.csv').read_text().splitlines()[0]
        def trial(k,variants,answer,n=30):
            data=[header]
            for v in variants:
                for i in range(n):
                    d='pc' if i%2 else 'phone'
                    order=('first' if i<15 else 'second') if k.startswith('C04') else ('5' if i<15 else '100')
                    data.append(f'{k},{i},{d},{v},{answer(i)},{order},synthetic')
            path.write_text('\n'.join(data)+'\n')
            return next(r['value'] for r in collect(path)[0] if r['id']==k)
        assert trial('C01.1',['task'],lambda i:f'{int(i<27)},,')==1
        assert trial('C01.2',['task'],lambda i:f'{int(i<28)},,')<1
        assert trial('C03.1',['task'],lambda i:'1,,',29) is None
        assert trial('C06.2',['panel'],lambda i:'1,,')==1
        assert [(r['weight'],r['value']) for r in collect(path)[0] if r['id']=='C06.2']==[(.5,1),(.5,None)]
        assert trial('C06.5',['task'],lambda i:'1,100,120')==1
        assert trial('C06.5',['task'],lambda i:'1,50,61')==0
        assert trial('C06.5',['task'],lambda i:'1,110,121')==0
        assert trial('C04.1',['old','peer'],lambda i:'tie,,')==.5/.7
        try:trial('C01.1',['task','task'],lambda i:'1,,')
        except ValueError:pass
        else:raise AssertionError('duplicate')
    print('field OK')
if __name__=='__main__':check()
