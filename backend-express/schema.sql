CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY, email varchar(255) NOT NULL UNIQUE,
  username varchar(100) UNIQUE, full_name varchar(255) NOT NULL,
  password_hash varchar(255) NOT NULL, avatar_id integer,
  is_active boolean NOT NULL DEFAULT true, last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS roles (
  id serial PRIMARY KEY, code varchar(50) NOT NULL UNIQUE, name varchar(100) NOT NULL
);
CREATE TABLE IF NOT EXISTS permissions (
  id serial PRIMARY KEY, code varchar(100) NOT NULL UNIQUE, description varchar(255) NOT NULL
);
CREATE TABLE IF NOT EXISTS user_roles (
  user_id integer REFERENCES users ON DELETE CASCADE,
  role_id integer REFERENCES roles ON DELETE CASCADE,
  PRIMARY KEY (user_id, role_id)
);
CREATE TABLE IF NOT EXISTS role_permissions (
  role_id integer REFERENCES roles ON DELETE CASCADE,
  permission_id integer REFERENCES permissions ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id serial PRIMARY KEY, user_id integer NOT NULL REFERENCES users ON DELETE CASCADE,
  token_hash varchar(255) NOT NULL UNIQUE, expires_at timestamptz NOT NULL,
  revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_events (
  id serial PRIMARY KEY, actor_id integer REFERENCES users ON DELETE SET NULL,
  action varchar(80) NOT NULL, target varchar(150) NOT NULL,
  detail varchar(500) NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS categories (
  id serial PRIMARY KEY, name varchar(120) NOT NULL UNIQUE, slug varchar(140) NOT NULL UNIQUE,
  parent_id integer REFERENCES categories, is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS products (
  id serial PRIMARY KEY, sku varchar(64) NOT NULL UNIQUE, name varchar(200) NOT NULL,
  description text, category_id integer REFERENCES categories ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS product_variants (
  id serial PRIMARY KEY, product_id integer NOT NULL REFERENCES products ON DELETE CASCADE,
  sku varchar(64) NOT NULL UNIQUE, size varchar(30) NOT NULL, color varchar(40) NOT NULL,
  barcode varchar(64) NOT NULL UNIQUE, is_active boolean NOT NULL DEFAULT true,
  label_printed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, size, color)
);
CREATE TABLE IF NOT EXISTS product_images (
  id serial PRIMARY KEY, product_id integer NOT NULL REFERENCES products ON DELETE CASCADE,
  variant_id integer REFERENCES product_variants ON DELETE CASCADE, url varchar(500) NOT NULL,
  position integer NOT NULL DEFAULT 0, cloudinary_public_id varchar(255)
);
CREATE TABLE IF NOT EXISTS price_lists (
  id serial PRIMARY KEY, code varchar(40) NOT NULL UNIQUE, name varchar(120) NOT NULL,
  currency varchar(3) NOT NULL, is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS product_prices (
  id serial PRIMARY KEY, variant_id integer NOT NULL REFERENCES product_variants ON DELETE CASCADE,
  price_list_id integer NOT NULL REFERENCES price_lists ON DELETE CASCADE,
  price numeric(12,2) NOT NULL CHECK (price >= 0), cost numeric(12,2),
  updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE (variant_id, price_list_id)
);
CREATE TABLE IF NOT EXISTS inventory (
  id serial PRIMARY KEY, variant_id integer NOT NULL UNIQUE REFERENCES product_variants ON DELETE CASCADE,
  quantity integer NOT NULL CHECK (quantity >= 0), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS shop_profiles (
  user_id integer PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  phone varchar(40) NOT NULL, address varchar(300) NOT NULL
);
CREATE TABLE IF NOT EXISTS shop_orders (
  id serial PRIMARY KEY, user_id integer NOT NULL REFERENCES users,
  request_id uuid NOT NULL, code varchar(40) NOT NULL UNIQUE,
  total numeric(14,2) NOT NULL CHECK (total >= 0),
  status varchar(20) NOT NULL DEFAULT 'DRAFT',
  delivery_address varchar(300) NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, request_id)
);
CREATE TABLE IF NOT EXISTS shop_order_items (
  id serial PRIMARY KEY, order_id integer NOT NULL REFERENCES shop_orders ON DELETE CASCADE,
  variant_id integer REFERENCES product_variants ON DELETE SET NULL,
  name varchar(200) NOT NULL, size varchar(30) NOT NULL, color varchar(40) NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_id integer;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'product_variants'
      AND column_name = 'barcode' AND is_generated = 'ALWAYS'
  ) THEN
    ALTER TABLE public.product_variants ALTER COLUMN barcode DROP EXPRESSION;
  END IF;
END $$;

ALTER TABLE product_variants ALTER COLUMN barcode TYPE varchar(64);
ALTER TABLE product_images ADD COLUMN IF NOT EXISTS cloudinary_public_id varchar(255);
