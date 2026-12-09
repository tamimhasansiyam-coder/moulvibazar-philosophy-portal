-- 014: Allow users to maintain their own contact profile.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS address text;

GRANT UPDATE (full_name, phone, guardian_phone, address)
ON TABLE public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.sync_auth_user_email_to_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    UPDATE public.profiles
    SET email = NEW.email, updated_at = now()
    WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_auth_user_email_to_profile ON auth.users;
CREATE TRIGGER sync_auth_user_email_to_profile
AFTER UPDATE OF email ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.sync_auth_user_email_to_profile();
