CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  amount BIGINT NOT NULL CHECK (amount BETWEEN 1 AND 9007199254740991),
  state TEXT NOT NULL CHECK (state IN ('creating', 'created', 'unknown')),
  provider_payment_id TEXT UNIQUE,
  pix_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (state = 'created' AND provider_payment_id IS NOT NULL AND pix_code IS NOT NULL)
    OR (state IN ('creating', 'unknown') AND provider_payment_id IS NULL AND pix_code IS NULL)
  )
);
