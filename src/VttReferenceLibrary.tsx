import type {HeroPlayer} from './vttHeroAccess';
import {FieldAccess,cardDrag,CardSearch} from './VttPlaceFields';
import {useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode} from 'react';
import {exportReferenceTables, getReferenceTableCandidates, readReferenceTablesFile, ReferenceLibraryError, validateReferenceTable, referenceTableGames, referenceTablePurposes,
  type ReferenceAction, type ReferenceCard, type ReferenceLibrary, type ReferenceResult, type ReferenceRow, type ReferenceTable,
} from '../scripts/vtt-static/reference-library.mjs';
import './vtt-reference-library.css';
import {baseCompendium, createCompendiumItems, createCompendiumItemDetail} from './vttCompendium';
import {crowPT3ReferenceLibrary, crowPT3TableIds, crowPT3ItemSource} from '../scripts/vtt-preview/crow-reference-catalog.mjs';
import {createCrowPT3SourceView} from '../scripts/vtt-preview/crow-pt3-reference-view.mjs';

const referenceLabels = {
  ru: {
    systemTable: 'Системная / только чтение', generatorTable: 'Эти же строки использует генератор героя Crows.',
    lookup: 'Только выбор строки', dualMode: 'Также разрешить выбор строки', readForPlayers: 'Разрешить текст в выборках для игроков', chooseEntry: 'Выбрать строку',
    tableSearch: 'Поиск таблиц', tableFilters: 'Поиск и фильтры', game: 'Игра', tableType: 'Тип', allGames: 'Все игры', currentGame: 'Текущий режим и общие', allTypes: 'Все типы', noGame: 'Игра не указана', noType: 'Тип не указан', noTables: 'Нет подходящих таблиц.',
    tables: 'Таблицы', newTable: 'Новая таблица', editTable: 'Изменить таблицу', removeTable: 'Удалить таблицу',
    selectTable: 'Выбрать таблицу', cards: 'Карточки', selectCard: 'Выбрать карточку', newCard: 'Новая карточка',
    editCard: 'Изменить карточку', removeCard: 'Удалить карточку', item: 'Предмет', creature: 'Существо', rule: 'Правило',
    range: 'Значение или диапазон', pair: 'Два последовательных кубика', weighted: 'По весам', uniform: 'Равновероятный список',
    title: 'Название', method: 'Режим выбора', type: 'Тип', text: 'Текст', sides: 'Граней кубика',
    firstSides: 'Граней первого кубика', secondSides: 'Граней второго кубика',
    row: 'Строка', addRow: 'Добавить строку', removeRow: 'Удалить строку', moveUp: 'Строку выше', moveDown: 'Строку ниже',
    min: 'Значение / начало', max: 'Конец диапазона', first: 'Первое значение', second: 'Второе значение', weight: 'Вес',
    card: 'Карточка', none: 'Нет', publicByDefault: 'По умолчанию видят игроки', publicCard: 'Разрешить имя карточки в чате',
    save: 'Сохранить', cancel: 'Отмена', back: 'Назад', roll: 'Бросить', retryRoll: 'Повторить отправку броска',
    visibility: 'Видимость броска', result: 'Последний бросок', onlyMaster: 'Только мастер', public: 'Видят игроки',
    openCard: 'Открыть карточку', publish: 'Показать игрокам', retryPublish: 'Повторить публикацию',
    missingRow: 'Нет строки', unavailable: 'Карточка недоступна', tableUnavailable: 'Таблица не привязана',
    files: 'Файлы таблиц', download: 'Скачать JSON', import: 'Загрузить таблицы', chooseCards: 'Связанные карточки для выгрузки',
    bindings: 'Связи при импорте', source: 'Источник', tableLink: 'Ссылка на таблицу',
    target: 'Таблица для привязки', bind: 'Привязать', deferBinding: 'Оставить без привязки',
    unavailableFile: 'Файл таблиц повреждён или имеет неподдерживаемый формат.',
    operationError: 'Не удалось сохранить изменение. Проверьте данные и повторите.',
    cardConflict: 'Карточка изменилась в другой вкладке. Ваш черновик сохранён в форме.',
    baseCompendium: 'Базовый компендиум',
    section: 'Раздел', newSection: 'Добавить раздел', removeSection: 'Удалить раздел',
    conflict: 'Конфликт строк', invalidTable: 'Проверьте грани кубиков, строки и веса.',
  },
  en: {
    systemTable: 'System table / read-only', generatorTable: 'Crows character generation uses these same rows.',
    lookup: 'Choose a row only', dualMode: 'Also allow choosing a row', readForPlayers: 'Allow row text in player lookups', chooseEntry: 'Choose row',
    tableSearch: 'Search tables', tableFilters: 'Search and filters', game: 'Game', tableType: 'Type', allGames: 'All games', currentGame: 'Current mode and shared', allTypes: 'All types', noGame: 'Game not specified', noType: 'Type not specified', noTables: 'No matching tables.',
    tables: 'Tables', newTable: 'New table', editTable: 'Edit table', removeTable: 'Delete table',
    selectTable: 'Select a table', cards: 'Cards', selectCard: 'Select a card', newCard: 'New card',
    editCard: 'Edit card', removeCard: 'Delete card', item: 'Item', creature: 'Creature', rule: 'Rule',
    range: 'Value or range', pair: 'Two dice in order', weighted: 'Weighted', uniform: 'Equal chances',
    title: 'Title', method: 'Selection method', type: 'Type', text: 'Text', sides: 'Die sides',
    firstSides: 'First die sides', secondSides: 'Second die sides',
    row: 'Entry', addRow: 'Add entry', removeRow: 'Delete entry', moveUp: 'Move entry up', moveDown: 'Move entry down',
    min: 'Value / range start', max: 'Range end', first: 'First value', second: 'Second value', weight: 'Weight',
    card: 'Card', none: 'None', publicByDefault: 'Players see rolls by default', publicCard: 'Allow card name in chat',
    save: 'Save', cancel: 'Cancel', back: 'Back', roll: 'Roll', retryRoll: 'Retry sending roll',
    visibility: 'Roll visibility', result: 'Last roll', onlyMaster: 'GM only', public: 'Visible to players',
    openCard: 'Open card', publish: 'Show players', retryPublish: 'Retry publication',
    missingRow: 'No matching entry', unavailable: 'Card unavailable', tableUnavailable: 'Table link unresolved',
    files: 'Table files', download: 'Download JSON', import: 'Import tables', chooseCards: 'Linked cards to include',
    bindings: 'Imported links', source: 'Source', tableLink: 'Table link',
    target: 'Link to table', bind: 'Link', deferBinding: 'Leave unlinked',
    unavailableFile: 'The table file is invalid or its format is unsupported.',
    operationError: 'Unable to save the change. Check the data and try again.',
    cardConflict: 'The card changed in another tab. Your draft is still in the form.',
    baseCompendium: 'Base compendium',
    section: 'Section', newSection: 'Add section', removeSection: 'Delete section',
    conflict: 'Conflicting entries', invalidTable: 'Check the dice, entries and weights.',
  },
};

