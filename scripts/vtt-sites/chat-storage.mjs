import {chatRetentionMs, createChatRelay} from '../vtt-preview/chat-relay.mjs';

const pruneExpiredEvents = `
  WITH pending AS MATERIALIZED (
    SELECT room_key, (
      SELECT json_group_array(json(value)) FROM (
        SELECT event.value
        FROM json_each(vtt_chat.state, '$.events') AS event
        WHERE json_extract(event.value, '$.at') > ?
        ORDER BY CAST(event.key AS INTEGER)
      )
    ) AS events
    FROM vtt_chat
    WHERE expires_at <= ?
  )
  UPDATE vtt_chat
  SET revision = revision + 1,
      state = json_set(state, '$.events', json(pending.events)),
      expires_at = (
        SELECT MIN(json_extract(value, '$.at')) FROM json_each(pending.events)
      ) + ?
  FROM pending
  WHERE vtt_chat.room_key = pending.room_key
`;

export async function chatTransaction(db, key, action) {
  const now = Date.now();
  // Any chat request clears individually expired payloads without touching profiles or cursors.
  await db.prepare(pruneExpiredEvents).bind(now - chatRetentionMs, now, chatRetentionMs).run();
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await db.prepare('SELECT revision, state FROM vtt_chat WHERE room_key = ?').bind(key).first();
    const previous = row ? JSON.parse(row.state) : undefined;
    const relay = createChatRelay({epoch:key, periodic:false});
    relay.restore(key, previous);
    const result = action(relay, previous?.proposalAuthor);
    if (!result) return null;
    const snapshot = relay.snapshot(key);
    if (!snapshot) return result.value;
    const next = {...snapshot, proposalAuthor:result.proposalAuthor ?? previous?.proposalAuthor};
    const expires = next.events.length ? Math.min(...next.events.map(event => event.at)) + chatRetentionMs : null;
    const state = JSON.stringify(next);
    if (row?.state === state) return result.value;
    const statement = row
      ? db.prepare('UPDATE vtt_chat SET revision = revision + 1, expires_at = ?, state = ? WHERE room_key = ? AND revision = ?')
          .bind(expires,state,key,row.revision)
      : db.prepare('INSERT OR IGNORE INTO vtt_chat (room_key, revision, expires_at, state) VALUES (?, 1, ?, ?)')
          .bind(key,expires,state);
    if ((await statement.run()).meta.changes === 1) return result.value;
  }
  throw Error('Concurrent chat updates');
}
