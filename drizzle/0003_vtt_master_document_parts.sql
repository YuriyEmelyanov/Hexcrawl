CREATE TABLE vtt_master_document_parts (
  master_key TEXT NOT NULL,
  field TEXT NOT NULL CHECK (field IN ('authorSave', 'detachedMasterRecords')),
  document_id TEXT NOT NULL,
  part_index INTEGER NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (master_key, field, document_id, part_index)
);
--> statement-breakpoint
CREATE TRIGGER vtt_delete_unactivated_documents
AFTER DELETE ON vtt_room_launches
WHEN NOT EXISTS (SELECT 1 FROM vtt_rooms WHERE master_key = OLD.master_key)
BEGIN
  DELETE FROM vtt_master_document_parts WHERE master_key = OLD.master_key;
END;