const gameNames = ['Crows', 'Knave', 'Shadowdark', 'Dolmenwood', 'Mythic Bastionland', 'D&D 5e', 'Pathfinder 2e', 'Old-School Essentials', 'Root'];
const games = {ru: ['Общие для игр', 'Классика', ...gameNames, 'Другая игра'], en: ['Shared across games', 'Classic', ...gameNames, 'Other game']};
const purposes = {ru: ['Встречи', 'Сокровища', 'Слухи', 'Погода', 'Предыстории', 'Специализации', 'Черты', 'Связи', 'Предметы', 'Другое'],
  en: ['Encounters', 'Treasure', 'Rumors', 'Weather', 'Backgrounds', 'Specializations', 'Traits', 'Relationships', 'Items', 'Other']};
type Labels = typeof referenceLabels.ru;
type Roll = Extract<ReferenceAction, {kind: 'reference-roll'}>;
type BindingSource = Extract<ReferenceAction, {kind: 'reference-bind-table'}>['source'];
type TableLink = NonNullable<ReferenceCard['tableLink']>;
import type {WorkspaceNavigation} from './workspaceNavigation';

type ReferenceProps = {
  navigation?: WorkspaceNavigation;
  players?: HeroPlayer[];
  language: keyof typeof referenceLabels;
  library: ReferenceLibrary;
  disabled?: boolean;
  requestedCard?: {id: string};
  returnToOrigin?: () => boolean;
  crows?: boolean;
  classic?: boolean;
  onAction: (action: ReferenceAction) => Promise<boolean | undefined>;
  download: (blob: Blob, fileName: string) => void;
};

const referenceMethods = ['range', 'pair', 'weighted', 'uniform', 'lookup'] as const;
const referenceTypes = ['item', 'creature', 'rule'] as const;
const draftOfCard = (): ReferenceCard => ({id: crypto.randomUUID(), title: '', text: '', type: 'item', public: false});

type RowDraft = Omit<ReferenceRow, 'min' | 'max' | 'first' | 'second' | 'weight'> & {
  min: string;
  max: string;
  first: string;
  second: string;
  weight: string;
};

function rowDraft(row?: ReferenceRow): RowDraft {
  return {...row, id: row?.id ?? crypto.randomUUID(),
    min: String(row?.min ?? 1), max: String(row?.max ?? ''),
    first: String(row?.first ?? 1), second: String(row?.second ?? 1), weight: String(row?.weight ?? 1)};
}

function tableDraft(table?: ReferenceTable) {
  return {
    id: table?.id ?? crypto.randomUUID(), version: table?.version ?? 0, title: table?.title ?? '',
    gameId: table?.gameId ?? '', kindId: table?.kindId ?? '',
    dual: table?.usage === 'dual', shareLookup: table?.lookupAudience === 'players',
    method: table?.method ?? 'range', public: table?.public ?? false,
    sides: String(table?.sides?.[0] ?? 6), secondSides: String(table?.sides?.[1] ?? 12),
    rows: table ? table.rows.map(rowDraft) : [rowDraft()],
  };
}

function rowInput(row: RowDraft, method: ReferenceTable['method']): ReferenceRow {
  const {min, max, first, second, weight, ...fields} = row;
  if (method === 'range') return {...fields, min: Number(min), max: Number(max || min)};
  if (method === 'pair') return {...fields, first: Number(first), second: Number(second)};
  if (method === 'weighted') return {...fields, weight: Number(weight)};
  return fields;
}

function entryKey(row: ReferenceRow, method: ReferenceTable['method'], index: number) {
  if (method === 'range') return row.min === row.max || row.max == null ? row.min : `${row.min}–${row.max}`;
  if (method === 'pair') return `${row.first} → ${row.second}`;
  if (method === 'weighted') return row.weight;
  return index + 1;
}

type IssueRow = {id: string; text?: string; min?: string | number; max?: string | number; first?: string | number; second?: string | number};

function tableValidationIssue(error: unknown, rows: readonly IssueRow[], t: Labels) {
  if (!(error instanceof ReferenceLibraryError) || !error.rowIds) return;
  const affected = [...new Set(error.rowIds)].map(id => {
    const index = rows.findIndex(row => row.id === id);
    if (index < 0) return;
    const row = rows[index];
    const label = row.text?.trim();
    const draw = error.code === 'overlap' ? `${row.min}–${row.max || row.min}`
      : error.code === 'duplicate-pair' ? `(${row.first}, ${row.second})` : undefined;
    return [String(index + 1), draw, label].filter(Boolean).join(' · ');
  }).filter(Boolean);
  if (!affected.length) return;
  return affected.length > 1
    ? `${t.conflict}: ${affected.join(', ')}`
    : `${t.invalidTable} ${t.row} ${affected[0]}.`;
}

function CompendiumItems({language,itemId}:{language:'ru'|'en';itemId?:string}) {
  const parent=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const host=parent.current;
    if (!host) return;
    const element = itemId ? createCompendiumItemDetail(itemId,'crows',language) : createCompendiumItems('classic',language);
    if (!element) return;
    host.replaceChildren(element);
    return () => element.remove();
  },[itemId,language]);
  return <div ref={parent}/>;
}

function CrowItemOriginal({id,language}:{id:string;language:'ru'|'en'}){
  const parent=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const source=crowPT3ItemSource(id,language), host=parent.current;
    if(!source||!host)return;
    const viewer=createCrowPT3SourceView(language==='ru','catalogue-item');
    host.append(viewer.node);viewer.show(source);
    return ()=>{viewer.show(undefined);viewer.node.remove();};
  },[id,language]);
  return <div ref={parent}/>;
}

function ReferenceEntries({table, cards, t, tableLink, openCard, selected, choose}: {
  table: ReferenceTable;
  cards: ReferenceCard[];
  t: Labels;
  selected?: string;
  choose?: (id: string) => void;
  tableLink?: (link: TableLink) => ReactNode;
  openCard?: (id: string, origin: HTMLButtonElement) => void;
}) {
  return <ol className="vtt-reference-entries">
    {table.rows.map((row, index) => {
      const card = cards.find(c => c.id === row.cardId);
      const text = row.text || card?.title || (row.cardUnavailable ? t.unavailable : row.tableLink?.title);
      return <li key={row.id} data-vtt-reference-entry={row.id}>
        <strong className="vtt-reference-key">{entryKey(row, table.method, index)}</strong>
        {(!card || !openCard || row.text) && <span>{text}</span>}
        {card && openCard && <button type="button" className="secondary"
          onClick={event => openCard(card.id, event.currentTarget)}>{row.text ? t.openCard : card.title}</button>}
        {row.tableLink && tableLink?.(row.tableLink)}
        {choose && row.text?.trim() && <button type="button" className="secondary"
          aria-pressed={selected === row.id} onClick={() => choose(row.id)}>{t.chooseEntry}</button>}
      </li>;
    })}
  </ol>;
}

