UPDATE vtt_chat
SET expires_at = (
  SELECT MIN(json_extract(value, '$.at')) FROM json_each(vtt_chat.state, '$.events')
) + 120000;
