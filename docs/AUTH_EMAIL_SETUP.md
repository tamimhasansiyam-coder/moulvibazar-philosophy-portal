# Supabase Auth email setup

## Confirmation email template

Configure this in Supabase Dashboard → Authentication → Email Templates → Confirm signup.

**Subject**

Confirm your email address | Philosophy Department Portal

**Body (HTML)**

```html
<h2>Confirm your email address</h2>
<p>We received a request to register for the Philosophy Department Portal at Moulvibazar Government College.</p>
<p>Confirm this email address to continue your registration.</p>
<p><a href="{{ .ConfirmationURL }}">Confirm email address</a></p>
<p>If you did not request this account, you can ignore this email.</p>
```

The application now explicitly requests this production redirect after signup:

`https://moulvibazar-philosophy-portal.pages.dev/`

Add that exact URL to Supabase Dashboard → Authentication → URL Configuration → Redirect URLs. Keep the Site URL set to the production portal URL as well.

## Deliverability: required external configuration

Changing the template cannot guarantee Inbox placement. Supabase's built-in SMTP is intended for testing and has strict sending limits. For real student registrations, configure a custom transactional SMTP provider in Supabase Dashboard → Authentication → SMTP Settings.

1. Choose a transactional email provider (for example Resend, Brevo, Postmark, or Amazon SES).
2. Verify a domain you own with that provider. A `pages.dev` subdomain is not a domain you control for DNS authentication.
3. Publish the provider's SPF and DKIM DNS records. Publish a DMARC policy for the sending domain.
4. Use a dedicated sender such as `no-reply@auth.your-domain.example`.
5. Enter the provider's SMTP host, port, username, password, and sender address in Supabase SMTP Settings.
6. Disable click/link tracking for authentication messages. Link rewriting can break one-time Supabase confirmation links.
7. Send tests to Gmail and Outlook and inspect the message headers for SPF, DKIM, and DMARC pass results.

Do not put SMTP credentials in this repository, browser code, or Cloudflare Pages public environment variables. Configure them only in Supabase's protected SMTP settings.

## Confirmation link and cache behavior

Signup and resend flows now pass the production portal URL explicitly instead of relying on a potentially stale Supabase Site URL. Cloudflare Pages response headers also prevent caching of the HTML entry point while allowing immutable caching for Vite's fingerprinted assets.

This does not change the Supabase Dashboard's sender configuration. Custom SMTP and DNS verification still require the domain owner to complete the steps above.
