-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";
CREATE EXTENSION IF NOT EXISTS "pgsodium";

-- Single-owner lock (replace with your actual auth.users UUID after first login)
-- For private single-owner app we use a hard lock + RLS

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- AES-256 encrypted API keys vault (pgsodium)
CREATE TABLE public.api_keys_vault (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider_name TEXT NOT NULL,
  base_url TEXT,
  endpoint_type TEXT, -- 'news' | 'market' | 'rss' | 'custom'
  api_key_encrypted BYTEA NOT NULL, -- pgsodium encrypted
  polling_interval_minutes INT DEFAULT 30,
  is_active BOOLEAN DEFAULT false,
  last_polled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(owner_id, provider_name)
);

-- Screener presets
CREATE TABLE public.screener_presets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Master Forensic Compounder',
  is_default BOOLEAN DEFAULT false,
  params JSONB NOT NULL DEFAULT '{
    "market_cap_min_cr": 5000,
    "market_cap_max_cr": 35000,
    "roce_min": 20,
    "roce_3y_avg_min": 18,
    "debt_to_equity_max": 0.5,
    "promoter_pledge_max": 0,
    "promoter_holding_min": 40,
    "yoy_sales_growth_min": 15,
    "yoy_profit_growth_min": 20,
    "opm_min": 12,
    "cfo_pat_ratio_min": 0.70,
    "other_income_pbt_max": 0.15,
    "pe_max": 38,
    "peg_max": 1.5,
    "price_vs_52w_high_max": 0.96,
    "price_vs_200dma_min": 1.0
  }'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- News feed items (deduplicated)
CREATE TABLE public.news_feed_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  symbol TEXT,
  title TEXT NOT NULL,
  summary TEXT,
  source TEXT,
  url TEXT,
  published_at TIMESTAMPTZ,
  sentiment TEXT, -- Bullish | Bearish | Neutral
  materiality TEXT, -- Structural Catalyst | Governance Red Flag | Market Noise
  thesis_impact TEXT,
  raw_payload JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(owner_id, url)
);

-- Persistent Knowledge Vault (pgvector)
CREATE TABLE public.stock_knowledge_vault (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  dossier_type TEXT DEFAULT 'forensic', -- forensic | notes | concall | annual
  content TEXT NOT NULL,
  structured_json JSONB, -- Bull Thesis, Red Flags, Key Triggers, Valuation Ceiling
  embedding vector(1536),
  source_refs TEXT[],
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX ON public.stock_knowledge_vault USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- Similarity search RPC
CREATE OR REPLACE FUNCTION match_stock_knowledge(
  query_embedding vector(1536),
  match_threshold float,
  match_count int,
  p_owner_id uuid,
  p_symbol text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  symbol text,
  content text,
  structured_json jsonb,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    skv.id,
    skv.symbol,
    skv.content,
    skv.structured_json,
    1 - (skv.embedding <=> query_embedding) AS similarity
  FROM public.stock_knowledge_vault skv
  WHERE skv.owner_id = p_owner_id
    AND (p_symbol IS NULL OR skv.symbol = p_symbol)
    AND 1 - (skv.embedding <=> query_embedding) > match_threshold
  ORDER BY skv.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- Row Level Security (single owner)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_keys_vault ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.screener_presets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.news_feed_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_knowledge_vault ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner only" ON public.profiles
  FOR ALL USING (auth.uid() = id);

CREATE POLICY "Owner only" ON public.api_keys_vault
  FOR ALL USING (auth.uid() = owner_id);

CREATE POLICY "Owner only" ON public.screener_presets
  FOR ALL USING (auth.uid() = owner_id);

CREATE POLICY "Owner only" ON public.news_feed_items
  FOR ALL USING (auth.uid() = owner_id);

CREATE POLICY "Owner only" ON public.stock_knowledge_vault
  FOR ALL USING (auth.uid() = owner_id);

-- Helper: encrypt/decrypt API keys with pgsodium (call from backend with service role)
-- Example usage in Python: use pgsodium.encrypt_secret / decrypt_secret via RPC or direct
