import {useEffect, useState} from 'react';
import {fetchVttRoom} from './vttStaticRoom';

type Hex = {q:number; r:number};
type RouteStep = {from:Hex; to:Hex; road?:'road'|'trail'; river?:true; crossing?:'bridge'|'ford'|'ferry'};
export type RouteTurn = {id:string; order:number; steps:RouteStep[]};
type RouteExpedition = {id:string; number:number; from:Hex; to:Hex; stepCount:number; active?:true};
type ArchivePage = {expeditions?:RouteExpedition[]; turns?:RouteTurn[]; nextOffset:number|null};
const coord = (hex:Hex) => `${hex.q}, ${hex.r}`;
const segment = (from:Hex, to:Hex) => `${coord(from)} → ${coord(to)}`;
const routeLabels = {
  ru:{last:'Последний ход', archive:'Архив', active:'Текущий маршрут', noLast:'Ходов пока нет',
    none:'Маршрутов пока нет', finish:'Завершить вылазку', partial:'История маршрута восстановлена частично', through:'до хода',
    back:'К списку вылазок', next:'Дальше', previous:'Назад', expedition:'Вылазка', turn:'Ход',
    load:'Загрузка маршрута', failed:'Не удалось открыть маршрут', retry:'Повторить',
    steps:'Шагов', road:'дорога', trail:'тропа', river:'через реку', bridge:'мост', ford:'брод', ferry:'паром'},
  en:{last:'Last move', archive:'Archive', active:'Current route', noLast:'No moves yet',
    none:'No routes yet', finish:'Finish expedition', partial:'Route history was partially recovered', through:'through move',
    back:'Back to expeditions', next:'Next', previous:'Previous', expedition:'Expedition', turn:'Move',
    load:'Loading route', failed:'Could not open route', retry:'Retry',
    steps:'Steps', road:'road', trail:'trail', river:'river crossing', bridge:'bridge', ford:'ford', ferry:'ferry'}
};

function RouteSteps({turn, labels}:{turn:RouteTurn; labels:typeof routeLabels.ru}) {
  return <ol>
    {turn.steps.map((step, index) => {
      const descriptors = [step.road && labels[step.road],
        step.crossing ? labels[step.crossing] : step.river && labels.river].filter(Boolean);
      return <li key={index}>{segment(step.from, step.to)}{descriptors.length > 0 && ` · ${descriptors.join(', ')}`}</li>;
    })}
  </ol>;
}

export function VttRouteJournal({origin, roomKey, language, lastTurn, expeditionId, archiveCount, partial, knownThrough, busy, finish}: {
  origin:string; roomKey:string; language:'ru'|'en'; lastTurn?:RouteTurn; expeditionId?:string;
  archiveCount:number; partial?:boolean; knownThrough?:number; busy?:boolean; finish?:(id:string) => void;
}) {
  const labels = routeLabels[language];
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<RouteExpedition>();
  const [offsets, setOffsets] = useState([0]);
  const [selectedTurn,setSelectedTurn]=useState<string>();
  const [page, setPage] = useState<ArchivePage>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const offset = offsets[offsets.length - 1];
  useEffect(() => {
    if (!open || archiveCount === 0&&!expeditionId) return;
    const request = new AbortController();
    const endpoint = new URL('/state?view=route-archive', origin);
    endpoint.searchParams.set('offset', String(offset));
    endpoint.searchParams.set('includeActive','1');
    if (selected) endpoint.searchParams.set('expedition', selected.id);
    setPage(undefined);
    setError(false);
    void fetchVttRoom(endpoint, {headers:{authorization:'Bearer ' + roomKey},
      signal:AbortSignal.any([request.signal, AbortSignal.timeout(6000)])})
      .then(async response => {
        if (!response.ok) throw new Error('Route archive unavailable');
        const result:ArchivePage = await response.json();
        if (!request.signal.aborted) setPage(result);
      }).catch(() => { if (!request.signal.aborted) setError(true); });
    return () => request.abort();
  }, [open, selected, origin, roomKey, offset, retry, archiveCount, expeditionId,lastTurn?.id]);

  const select = (expedition?:RouteExpedition) => {
    setSelected(expedition);
    setOffsets([0]);
    setPage(undefined);
    setSelectedTurn(undefined);
  };
  return <div data-vtt-route-journal className="control-block">
    {partial && <p role="status">{labels.partial}{knownThrough && ` · ${labels.through} ${knownThrough}`}</p>}
    <nav className="cp-tabs crow-local-tabs" aria-label={language==='ru'?'Маршрут':'Route'}>
      <button type="button" aria-pressed={!open} data-vtt-route-last onClick={()=>{select();setOpen(false);}}>
        {labels.last}{lastTurn&&' · '+labels.steps+' '+lastTurn.steps.length}
      </button>
      <button type="button" aria-pressed={open} data-vtt-route-archive onClick={()=>{select();setOpen(true);}}>{labels.archive}</button>
    </nav>
    {!open && (lastTurn?<RouteSteps turn={lastTurn} labels={labels}/>:<p>{labels.noLast}</p>)}
    {!open && expeditionId && finish && <button type="button" className="secondary" data-vtt-end-expedition
      disabled={busy} onClick={()=>finish(expeditionId)}>{labels.finish}</button>}
    {open && <div>
      {selected && <div className="controls">
        <button type="button" className="secondary" onClick={() => select()}>{labels.back}</button>
        <strong>{selected.id===expeditionId?labels.active:labels.expedition+' '+selected.number}</strong>
      </div>}
      {archiveCount === 0&&!expeditionId ? <p>{labels.none}</p> : error ? <div>
        <p role="alert">{labels.failed}</p><button type="button" className="secondary"
          onClick={() => setRetry(value => value + 1)}>{labels.retry}</button>
      </div> : !page ? <p role="status">{labels.load}</p> : <>
        {page.expeditions?.map(expedition => <div key={expedition.id} className="controls">
          <button type="button" className="secondary" onClick={() => select(expedition)}>
            {expedition.active?labels.active:labels.expedition+' '+expedition.number} · {segment(expedition.from, expedition.to)} · {labels.steps} {expedition.stepCount}
          </button>
        </div>)}
        {page.turns?.length&&(()=>{
          const chosen=page.turns.find(turn=>turn.id===selectedTurn)??page.turns[0];
          return <>
            <nav className="cp-tabs crow-local-tabs" aria-label={language==='ru'?'Ходы':'Moves'}>
              {page.turns.map(turn=><button type="button" key={turn.id} aria-pressed={chosen.id===turn.id}
                onClick={()=>setSelectedTurn(turn.id)}>{labels.turn} {turn.order}</button>)}
            </nav>
            <RouteSteps turn={chosen} labels={labels}/>
          </>;
        })()}
        <div className="controls">
          {offsets.length > 1 && <button type="button" className="secondary"
            onClick={() => {setPage(undefined); setOffsets(value => value.slice(0, -1));}}>{labels.previous}</button>}
          {page.nextOffset !== null && <button type="button" className="secondary" onClick={() => {
            const next = page.nextOffset;
            if (next !== null) {setPage(undefined); setOffsets(value => [...value, next]);}
          }}>{labels.next}</button>}
        </div>
      </>}
    </div>}
  </div>;
}
