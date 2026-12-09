-- One-time, SQL-Editor-only Super Admin bootstrap guard.
-- No public RPC or client-side path can consume this bootstrap.
-- Run after migrations 007, 008 and 009 have been applied.

CREATE TABLE IF NOT EXISTS public.super_admin_bootstrap_state (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton = TRUE),
  completed_at TIMESTAMPTZ,
  completed_user_id UUID REFERENCES public.profiles(id)
);

INSERT INTO public.super_admin_bootstrap_state (singleton, completed_at, completed_user_id)
VALUES (TRUE, NULL, NULL)
ON CONFLICT (singleton) DO NOTHING;

ALTER TABLE public.super_admin_bootstrap_state ENABLE ROW LEVEL SECURITY;

-- This table is intentionally inaccessible to browser clients.
REVOKE ALL ON TABLE public.super_admin_bootstrap_state FROM PUBLIC, anon, authenticated;