function ReferenceTableForm({initial, cards, t, language, disabled, save, cancel}: {
  initial?: ReferenceTable;
  language: keyof typeof referenceLabels;
  cards: ReferenceCard[];
  t: Labels;
  disabled: boolean;
  save: (table: ReferenceTable) => Promise<boolean>;
  cancel: () => void;
}) {
  const [draft, setDraft] = useState(() => tableDraft(initial));
  const [invalid, setInvalid] = useState<string>();
  const changeRow = (id: string, fields: Partial<RowDraft>) => {
    setInvalid(undefined);
    setDraft(current => ({...current, rows: current.rows.map(row => row.id === id ? {...row, ...fields} : row)}));
  };
  const reorder = (index: number, offset: number) => {
    setInvalid(undefined);
    setDraft(current => {
      const rows = [...current.rows];
      const next = index + offset;
      [rows[index], rows[next]] = [rows[next], rows[index]];
      return {...current, rows};
    });
  };
  const isRange = draft.method === 'range';
  const isPair = draft.method === 'pair';
  const usage = draft.method === 'lookup' ? 'lookup' : isPair && draft.dual ? 'dual' : undefined;
  const rowFields: ReadonlyArray<{key: 'min' | 'max' | 'first' | 'second' | 'weight'; label: string}> =
    isRange ? [{key: 'min', label: t.min}, {key: 'max', label: t.max}]
      : isPair ? [{key: 'first', label: t.first}, {key: 'second', label: t.second}]
        : draft.method === 'weighted' ? [{key: 'weight', label: t.weight}] : [];

  return <form className="vtt-reference-panel" data-vtt-reference-table-form onSubmit={async event => {
    event.preventDefault();
    let table;
    try {
      table = validateReferenceTable({
        id: draft.id, version: draft.version, title: draft.title, public: draft.public, method: draft.method,
        gameId: draft.gameId || undefined, kindId: draft.kindId || undefined, usage,
        lookupAudience: usage && draft.shareLookup ? 'players' : undefined,
        ...(isPair ? {sides: [Number(draft.sides), Number(draft.secondSides)]}
          : isRange ? {sides: [Number(draft.sides)]} : {}),
        rows: draft.rows.map(row => rowInput(row, draft.method)),
      });
    } catch (error) {
      setInvalid(tableValidationIssue(error, draft.rows, t) ?? t.invalidTable);
      return;
    }
    setInvalid(undefined);
    await save(table);
  }}>
    <h3>{initial ? t.editTable : t.newTable}</h3>
    <fieldset className="vtt-reference-form" disabled={disabled}>
      <label>{t.title}
        <input required autoFocus value={draft.title} onChange={event => setDraft({...draft, title: event.currentTarget.value})}/>
      </label>
      <label>{t.game}<select aria-label={t.game} value={draft.gameId} onChange={event => setDraft({...draft, gameId:event.currentTarget.value as typeof draft.gameId})}>
        <option value="">{t.noGame}</option>
        {referenceTableGames.map((id,i) => <option value={id} key={id}>{games[language][i]}</option>)}
      </select></label>
      <label>{t.tableType}<select aria-label={t.tableType} value={draft.kindId} onChange={event => setDraft({...draft, kindId:event.currentTarget.value as typeof draft.kindId})}>
        <option value="">{t.noType}</option>
        {referenceTablePurposes.map((id,i) => <option value={id} key={id}>{purposes[language][i]}</option>)}
      </select></label>
      <label>{t.method}
        <select aria-label={t.method} value={draft.method} onChange={event => {
          setInvalid(undefined);
          setDraft({...draft, method: event.currentTarget.value as ReferenceTable['method']});
        }}>
          {referenceMethods.map(method => <option value={method} key={method}>{t[method]}</option>)}
        </select>
      </label>
      {isPair && <label className="vtt-reference-check">
        <input type="checkbox" checked={draft.dual} onChange={event => setDraft({...draft, dual:event.currentTarget.checked})}/>
        {t.dualMode}
      </label>}
      {usage && <label className="vtt-reference-check">
        <input type="checkbox" checked={draft.shareLookup} onChange={event => setDraft({...draft, shareLookup:event.currentTarget.checked})}/>
        {t.readForPlayers}
      </label>}
      {(isRange || isPair) && <div className="vtt-reference-row-fields">
        <label>{isPair ? t.firstSides : t.sides}
          <input required type="number" min={2} max={999} value={draft.sides}
            onChange={event => setDraft({...draft, sides: event.currentTarget.value})}/>
        </label>
        {isPair && <label>{t.secondSides}
          <input required type="number" min={2} max={999} value={draft.secondSides}
            onChange={event => setDraft({...draft, secondSides: event.currentTarget.value})}/>
        </label>}
      </div>}
      {draft.method !== 'lookup' && <label className="vtt-reference-check">
        <input type="checkbox" checked={draft.public} onChange={event => setDraft({...draft, public: event.currentTarget.checked})}/>
        {t.publicByDefault}
      </label>}
      {draft.rows.map((row, index) => <fieldset className="vtt-reference-form" key={row.id} data-vtt-reference-row>
        <legend>{t.row} {index + 1}</legend>
        {rowFields.length > 0 && <div className="vtt-reference-row-fields">
          {rowFields.map(({key, label}) => <label key={key}>{label}
            <input type="number" required={key !== 'max'} min={key === 'weight' ? 0 : 1}
              step={key === 'weight' ? 'any' : 1} value={row[key]}
              onChange={event => changeRow(row.id, {[key]: event.currentTarget.value})}/>
          </label>)}
        </div>}
        <label>{t.text}<input value={row.text ?? ''} onChange={event => changeRow(row.id, {text: event.currentTarget.value})}/></label>
        <label>{t.card}
          <select aria-label={t.card} value={row.cardId ?? ''} onChange={event =>
            changeRow(row.id, {cardId: event.currentTarget.value || undefined, cardUnavailable: undefined})}>
            <option value="">{row.cardUnavailable ? t.unavailable : t.none}</option>
            {cards.map(card => <option key={card.id} value={card.id}>{card.title}</option>)}
          </select>
        </label>
        <div className="vtt-reference-actions">
          <button type="button" className="secondary" disabled={index === 0} onClick={() => reorder(index, -1)}>{t.moveUp}</button>
          <button type="button" className="secondary" disabled={index + 1 === draft.rows.length} onClick={() => reorder(index, 1)}>{t.moveDown}</button>
          <button type="button" className="secondary" onClick={() => {
            setInvalid(undefined);
            setDraft({...draft, rows: draft.rows.filter(item => item.id !== row.id)});
          }}>{t.removeRow}</button>
        </div>
      </fieldset>)}
      <div className="vtt-reference-actions">
        <button type="button" className="secondary" onClick={() => {
          setInvalid(undefined);
          setDraft({...draft, rows: [...draft.rows, rowDraft()]});
        }}>{t.addRow}</button>
        <button type="submit">{t.save}</button>
        <button type="button" className="secondary" onClick={cancel}>{t.cancel}</button>
      </div>
      {invalid && <small role="alert">{invalid}</small>}
    </fieldset>
  </form>;
}

