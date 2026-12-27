import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const datePattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/;
const supportedUse = new Set(['campaign_preparation', 'trial', 'used_in_game', 'actual_play']);
const reviewedUse = new Set([...supportedUse, 'confirmed_creation_stage_unknown']);
const eventKey = row => [row.source_id, pairKey(row)].join('|');
const pairKey = row => [row.author.toLowerCase(), row.tool_id].join('|');

export function readCsv(input) {
  const rows = [];
  let values = [];
  let cell = '';
  let quoted = false;
  for (let pos = 0; pos < input.length; pos++) {
    const char = input[pos];
    if (char === '"' && quoted && input[pos + 1] === '"') {
      cell += '"';
      pos++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (!quoted && (char === ',' || char === '\n')) {
      values.push(cell);
      cell = '';
      if (char === '\n') {
        rows.push(values);
        values = [];
      }
    } else if (char !== '\r' || quoted) {
      cell += char;
    }
  }
  if (quoted) throw new Error('Unterminated quoted CSV field');
  if (values.length || cell) rows.push([...values, cell]);
  const header = rows.shift();
  if (!header?.length) throw new Error('Expected an evidence CSV header');
  return rows.map((row, index) => {
    if (row.length !== header.length) throw new Error(`Wrong column count at CSV row ${index + 2}`);
    return Object.fromEntries(header.map((name, col) => [name, row[col]]));
  });
}

const csvCell = value => /[,"\r\n]/.test(String(value)) ? '"' + String(value).replaceAll('"', '""') + '"' : String(value);
export function writeCsv(header, rows) {
  return [header, ...rows].map(row => row.map(csvCell).join(',')).join('\n') + '\n';
}

function rank(rows, names) {
  const authors = new Map();
  for (const {tool_id, author} of rows) {
    if (!authors.has(tool_id)) authors.set(tool_id, new Set());
    authors.get(tool_id).add(author.toLowerCase());
  }
  const counts = [...authors.values()].map(values => values.size);
  const ranks = [...authors].map(([id, values]) => {
    const total = values.size;
    return [id, names.get(id) ?? id, total,
      counts.filter(value => value > total).length + 1,
      counts.filter(value => value >= total).length];
  });
  ranks.sort((first, second) => second[2] - first[2] || first[0].localeCompare(second[0]));
  return {pairs: counts.reduce((sum, n) => sum + n, 0), tools: ranks.length, ranks};
}

export function buildViews(rows, rules, names, start, end) {
  if (!/^\d{4}-\d{2}-01$/.test(start) || !/^\d{4}-\d{2}-01$/.test(end) || start >= end) {
    throw new Error('Expected half-open calendar month bounds in UTC');
  }
  const months = [];
  const cursor = new Date(start + 'T00:00:00Z');
  while (cursor.toISOString().slice(0, 10) < end) {
    months.push(cursor.toISOString().slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  const creatorPairs = new Set(rules.author_tool_creator_keys);
  const hold = new Map(rules.review_queue.map(row => [eventKey({...row, source_id: row.id}), row.reason]));
  const reviewedEvents = [
    ...(rules.verified_legacy_independent_events ?? []),
    ...(rules.verified_independent_events ?? []),
  ];
  const approved = new Map(reviewedEvents.map(row => [eventKey(row), row.activity]));
  const disposition = {};
  const creatorFiltered = [];
  const confirmedMinimum = [];
  for (const row of rows) {
    if (!row.author || !row.tool_id || !row.source_id || !datePattern.test(row.date_utc) || !Number.isFinite(Date.parse(row.date_utc))) {
      throw new Error(`Invalid evidence identity or UTC date: ${row.source_id}`);
    }
    const day = row.date_utc.slice(0, 10);
    if (day < start || day >= end) continue;
    let outcome = 'usable';
    const dayOnly = row.date_utc.length === 10;
    const sourceKey = eventKey(row);
    const isCreator = creatorPairs.has(pairKey(row)) || ['creator', 'creator_case', 'creator_evidence'].includes(row.use_stage);
    if (isCreator) outcome = 'creator_case';
    else if (hold.has(sourceKey)) outcome = hold.get(sourceKey);
    else if (dayOnly) outcome = 'unknown_utc_time';
    else if (row.use_stage === 'recommendation') outcome = 'recommendation_only';
    else if (reviewedUse.has(approved.get(sourceKey))) outcome = 'usable';
    else if (row.source_phase === 'baseline') outcome = 'legacy_role_pending';
    else if (row.source_phase !== 'baseline' && !supportedUse.has(row.use_stage)) outcome = 'use_stage_pending';
    if (!isCreator) creatorFiltered.push(row);
    if (outcome === 'usable') confirmedMinimum.push(row);
    disposition[outcome] = (disposition[outcome] ?? 0) + 1;
  }
  const summarize = data => ({
    annual: rank(data, names),
    monthly: Object.fromEntries(months.map(month => [month, rank(data.filter(row => row.date_utc.startsWith(month)), names)])),
  });
  return {
    filtered_creator_cases: summarize(creatorFiltered),
    confirmed_minimum: summarize(confirmedMinimum),
    counts_by_disposition: disposition,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , evidencePath, rulesPath, registryPath, targetPrefix] = process.argv;
  if (!targetPrefix) throw new Error('Usage: node rank-independent.mjs evidence.csv policy.json registry.json output-prefix');
  const evidence = readCsv(fs.readFileSync(evidencePath, 'utf8'));
  const rules = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
  const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  const names = new Map(registry.entries.map(row => [row.id, row.name]));
  if (registry.owner_product) names.set(registry.owner_product.id, registry.owner_product.name);
  const output = buildViews(evidence, rules, names, rules.start, rules.end_exclusive);
  const rankColumns = ['tool_id', 'tool', 'unique_author_tool_pairs', 'rank_min', 'rank_max', 'coverage_status'];
  for (const kind of ['filtered_creator_cases', 'confirmed_minimum']) {
    const view = output[kind];
    fs.writeFileSync(`${targetPrefix}-${kind}-annual.csv`, writeCsv(rankColumns, view.annual.ranks.map(row => [...row, kind])));
    const monthly = Object.entries(view.monthly).flatMap(([month, day]) => day.ranks.map(row => [month, ...row, kind]));
    fs.writeFileSync(`${targetPrefix}-${kind}-monthly.csv`, writeCsv(['month_utc', ...rankColumns], monthly));
  }
  fs.writeFileSync(`${targetPrefix}-summary.json`, JSON.stringify(output, null, 2) + '\n');
}
