# Paywall + one-device setup

How it works:

- **Sign in.** Users get an email sign-in link or code from Supabase. There's no password, so there's no password to share.
- **Paywall.** The Posts and Reels tools are no longer inside the public page. The page fetches them from `/api/tools`, and that only answers for a signed-in account with an active Stripe subscription.
- **No sharing.** Each account works on **one device at a time**. Signing in on a new device makes that device the active one and signs out every other device. A device that gets pushed out is locked within about 30 seconds and shows "Signed in on another device".

Do these steps once. They take about 20 minutes.

## 1. Supabase (accounts + database)

1. Create a free project at supabase.com.
2. Open **SQL Editor** and run:

```sql
create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  email text,
  stripe_customer_id text unique,
  stripe_subscription_id text,
  sub_status text,                 -- active, trialing, past_due, canceled, ...
  current_period_end timestamptz,
  active_session uuid,             -- the one sign-in allowed to use the tools
  session_claimed_at timestamptz
);
-- Lock the table: with no policies, only the server (service role key) can read or write it.
alter table public.profiles enable row level security;
```

3. **Authentication → URL Configuration.** Set **Site URL** to `https://coolposttool.vercel.app` (or your custom domain).
4. **Authentication → Email Templates → Magic Link.** Add the code to the email so it works in phone apps and installed apps too. For example, add the line `Or enter this code: {{ .Token }}` under the link.
5. Optional, but recommended before launch: Supabase's built-in email sender is heavily rate-limited. Under **Authentication → SMTP Settings**, connect a sender such as Resend or Postmark.
6. **Project Settings → API.** Copy the **Project URL**, the **anon public** key and the **service_role** key.

## 2. Stripe (payments)

1. In Stripe, go to **Product catalog → Add product**. Give it a monthly recurring price and copy the **Price ID** (`price_...`).
2. **Developers → API keys.** Copy the **Secret key** (`sk_live_...`, or `sk_test_...` while testing).
3. **Developers → Webhooks → Add endpoint.**
   - URL: `https://coolposttool.vercel.app/api/webhook`
   - Events: `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`
   - Copy the **Signing secret** (`whsec_...`).
4. **Settings → Billing → Customer portal.** Turn it on, and allow cancelling and updating the payment method. This is what "Manage subscription" opens.

## 3. Vercel environment variables

Go to **Project → Settings → Environment Variables** and add:

| Name | Value |
|---|---|
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_ANON_KEY` | Supabase anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role key (**secret**) |
| `STRIPE_SECRET_KEY` | Stripe secret key (**secret**) |
| `STRIPE_PRICE_ID` | `price_...` |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` |
| `PRICE_LABEL` | Optional text shown on the paywall, e.g. `$9.99/month` |

Then redeploy.

## Testing

1. Use Stripe **test mode** keys first. Pay with the card `4242 4242 4242 4242`, any future date and any CVC.
2. Sign in on your computer and subscribe. The tools should load.
3. Sign in with the same email on your phone. The phone works, and within about 30 seconds the computer shows "Signed in on another device".
4. Cancel through **Account → Manage subscription**. Stripe ends access at the end of the paid period (or right away if you cancel immediately in the Stripe dashboard).

## Files

- `index.html`: the shell page, with the sign-in, paywall and device screens.
- `api/tools.js`: serves the tools only after every check passes. The tools' code is in `api/_tools.js`, which is never publicly served.
- `api/status.js`, `api/claim.js`: account status and the one-device lock.
- `api/checkout.js`, `api/portal.js`, `api/webhook.js`: Stripe.
- `vendor/supabase-2.120.0.js`: the Supabase sign-in library, served from your own site.

To edit the tools in the future, edit `api/_tools.js`. It holds the same HTML that used to be in `index.html`.