function ReferenceCardForm({initial, t, disabled, save, cancel, crows, language}: {
  initial?: ReferenceCard;
  crows?: boolean;
  language: ReferenceProps['language'];
  t: Labels;
  disabled: boolean;
  save: (card: ReferenceCard) => Promise<boolean>;
  cancel: () => void;
}) {
  const [card, setCard] = useState(() => initial ?? draftOfCard());
  const ru = language === 'ru';
  const sections = card.sections ?? [];
  return <form className="vtt-reference-panel" data-vtt-reference-card-form onSubmit={async event => {
    event.preventDefault();
    if (card.title.trim()) await save(card);
  }}>
    <h3>{initial ? t.editCard : t.newCard}</h3>
    <fieldset className="vtt-reference-form" disabled={disabled}>
      <label>{t.title}<input autoFocus required value={card.title}
        onChange={event => setCard({...card, title: event.currentTarget.value})}/></label>
      <label>{t.type}
        <select aria-label={t.type} value={card.type}
          onChange={event => {
            const type = event.currentTarget.value as ReferenceCard['type'];
            setCard({...card, type, crowsEquipment: type === 'item' ? card.crowsEquipment : undefined});
          }}>
          {referenceTypes.map(type => <option value={type} key={type}>{t[type]}</option>)}
        </select>
      </label>
      {crows && card.type === 'item' && <label>{ru ? 'Снаряжение Crows' : 'Crows equipment'}
        <select aria-label={ru ? 'Снаряжение Crows' : 'Crows equipment'} value={card.crowsEquipment ?? ''} onChange={event =>
          setCard({...card, crowsEquipment:(event.currentTarget.value || undefined) as ReferenceCard['crowsEquipment']})}>
          <option value="">{ru ? 'Обычный предмет' : 'Ordinary item'}</option>
          <option value="wearable">{ru ? 'Носимый магический предмет' : 'Wearable magic item'}</option>
          <option value="armor">{ru ? 'Броня' : 'Armor'}</option>
        </select>
      </label>}
      <label>{t.text}<textarea rows={4} value={card.text}
        onChange={event => setCard({...card, text: event.currentTarget.value})}/></label>
      <label className="vtt-reference-check">
        <input type="checkbox" checked={card.public} onChange={event => setCard({...card, public: event.currentTarget.checked})}/>
        {t.publicCard}
      </label>
      {sections.map((section, index) => <fieldset key={section.id} className="vtt-reference-form">
        <legend>{t.section} {index + 1}</legend>
        <label>{t.title}<input required value={section.title} onChange={event => {
          const title = event.currentTarget.value;
          setCard({...card, sections:sections.map(item => item.id === section.id ? {...item, title} : item)});
        }}/></label>
        <label>{t.text}<textarea rows={3} value={section.text} onChange={event => {
          const text = event.currentTarget.value;
          setCard({...card, sections:sections.map(item => item.id === section.id ? {...item, text} : item)});
        }}/></label>
        <button type="button" className="secondary"
          onClick={() => setCard({...card, sections:sections.filter(item => item.id !== section.id)})}>{t.removeSection}</button>
      </fieldset>)}
      <button type="button" className="secondary" onClick={() => setCard({...card, sections:[
        ...sections, {id:crypto.randomUUID(), title:'', text:''}
      ]})}>{t.newSection}</button>
      <div className="vtt-reference-actions">
        <button type="submit">{t.save}</button>
        <button type="button" className="secondary" onClick={cancel}>{t.cancel}</button>
      </div>
    </fieldset>
  </form>;
}

type UnboundLink = {source: BindingSource; sourceTitle: string; link: TableLink};

function unboundTableLinks(library: ReferenceLibrary): UnboundLink[] {
  return [
    ...library.cards.flatMap(card => card.tableLink && !card.tableLink.id
      ? [{source: {kind: 'card' as const, id: card.id}, sourceTitle: card.title, link: card.tableLink}] : []),
    ...library.tables.flatMap(table => table.rows.flatMap((row, index) => row.tableLink && !row.tableLink.id
      ? [{source: {kind: 'row' as const, id: row.id, tableId: table.id},
        sourceTitle: `${table.title} · ${index + 1}`, link: row.tableLink}] : [])),
  ];
}

