ALTER TABLE payments
  ADD COLUMN provider TEXT NOT NULL DEFAULT 'juntos_se_faz'
    CHECK (provider IN ('juntos_se_faz', 'local_test'));

ALTER TABLE payments DROP CONSTRAINT payments_check;
ALTER TABLE payments ADD CONSTRAINT payments_state_data_check CHECK (
  (state = 'created' AND provider_payment_id IS NOT NULL AND (
    (provider = 'juntos_se_faz' AND pix_code IS NOT NULL)
    OR (provider = 'local_test' AND pix_code IS NULL)
  ))
  OR (state IN ('creating', 'unknown') AND provider_payment_id IS NULL AND pix_code IS NULL)
);
