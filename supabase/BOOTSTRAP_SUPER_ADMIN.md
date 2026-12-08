# One-time Super Admin bootstrap

Apply migrations in order: 007, 008, 009, 010, 011, then 012.

## Prepare the account

1. Create a separate account using the portal's **Teacher Registration** form.
2. Verify that account's email address.
3. Do not use the existing test Gmail account.
4. Replace the email placeholder in the SQL below with the exact verified Gmail address.

The account is temporarily created as a pending teacher application. This avoids collecting student-only fields for a Super Admin account. The trusted SQL Editor operation below promotes only that exact verified account, activates it, and removes its temporary teacher application. No browser-facing RPC or public bootstrap endpoint is exposed.

## Run once in the Supabase SQL Editor

```sql
DO $bootstrap$
DECLARE
  target_email TEXT := lower(trim('REPLACE_WITH_VERIFIED_SUPER_ADMIN_EMAIL'));
  target_user_id UUID;
  updated_count INTEGER;
BEGIN
  -- Serialize bootstrap attempts and ensure this operation can succeed only once.
  PERFORM 1
  FROM public.super_admin_bootstrap_state
  WHERE singleton = TRUE
    AND completed_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Super Admin bootstrap is already completed or not initialized.';
  END IF;

  SELECT id
  INTO target_user_id
  FROM auth.users
  WHERE lower(email) = target_email
    AND email_confirmed_at IS NOT NULL;

  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'No email-verified Auth user found for the supplied address.';
  END IF;

  UPDATE public.profiles
  SET role = 'super_admin',
      status = 'active',
      roll_number = NULL,
      reg_number = NULL,
      session = NULL,
      batch = NULL,
      semester = NULL,
      guardian_phone = NULL,
      updated_at = now()
  WHERE id = target_user_id;

  GET DIAGNOSTICS updated_count = ROW_COUNT;

  IF updated_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one profile to update; updated %.', updated_count;
  END IF;

  -- Remove the temporary teacher application used only to create this account.
  DELETE FROM public.teacher_applications
  WHERE user_id = target_user_id AND status = 'pending';

  UPDATE public.super_admin_bootstrap_state
  SET completed_at = now(),
      completed_user_id = target_user_id
  WHERE singleton = TRUE
    AND completed_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bootstrap state could not be finalized.';
  END IF;
END
$bootstrap$;
```

After the SQL succeeds, sign in through the regular Login form using that Gmail and its password. The account profile must load with role `super_admin` and status `active`.

**Security:** Run this SQL only in the Supabase Dashboard SQL Editor after reviewing the target email. Never expose the SQL Editor or database credentials to the browser. The bootstrap state makes the promotion a one-time operation.