function ReferenceFiles({library, t, language, disabled, onAction, download}: Omit<ReferenceProps, 'disabled' | 'onAction'> & {
  t: Labels;
  disabled: boolean;
  onAction: (action: ReferenceAction) => Promise<boolean>;
}) {
  const [checked, setChecked] = useState<string[]>([]);
  const [invalid, setInvalid] = useState<string>();
  const [priorIds, setPriorIds] = useState<Set<string>>();
  const bindings = useRef<HTMLDetailsElement>(null);
  const unbound = unboundTableLinks(library);
  const linkedIds = new Set(library.tables.flatMap(table => table.rows.flatMap(row => row.cardId ? [row.cardId] : [])));
  const linkedCards = library.cards.filter(card => linkedIds.has(card.id));
  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || disabled) return;
    let payload: {tables?: Array<{rows?: ReferenceRow[]}>} | undefined;
    let validated;
    try {
      payload = JSON.parse(await file.text());
      validated = readReferenceTablesFile(payload);
    } catch (error) {
      const tables = Array.isArray(payload?.tables) ? payload.tables : [];
      const issue = tables.map(table => Array.isArray(table?.rows) && table.rows.every(row => row?.id && typeof row.id === 'string'
        && (row.text === undefined || typeof row.text === 'string')) ? tableValidationIssue(error, table.rows, t) : undefined).find(Boolean);
      setInvalid(issue ?? t.unavailableFile);
      return;
    }
    setInvalid(undefined);
    const existingTables = new Set(library.tables.map(table => table.id));
    if (await onAction({kind: 'reference-import', file: validated})) {
      setPriorIds(existingTables);
      if (bindings.current) bindings.current.open = true;
    }
  };
  return <>
    <details className="vtt-reference-panel vtt-reference-files">
      <summary>{t.files}</summary>
      {linkedCards.length > 0 && <fieldset className="vtt-reference-form" disabled={disabled}>
        <legend>{t.chooseCards}</legend>
        {linkedCards.map(card => <label className="vtt-reference-check" key={card.id}>
          <input type="checkbox" checked={checked.includes(card.id)} onChange={event => {
            const selected = event.currentTarget.checked;
            setChecked(previous => selected ? [...previous, card.id] : previous.filter(id => id !== card.id));
          }}/>{card.title}
        </label>)}
      </fieldset>}
      <div className="vtt-reference-actions">
        <button type="button" className="secondary" data-vtt-reference-export
          disabled={disabled || library.tables.length === 0} onClick={() => {
          const content = exportReferenceTables(library, checked);
          const blob = new Blob([JSON.stringify(content, null, 2)], {type: 'application/json'});
          download(blob, 'hexcrawl-reference-tables.json');
        }}>{t.download}</button>
        <label>{t.import}<input type="file" accept=".json,application/json" disabled={disabled}
          data-vtt-reference-import onChange={event => void readFile(event)}/></label>
      </div>
      {invalid && <small role="alert">{invalid}</small>}
    </details>
    <details className="vtt-reference-panel vtt-reference-files" ref={bindings} hidden={unbound.length === 0}>
      <summary>{t.bindings} ({unbound.length})</summary>
      {unbound.map(({source, sourceTitle, link}) => {
        const matches = link.title ? getReferenceTableCandidates(library, link.title) : [];
        const tables = matches.length > 0 ? matches : library.tables;
        const key = `${source.kind}-${source.tableId ?? ''}-${source.id}`;
        return <form className="vtt-reference-form" key={key} onSubmit={async event => {
          event.preventDefault();
          const targetId = new FormData(event.currentTarget).get('target');
          if (typeof targetId === 'string' && targetId) await onAction({kind: 'reference-bind-table', source, targetId});
        }}>
          <p>{t.source}: {sourceTitle}</p>
          <p>{t.tableLink}: {link.title || t.tableUnavailable}</p>
          <label>{t.target}
            <select aria-label={t.target} name="target" defaultValue="" required disabled={disabled || tables.length === 0}>
              <option value="">{t.selectTable}</option>
              {tables.map((table, index) => {
                const origin = priorIds
                  ? priorIds.has(table.id)
                    ? language === 'ru' ? 'в кампании' : 'in campaign'
                    : language === 'ru' ? 'из файла' : 'from file'
                  : '';
                const suffix = matches.length > 1 ? ` · ${index + 1}${origin ? ` · ${origin}` : ''}` : '';
                return <option value={table.id} key={table.id}>{table.title} · {t[table.method]}{suffix}</option>;
              })}
            </select>
          </label>
          <div className="vtt-reference-actions">
            <button type="submit" disabled={disabled || tables.length === 0}>{t.bind}</button>
            <button type="button" className="secondary" onClick={() => {
              if (bindings.current) bindings.current.open = false;
            }}>{t.deferBinding}</button>
          </div>
        </form>;
      })}
    </details>
  </>;
}

function ReferenceLastResult({result, card, t, disabled, openCard, publish, tableLink}: {
  result: ReferenceResult;
  card?: ReferenceCard;
  t: Labels;
  disabled: boolean;
  openCard: (id: string, origin: HTMLButtonElement) => void;
  publish: () => void;
  tableLink: (link: TableLink) => ReactNode;
}) {
  const published = result.publication?.delivered;
  const text = result.fallback === 'missing-row' ? t.missingRow
    : result.fallback === 'card-unavailable' ? t.unavailable : result.text;
  return <section className="vtt-reference-panel" data-vtt-reference-result data-result-id={result.id}>
    <h3>{t.result}</h3>
    <p aria-live="polite">
      {result.faces.length > 0 && <strong>{result.faces.join(' → ')} · </strong>}
      {text}
    </p>
    <p className="vtt-reference-status">{published ? t.public : t.onlyMaster}</p>
    <div className="vtt-reference-actions">
      {card && <button type="button" className="secondary" data-vtt-reference-open-card
        onClick={event => openCard(card.id, event.currentTarget)}>{t.openCard}</button>}
      {result.tableLink && tableLink(result.tableLink)}
      {!published && <button type="button" className="secondary" disabled={disabled} data-vtt-reference-publish onClick={publish}>
        {result.publication ? t.retryPublish : t.publish}
      </button>}
    </div>
  </section>;
}

function audience(ids: string[] = [], open: boolean, id?: string) {
  if (!id) return {readable:open, readerIds:[]};
  const next = new Set(ids);
  if (open) next.add(id);
  else next.delete(id);
  return {readable:false, readerIds:[...next]};
}

