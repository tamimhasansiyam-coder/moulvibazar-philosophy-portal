-- Data API table privilege is separate from RLS.
-- Authenticated clients may issue UPDATE, but the existing admin-only UPDATE
-- policy on site_public_info remains the row-level authorization boundary.
GRANT UPDATE ON TABLE public.site_public_info TO authenticated;
