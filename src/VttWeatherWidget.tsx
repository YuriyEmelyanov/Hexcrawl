import {VTT_WEATHER,VTT_WEATHER_ICON_VIEWBOX, weatherChoices, weatherEffect, weatherPresentation, type VttWeatherFormat, type VttWeatherId} from './vttWeather';

export function VttWeatherWidget({weather, format, language, disabled, crows=false, classic=false, climate, edit}: {
  weather?: VttWeatherId; format: VttWeatherFormat; language:'ru' | 'en'; disabled:boolean; crows?:boolean; classic?:boolean; climate?:string;
  edit?: (action: {operation:'roll'} | {operation:'choose'; weather:string}) => Promise<boolean | undefined>;
}) {
  const title = language === 'ru' ? 'Погода' : 'Weather';
  const condition = weatherPresentation(weather,crows||classic?climate:undefined);
  const effect=weatherEffect(weather,crows,language);
  const label=condition?.[language]??title;
  const content = condition ? <>
    {format !== 'text' && <span className="vtt-weather-icon" aria-hidden="true"><svg viewBox={VTT_WEATHER_ICON_VIEWBOX} fill="currentColor" fillRule="evenodd" focusable="false"><path d={condition.icon}/></svg></span>}
    {format !== 'icon' && <span>{condition[language]}</span>}
    {effect.short&&<small className="vtt-weather-penalty" data-vtt-weather-penalty>{effect.short}</small>}
  </> : title;
  const details=effect.detail&&<p className="vtt-weather-detail" data-vtt-weather-detail>{effect.detail}</p>;
  if (!edit&&!effect.detail) return <div className="vtt-weather-widget" data-vtt-weather role="status" aria-label={label}>{content}</div>;
  const choose = language === 'ru' ? 'Выбрать погоду' : 'Choose weather';
  return <details className="vtt-weather-control" onKeyDown={event => {
    if (event.key !== 'Escape' || !event.currentTarget.open || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.open = false;
    event.currentTarget.querySelector('summary')?.focus({preventScroll:true});
  }}>
    <summary className="vtt-weather-widget" data-vtt-weather aria-label={label+(effect.short?' · '+effect.short:'')} title={effect.detail||undefined}>{content}</summary>
    <div className="vtt-weather-actions vtt-widget-popover">
      {edit&&<><select aria-label={choose} data-vtt-weather-value value={weather ?? ''} disabled={disabled}
        onChange={event => void edit({operation:'choose', weather:event.target.value})}>
        <option value="" disabled>{choose}</option>
        {weatherChoices(crows||classic).map(id => <option key={id} value={id}>{VTT_WEATHER[id][language]}</option>)}
      </select>
      <button type="button" data-vtt-weather-roll disabled={disabled} onClick={() => void edit({operation:'roll'})}>
        {language === 'ru' ? 'Бросить' : 'Roll'}
      </button></>}
      {details}
    </div>
  </details>;
}
