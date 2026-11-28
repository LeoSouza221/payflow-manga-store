CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'paid', 'payment_failed', 'cancelled')),
  subtotal_amount BIGINT NOT NULL CHECK (subtotal_amount BETWEEN 0 AND 9007199254740991),
  total_amount BIGINT NOT NULL CHECK (total_amount BETWEEN 0 AND 9007199254740991),
  currency CHAR(3) NOT NULL DEFAULT 'BRL' CHECK (currency = 'BRL'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX orders_user_created_idx ON orders(user_id, created_at DESC, id);
CREATE INDEX orders_status_idx ON orders(status);

CREATE TABLE order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  mangadex_id UUID NOT NULL,
  title_snapshot TEXT NOT NULL CHECK (length(trim(title_snapshot)) > 0),
  cover_url_snapshot TEXT,
  unit_price BIGINT NOT NULL CHECK (unit_price BETWEEN 0 AND 9007199254740991),
  quantity BIGINT NOT NULL CHECK (quantity BETWEEN 1 AND 9007199254740991),
  subtotal_amount BIGINT NOT NULL CHECK (subtotal_amount BETWEEN 0 AND 9007199254740991),
  UNIQUE (order_id, mangadex_id),
  CHECK (subtotal_amount = unit_price * quantity)
);
