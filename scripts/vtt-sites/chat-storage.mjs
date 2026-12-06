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

async function pruneAgedEvents(db, now) {
  await db.prepare(pruneExpiredEvents).bind(now - chatRetentionMs, now, chatRetentionMs).run();
}

// The runtime can invoke this without a room or browser request. Atomically
// recheck live leases so a concurrent join cannot lose its current events.
export async function sweepExpiredChat(db, now = Date.now()) {
  await db.prepare(`
    UPDATE vtt_chat
    SET revision = revision + 1, expires_at = NULL,
        state = json_set(state, '$.events', json('[]'))
    WHERE expires_at IS NOT NULL AND json_type(state, '$.presence') = 'array'
      AND NOT EXISTS (
        SELECT 1 FROM json_each(vtt_chat.state, '$.presence') AS connection
        WHERE json_extract(connection.value, '$.until') > ?
          AND coalesce(json_extract(connection.value, '$.closed'), 0) = 0
      )
  `).bind(now).run();
  await pruneAgedEvents(db, now);
}

export async function chatTransaction(db, key, action, guestPath) {
  await pruneAgedEvents(db, Date.now());
  const guestGuard = guestPath ? ' AND EXISTS (SELECT 1 FROM vtt_rooms WHERE player_path = ?)' : '';
  const guestBindings = guestPath ? [guestPath] : [];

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
      ? db.prepare('UPDATE vtt_chat SET revision = revision + 1, expires_at = ?, state = ? WHERE room_key = ? AND revision = ?' + guestGuard)
          .bind(expires,state,key,row.revision,...guestBindings)
      : db.prepare('INSERT OR IGNORE INTO vtt_chat (room_key, revision, expires_at, state) SELECT ?, 1, ?, ? WHERE 1=1' + guestGuard)
          .bind(key,expires,state,...guestBindings);
    if ((await statement.run()).meta.changes === 1) return result.value;
    if (guestPath && !await db.prepare('SELECT 1 FROM vtt_rooms WHERE player_path = ?').bind(guestPath).first()) return null;
  }
  throw Error('Concurrent chat updates');
}
