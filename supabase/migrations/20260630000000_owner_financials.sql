-- Capital contributions — money owner puts into the LLC
CREATE TABLE IF NOT EXISTS public.owner_contributions (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  date         DATE        NOT NULL,
  amount_cents INTEGER     NOT NULL CHECK (amount_cents > 0),
  description  TEXT        NOT NULL,
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Owner distributions — money owner takes out of the LLC
CREATE TABLE IF NOT EXISTS public.owner_distributions (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  date         DATE        NOT NULL,
  amount_cents INTEGER     NOT NULL CHECK (amount_cents > 0),
  description  TEXT        NOT NULL,
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Platform expenses — Artyssn's operating costs
CREATE TABLE IF NOT EXISTS public.platform_expenses (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  date         DATE        NOT NULL,
  amount_cents INTEGER     NOT NULL CHECK (amount_cents > 0),
  category     TEXT        NOT NULL,  -- 'hosting', 'database', 'shipping_api', 'email', 'ai_tools', 'legal', 'banking', 'domain', 'other'
  vendor       TEXT        NOT NULL,  -- 'Vercel', 'Supabase', 'EasyPost', 'Resend', 'Anthropic', etc.
  description  TEXT        NOT NULL,
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: admin-only for all three tables
ALTER TABLE public.owner_contributions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.owner_distributions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_expenses    ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin only contributions"
  ON public.owner_contributions FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

CREATE POLICY "admin only distributions"
  ON public.owner_distributions FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

CREATE POLICY "admin only expenses"
  ON public.platform_expenses FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));