export function VttReferenceLibrary({players = [], language, library, onAction, disabled = false, download, requestedCard, returnToOrigin, crows, classic, navigation}: ReferenceProps) {
  const t = referenceLabels[language];
  const restoredFrom = useRef<WorkspaceNavigation>();
  const [restoredNavigation, setRestoredNavigation] = useState<WorkspaceNavigation>();
  const [selectedId, selectTable] = useState('');
  const [itemQuery,setItemQuery]=useState('');
  const [lookupChoice, selectLookupChoice] = useState<{tableId: string; version: number; rowId: string}>();
  const tablePicker = useRef<HTMLSelectElement>(null);
  const newTableButton = useRef<HTMLButtonElement>(null);
  const returnTableFocus = useRef(false);
  const [tableForm, setTableForm] = useState<ReferenceTable | 'new'>();
  const [cardForm, setCardForm] = useState<ReferenceCard | 'new'>();
  const [openCardId, setOpenCardId] = useState<string>();
  const [trail, setTrail] = useState<{kind: 'card' | 'table'; id: string; origin: HTMLElement; top?: number}[]>([]);
  const [override, setOverride] = useState<{tableId: string; visibility: 'master' | 'public'}>();
  const [failedRoll, setFailedRoll] = useState<Roll>();
  const [requestPending, setRequestPending] = useState(false);
  const [operationError, setOperationError] = useState<'operationError' | 'cardConflict'>();
  const resultOrigin = useRef<HTMLElement>();
  const resultViewport = useRef<{element: HTMLElement; top: number}>();
  const detailTitle = useRef<HTMLHeadingElement>(null);
  const previewTitle = useRef<HTMLHeadingElement>(null);
  const openedRequest = useRef<ReferenceProps['requestedCard']>();
  const requestOrigin = useRef<{request: NonNullable<ReferenceProps['requestedCard']>; previous?: string}>();
  const locked = disabled || requestPending;
  const [query, setQuery] = useState('');
  const [filtersOpen,setFiltersOpen] = useState(false);
  const listTop = useRef<number>();
  const currentGame: ReferenceTable['gameId'] = crows ? 'crows' : classic ? 'classic' : undefined;
  const [gameFilter, setGameFilter] = useState(currentGame ? 'current' : '');
  const compatible = (item: ReferenceTable) =>
    !currentGame || !item.gameId || item.gameId === 'common' || item.gameId === currentGame;
  const [typeFilter, setTypeFilter] = useState('');
  const systemTables = useMemo(() => new Set(crows ? crowPT3ReferenceLibrary(language).tables : []), [crows, language]);
  // Keep the system table namespace separate even if an imported campaign reuses an ID.
  const browseTables = [...library.tables, ...systemTables];
  const tableKey = (item: ReferenceTable) => (systemTables.has(item) ? 'system:' : 'campaign:') + item.id;
  const matches = browseTables.filter(item =>
    (!gameFilter || (gameFilter === 'current' ? compatible(item) : gameFilter === (item.gameId ?? 'unspecified'))) &&
    (!typeFilter || typeFilter === (item.kindId ?? 'unspecified')) &&
    item.title.toLocaleLowerCase(language).includes(query.trim().toLocaleLowerCase(language)));
  useEffect(() => {
    if (tableForm || locked || !returnTableFocus.current) return;
    returnTableFocus.current = false;
    const picker = tablePicker.current;
    (picker && !picker.disabled ? picker : newTableButton.current)?.focus();
  }, [tableForm, locked]);
  const finishTableForm = () => {
    returnTableFocus.current = true;
    setTableForm(undefined);
  };
  const gameLabel = (id?: ReferenceTable['gameId']) => id ? games[language][referenceTableGames.indexOf(id)] : t.noGame;
  const typeLabel = (id?: ReferenceTable['kindId']) => id ? purposes[language][referenceTablePurposes.indexOf(id)] : t.noType;
  const metadata = (item: ReferenceTable) => gameLabel(item.gameId) + ' · ' + typeLabel(item.kindId);
  const titleKey = (item: ReferenceTable) => item.title.trim().toLocaleLowerCase(language);
  const optionLabel = (item: ReferenceTable) => {
    const same = browseTables.filter(other => titleKey(other) === titleKey(item));
    const badge = systemTables.has(item) ? ' · ' + t.systemTable : '';
    if (same.length < 2) return item.title + badge;
    const category = same.filter(other => metadata(other) === metadata(item));
    const format = category.filter(other => other.method === item.method && other.usage === item.usage);
    return item.title + ' · ' + metadata(item) +
      (category.length > 1 ? ' · ' + t[item.method] + (item.usage === 'dual' ? ' + ' + t.chooseEntry : '') : '') +
      (format.length > 1 ? ' · ' + item.id : '') + badge;
  };
  const table = matches.find(item => tableKey(item) === selectedId) ?? matches[0];
  const systemTable = Boolean(table && systemTables.has(table));
  const itemTable=systemTable&&table?.id===crowPT3TableIds.starterItems;
  const itemKey=itemQuery.trim().toLocaleLowerCase(language);
  const visibleTable=itemTable&&table&&itemKey?{...table,rows:table.rows.filter(row=>
    [row.text,crowPT3ItemSource(row.id,language==='ru'?'en':'ru')?.name].some(value=>value?.toLocaleLowerCase(language).includes(itemKey))
  )}:table;
  const chosenRow = table?.usage && lookupChoice?.tableId === tableKey(table) && lookupChoice.version === table.version
    ? table.rows.find(row => row.id === lookupChoice.rowId) : undefined;
  const validTrail = trail.findIndex(entry => !(entry.kind === 'table' ? library.tables : library.cards).some(item => item.id === entry.id));
  const previewEntry = validTrail < 0 ? trail[trail.length - 1] : trail[validTrail - 1];
  useEffect(() => {
    if (validTrail >= 0) setTrail(previous => previous.slice(0, validTrail));
  }, [validTrail]);
  const card = library.cards.find(item => item.id === openCardId);
  useEffect(() => {
    if (!navigation || restoredFrom.current === navigation) return;
    restoredFrom.current = navigation;
    const saved = navigation.reference();
    if (saved?.table && browseTables.some(item => tableKey(item) === saved.table)) selectTable(saved.table);
    if (saved?.disclosure) setFiltersOpen(true);
    if (saved?.game && (['current','unspecified', ...referenceTableGames] as string[]).includes(saved.game)) setGameFilter(saved.game);
    if (saved?.game === '') setGameFilter('');
    if (saved?.kind && (['unspecified', ...referenceTablePurposes] as string[]).includes(saved.kind)) setTypeFilter(saved.kind);
    if (saved?.query) setQuery(saved.query);
    if (saved?.itemQuery) setItemQuery(saved.itemQuery);
    listTop.current = saved?.listTop;
    if (!requestedCard && saved?.card && library.cards.some(item => item.id === saved.card)) setOpenCardId(saved.card);
    setRestoredNavigation(navigation);
  }, [navigation]);
  useEffect(() => {
    if (navigation && restoredNavigation === navigation) {
      const allowedTable = browseTables.some(item => tableKey(item) === selectedId);
      navigation.setReference({table: allowedTable ? selectedId : undefined, card:card?.id,
        game:gameFilter, kind:typeFilter, disclosure:filtersOpen, listTop:listTop.current,
        query:query.trim() || undefined,
        itemQuery:itemQuery.trim() || undefined});
    }
  }, [navigation,restoredNavigation,selectedId,card?.id,table?.id,gameFilter,typeFilter,query,itemQuery,filtersOpen]);
  const result = systemTable ? undefined : library.results.reduce<ReferenceResult | undefined>((latest, item) =>
    item.tableId === table?.id ? item : latest, undefined);
  const resultCard = result?.cardId ? library.cards.find(item => item.id === result.cardId) : undefined;
  const visibility = table && override?.tableId === table.id ? override.visibility : table?.public ? 'public' : 'master';

  useEffect(() => {
    if (!requestedCard || openedRequest.current === requestedCard || cardForm || tableForm) return;
    openedRequest.current = requestedCard;
    if (library.cards.some(card => card.id === requestedCard.id)) {
      requestOrigin.current = {request:requestedCard,previous:openCardId};
      setTrail([]);
      setOpenCardId(requestedCard.id);
    }
  }, [requestedCard, cardForm, tableForm, library.cards]);

  useEffect(() => {
    if (previewEntry) previewTitle.current?.focus();
    else if (openCardId && !cardForm) detailTitle.current?.focus();
  }, [cardForm, openCardId, previewEntry]);

  const action = async (operation: ReferenceAction) => {
    if (locked) return false;
    setRequestPending(true);
    setOperationError(undefined);
    try {
      const accepted = Boolean(await onAction(operation));
      if (!accepted) setOperationError('operationError');
      return accepted;
    } catch (error) {
      setOperationError(error instanceof Error && 'code' in error && error.code === 'card-version'
        ? 'cardConflict' : 'operationError');
      return false;
    } finally {
      setRequestPending(false);
    }
  };

  const roll = async (operation: Roll) => {
    if (locked) return;
    const accepted = await action(operation);
    setFailedRoll(accepted ? undefined : operation);
  };

  const openCard = (id: string, origin: HTMLElement) => {
    requestOrigin.current = undefined;
    resultOrigin.current = origin;
    const element = origin.closest<HTMLElement>('.side-panel');
    resultViewport.current = element ? {element, top:element.scrollTop} : undefined;
    if (element) listTop.current = element.scrollTop;
    setOpenCardId(id);
    setCardForm(undefined);
  };

  const openRelated = (kind: 'card' | 'table', id: string, origin: HTMLElement) => {
    const top = origin.closest<HTMLElement>('.side-panel')?.scrollTop;
    setTrail(previous => [...previous, {kind, id, origin, top}]);
  };
  const returnRelated = () => {
    const entry = previewEntry;
    setTrail(previous => previous.slice(0, -1));
    requestAnimationFrame(() => {
      if (!entry?.origin.isConnected || entry.origin.closest('[hidden]')) return;
      const panel = entry.origin.closest<HTMLElement>('.side-panel');
      if (panel && entry.top !== undefined) panel.scrollTop = entry.top;
      entry.origin.focus({preventScroll:true});
    });
  };
  const tableLink = (link: TableLink) => {
    const target = library.tables.find(item => item.id === link.id);
    return target ? <button type="button" className="secondary" data-vtt-reference-open-table onClick={event => {
      openRelated('table', target.id, event.currentTarget);
    }}>{target.title}</button> : <small className="vtt-reference-status">{link.title || t.tableUnavailable}</small>;
  };

  const closeCard = () => {
    const external = requestOrigin.current;
    requestOrigin.current = undefined;
    if (external && external.request === requestedCard && returnToOrigin?.()) {
      setOpenCardId(external.previous);
      setCardForm(undefined);
      return;
    }
    setOpenCardId(undefined);
    setCardForm(undefined);
    requestAnimationFrame(() => {
      const viewport = resultViewport.current;
      if (viewport) viewport.element.scrollTop = viewport.top;
      else {
        const panel = tablePicker.current?.closest<HTMLElement>('.side-panel');
        if (panel && listTop.current !== undefined) panel.scrollTop = listTop.current;
      }
      resultOrigin.current?.focus({preventScroll: true});
    });
  };

  return <div className="vtt-reference-library" data-vtt-reference-library aria-busy={requestPending}>
    <div className="vtt-reference-content" hidden={Boolean(card || cardForm || previewEntry)}>
      {classic && !tableForm && <CompendiumItems language={language}/> }
      <div className="vtt-reference-actions vtt-reference-picker">
        <label>{t.tables}
          <select ref={tablePicker} aria-label={t.tables} value={table ? tableKey(table) : ''} disabled={locked || Boolean(tableForm) || matches.length === 0}
            data-vtt-reference-tables onChange={event => {
              selectTable(event.currentTarget.value);
              setOverride(undefined);
            }}>
            {matches.length === 0 && <option value="">{t.selectTable}</option>}
            {matches.map(item => <option value={tableKey(item)} key={tableKey(item)}>{optionLabel(item)}</option>)}
          </select>
        </label>
        <button ref={newTableButton} type="button" disabled={locked || Boolean(tableForm)} data-vtt-reference-new-table onClick={() => setTableForm('new')}>{t.newTable}</button>
      </div>
      <details className="vtt-reference-filters" open={filtersOpen} onToggle={event => setFiltersOpen(event.currentTarget.open)} hidden={Boolean(tableForm)}>
        <summary>{t.tableFilters}{(query || (gameFilter && gameFilter !== 'current') || typeFilter) && ' · ' +
          [query, gameFilter && gameFilter !== 'current' && (gameFilter === 'unspecified' ? t.noGame : gameLabel(gameFilter as ReferenceTable['gameId'])),
            typeFilter && (typeFilter === 'unspecified' ? t.noType : typeLabel(typeFilter as ReferenceTable['kindId']))].filter(Boolean).join(' · ')}</summary>
      <div className="vtt-reference-actions vtt-reference-filter-fields">
        <label>{t.tableSearch}<input type="search" value={query} onChange={event => setQuery(event.currentTarget.value)}/></label>
        <label>{t.game}<select aria-label={t.game} value={gameFilter} onChange={event => setGameFilter(event.currentTarget.value)}>
          {currentGame && <option value="current">{t.currentGame}</option>}
          <option value="">{t.allGames}</option><option value="unspecified">{t.noGame}</option>
          {referenceTableGames.map((id,i) => <option value={id} key={id}>{games[language][i]}</option>)}
        </select></label>
        <label>{t.tableType}<select aria-label={t.tableType} value={typeFilter} onChange={event => setTypeFilter(event.currentTarget.value)}>
          <option value="">{t.allTypes}</option><option value="unspecified">{t.noType}</option>
          {referenceTablePurposes.map((id,i) => <option value={id} key={id}>{purposes[language][i]}</option>)}
        </select></label>
      </div>
      </details>
      {!matches.length && !tableForm && <p role="status">{t.noTables}</p>}
      {tableForm && <ReferenceTableForm key={tableForm === 'new' ? 'new' : tableForm.id} t={t} language={language} cards={library.cards}
        initial={tableForm === 'new' ? undefined : tableForm} disabled={locked} cancel={finishTableForm}
        save={async saved => {
          const ok = await action({kind: 'reference-save-table', table: saved});
          if (ok) {
            selectTable('campaign:' + saved.id);
            if (!saved.title.toLocaleLowerCase(language).includes(query.trim().toLocaleLowerCase(language))) setQuery('');
            if (gameFilter === 'current') {
              if (!compatible(saved)) setGameFilter(saved.gameId ?? 'unspecified');
            } else if (gameFilter && gameFilter !== (saved.gameId ?? 'unspecified')) setGameFilter('');
            if (typeFilter && typeFilter !== (saved.kindId ?? 'unspecified')) setTypeFilter('');
            finishTableForm();
          }
          return ok;
        }}/>}
      {table && !tableForm && <div className="vtt-reference-layout">
        <section className="vtt-reference-panel" data-vtt-reference-table>
          <h3>{table.title}</h3>
          <p className="vtt-reference-status">
            {metadata(table)}{systemTable && (' · ' + t.systemTable)} · {t[table.method]}{table.sides?.length ? ' · ' + table.sides.map(sides => `d${sides}`).join(' → ') : ''}
          </p>
          {systemTable && table.id === crowPT3TableIds.backgrounds && <p>{t.generatorTable}</p>}
          {!systemTable && table.method !== 'lookup' && <div className="vtt-reference-actions">
            <button type="button" disabled={locked} data-vtt-reference-roll onClick={() =>
              void roll({kind: 'reference-roll', tableId: table.id, requestId: crypto.randomUUID(), visibility})}>{t.roll}</button>
            <label>{t.visibility}
              <select aria-label={t.visibility} value={visibility} disabled={locked} onChange={event =>
                setOverride({tableId: table.id, visibility: event.currentTarget.value === 'public' ? 'public' : 'master'})}>
                <option value="master">{t.onlyMaster}</option>
                <option value="public">{t.public}</option>
              </select>
            </label>
            {failedRoll?.tableId === table.id && <button type="button" disabled={locked} className="secondary"
              onClick={() => void roll(failedRoll)}>{t.retryRoll}</button>}
          </div>}
          {itemTable && <label>{language==='ru'?'Поиск вещей':'Find an item'}
            <input type="search" value={itemQuery} onChange={event=>setItemQuery(event.currentTarget.value)}/>
          </label>}
          <ReferenceEntries table={visibleTable??table} cards={library.cards} t={t} tableLink={tableLink} openCard={openCard}
            selected={chosenRow?.id} choose={table.usage ? rowId => selectLookupChoice({tableId:tableKey(table), version:table.version, rowId}) : undefined}/>
           {chosenRow && !itemTable && <output>{chosenRow.text}</output>}
          {chosenRow && itemTable && <CompendiumItems language={language} itemId={chosenRow.id}/>}
          {itemTable&&chosenRow&&<CrowItemOriginal id={chosenRow.id} language={language}/>}
          {!systemTable && <div className="vtt-reference-actions">
            <button type="button" className="secondary" disabled={locked} onClick={() => setTableForm(table)}>{t.editTable}</button>
            <button type="button" className="secondary" disabled={locked}
              onClick={() => void action({kind: 'reference-delete-table', tableId: table.id})}>{t.removeTable}</button>
          </div>}
        </section>
        {result && <ReferenceLastResult result={result} card={resultCard} t={t} disabled={locked} openCard={openCard}
          publish={() => void action({kind: 'reference-publish', resultId: result.id})} tableLink={tableLink}/>}
      </div>}
      <details hidden={Boolean(tableForm)} className="vtt-reference-panel vtt-reference-files">
        <summary>{t.cards}</summary>
        <div className="vtt-reference-actions">
          {library.cards.length > 0 && <CardSearch cards={library.cards} ru={language==='ru'}
            disabled={locked} drag choose={openCard}/>}
          <button type="button" className="secondary" disabled={locked} data-vtt-reference-new-card
            onClick={event => {
              resultOrigin.current = event.currentTarget;
              resultViewport.current = undefined;
              setCardForm('new');
            }}>{t.newCard}</button>
        </div>
      </details>
      {!tableForm && <>
    <details className="vtt-reference-panel">
      <summary>{t.baseCompendium}</summary>
      {baseCompendium[language].map(entry => <details key={entry.id}>
        <summary>{entry.title}</summary>
        <p className="vtt-reference-text">{entry.text}</p>
      </details>)}
    </details>
      <ReferenceFiles library={library} t={t} language={language} disabled={locked} onAction={action} download={download}/>
      </>}
    </div>
    {trail.slice(0, validTrail < 0 ? trail.length : validTrail).map((entry,index) => {
      const active = entry === previewEntry;
      const relatedTable = entry.kind === 'table' ? library.tables.find(item => item.id === entry.id) : undefined;
      const relatedCard = entry.kind === 'card' ? library.cards.find(item => item.id === entry.id) : undefined;
      return <section key={index} hidden={!active} className="vtt-reference-panel"
        data-vtt-reference-table-preview={relatedTable ? '' : undefined} data-vtt-reference-related-card={relatedCard ? '' : undefined}>
        <h3 ref={active ? previewTitle : undefined} tabIndex={-1}>{relatedTable?.title ?? relatedCard?.title}</h3>
        {relatedTable && <ReferenceEntries table={relatedTable} cards={library.cards} t={t} tableLink={tableLink}
          openCard={(id, origin) => openRelated('card', id, origin)}/>}
        {relatedCard && <>
          <p className="vtt-reference-text">{relatedCard.text}</p>
          {relatedCard.sections?.map(section => <section key={section.id}><h4>{section.title}</h4>
            <p className="vtt-reference-text">{section.text}</p></section>)}
          {relatedCard.tableLink && tableLink(relatedCard.tableLink)}
        </>}
        <div className="vtt-reference-actions"><button type="button" className="secondary" onClick={returnRelated}>{t.back}</button></div>
      </section>;
    })}
    <div className="vtt-reference-content" hidden={Boolean(previewEntry) || (!card && !cardForm)}>
      {cardForm ? <ReferenceCardForm key={cardForm === 'new' ? 'new' : cardForm.id} t={t} disabled={locked} crows={crows} language={language}
        initial={cardForm === 'new' ? undefined : cardForm}
        cancel={() => card ? setCardForm(undefined) : closeCard()}
        save={async saved => {
          const ok = await action({kind: 'reference-save-card', card: saved,
            expectedCard: cardForm === 'new' ? undefined : cardForm});
          if (ok) {
            setOpenCardId(saved.id);
            setCardForm(undefined);
          }
          return ok;
        }}/> : card && <section className="vtt-reference-panel" data-vtt-reference-card>
          <h3 {...cardDrag(card.id,locked)} ref={detailTitle} tabIndex={-1}>{card.title}</h3>
          <FieldAccess reference field="body" label={t[card.type]} ru={language==='ru'} players={players}
            disabled={locked} all={!!card.readable} ids={card.readerIds ?? []}
            change={(open,id) => action({kind:'reference-save-card', expectedCard:card,
              card:{...card,...audience(card.readerIds,open,id)}})}/>
          <p className="vtt-reference-text">{card.text}</p>
          {card.sections?.map(section => <section key={section.id} className="vtt-reference-panel">
            <FieldAccess reference field={'section-'+section.id} label={section.title} ru={language==='ru'}
              players={players} disabled={locked} all={!!section.readable} ids={section.readerIds ?? []}
              change={(open,id) => action({kind:'reference-save-card', expectedCard:card, card:{...card,
                sections:card.sections?.map(item => item.id === section.id
                  ? {...item,...audience(item.readerIds,open,id)} : item)
              }})}/>
            <p className="vtt-reference-text">{section.text}</p>
          </section>)}
          <div className="vtt-reference-actions">
            <button type="button" className="secondary" onClick={closeCard}>{t.back}</button>
            {card.tableLink && tableLink(card.tableLink)}
            <button type="button" className="secondary" disabled={locked} onClick={() => setCardForm(card)}>{t.editCard}</button>
            <button type="button" className="secondary" disabled={locked} onClick={async () => {
              if (await action({kind: 'reference-delete-card', cardId: card.id})) closeCard();
            }}>{t.removeCard}</button>
          </div>
        </section>}
    </div>
    {operationError && <small role="alert">{t[operationError]}</small>}
  </div>;
}
