CREATE INDEX order_items_cover_snapshot_idx
  ON order_items (mangadex_id, cover_url_snapshot)
  WHERE cover_url_snapshot IS NOT NULL;
