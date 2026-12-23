-- 蒼穹盟約正式版 PostgreSQL schema（骨架 JSON 版的對應表）
CREATE TABLE accounts (
  username TEXT PRIMARY KEY,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  email TEXT UNIQUE, phone TEXT UNIQUE,          -- 綁定後才開交易所
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  banned_until TIMESTAMPTZ
);
CREATE TABLE characters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL REFERENCES accounts(username),
  name TEXT NOT NULL UNIQUE,                      -- 全世界唯一
  cls TEXT NOT NULL CHECK (cls IN ('knight','ranger','warlock','monarch')),
  level INT NOT NULL DEFAULT 1, exp BIGINT NOT NULL DEFAULT 0,
  hp INT NOT NULL, mp INT NOT NULL,
  gold BIGINT NOT NULL DEFAULT 500, diamond BIGINT NOT NULL DEFAULT 0, seal BIGINT NOT NULL DEFAULT 0,
  weapon_plus INT NOT NULL DEFAULT 0,
  x REAL NOT NULL DEFAULT 480, y REAL NOT NULL DEFAULT 480, zone TEXT NOT NULL DEFAULT 'plain',
  guild_id UUID, kills BIGINT NOT NULL DEFAULT 0,
  codex JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE items (                              -- 每件裝備獨立實例
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES characters(id),
  name TEXT NOT NULL, rarity TEXT NOT NULL, plus INT NOT NULL DEFAULT 0,
  bound BOOLEAN NOT NULL DEFAULT false,           -- 刻印裝備綁定不可交易
  affixes JSONB NOT NULL DEFAULT '{}'
);
CREATE TABLE guilds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE, leader_id UUID NOT NULL REFERENCES characters(id),
  level INT NOT NULL DEFAULT 1, tax_rate NUMERIC NOT NULL DEFAULT 0.05,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE characters ADD CONSTRAINT fk_guild FOREIGN KEY (guild_id) REFERENCES guilds(id);
CREATE TABLE market_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES characters(id),
  item_id UUID NOT NULL REFERENCES items(id),
  price BIGINT NOT NULL CHECK (price > 0),
  listed_at TIMESTAMPTZ NOT NULL DEFAULT now(), expires_at TIMESTAMPTZ
);
CREATE TABLE market_trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL, buyer_id UUID NOT NULL, seller_id UUID NOT NULL,
  item_id UUID NOT NULL, price BIGINT NOT NULL, tax BIGINT NOT NULL,
  traded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE currency_ledger (                    -- 所有貨幣變動流水，禁止無紀錄改餘額
  id BIGSERIAL PRIMARY KEY,
  character_id UUID NOT NULL, currency TEXT NOT NULL,
  delta BIGINT NOT NULL, reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE audit_logs (
  id BIGSERIAL PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL,
  detail JSONB NOT NULL DEFAULT '{}', created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_market_price ON market_listings(price);
CREATE INDEX idx_ledger_char ON currency_ledger(character_id, created_at);
CREATE INDEX idx_char_level ON characters(level DESC, kills DESC);
