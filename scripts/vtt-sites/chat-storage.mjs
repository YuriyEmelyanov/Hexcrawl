import {createChatRelay} from '../vtt-preview/chat-relay.mjs';

export async function chatTransaction(db, key, action) {
  const now = Date.now();
  // Retain cursors and profiles, but discard expired message payloads on activity.
  await db.prepare("UPDATE vtt_chat SET revision = revision + 1, expires_at = NULL, state = json_set(state, '$.events', json('[]')) WHERE expires_at <= ?")
    .bind(now).run();
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await db.prepare('SELECT revision, state FROM vtt_chat WHERE room_key = ?').bind(key).first();
    const previous = row ? JSON.parse(row.state) : undefined;
    const relay = createChatRelay({epoch:key, periodic:false});
    relay.restore(key, previous);
    const result = action(relay, previous?.proposalAuthor);
    if (!result) return null;
    const snapshot = relay.snapshot(key);
    if (!snapshot) return result.value;
    const next = {...snapshot, proposalAuthor:result.proposalAuthor};
    const expires = next.events.length ? next.events.at(-1).at + 120_000 : null;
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
