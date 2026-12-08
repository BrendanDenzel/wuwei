# Backend setup, step by step

This connects payments, access codes and the admin page to your site. You do it once. Everything here is free to start with, except the small fee the payment service takes on each sale.

**What it is:** a small program that runs on Cloudflare (a company that hosts it for free), plus a small database. Your website itself stays on GitHub Pages.

## Before you start

1. Make a **new free Cloudflare account** just for this site, using its own email address. This keeps it apart from everything else you own. Sign up at cloudflare.com.
2. Install **Node.js** (the "LTS" version) from nodejs.org. This only gives you the tool that uploads the program.
3. Make a **Stripe account** at stripe.com for taking payments. A US business is supported. Stay in **test mode** (a switch at the top of the Stripe dashboard) until step 9.
4. Know your GitHub Pages address, for example `https://yourname.github.io/yourrepo`.

## Steps

Open a terminal (Terminal on Mac) and go into the `backend` folder of this site: `cd path/to/backend`. Every command below is typed there.

**1. Log in to Cloudflare**

    npx wrangler login

A browser window opens. Allow access.

**2. Create the database**

    npx wrangler d1 create wuwei

It prints a line containing `database_id`. Copy the long code.

**3. Fill in `wrangler.toml`** (open it in any text editor)

- `database_id`: paste the code from step 2.
- `SITE_URL`: your GitHub Pages address, with no slash at the end.
- `ALLOWED_ORIGINS`: only the first part of that address, for example `https://yourname.github.io`.

**4. Put the questions and settings into the database**

    npx wrangler d1 execute wuwei --remote --file=schema.sql
    npx wrangler d1 execute wuwei --remote --file=seed.sql

**5. Set your admin login.** Each command asks you to type the value.

    npx wrangler secret put ADMIN_USER
    npx wrangler secret put ADMIN_PASS
    npx wrangler secret put SESSION_SECRET

Use a long password. For `SESSION_SECRET` type any long random text (40 characters or more). You never need to remember it.

**6. Add your Stripe key.** In Stripe, open Developers, then API keys, and copy the **Secret key** (starts with `sk_test_` while testing).

    npx wrangler secret put STRIPE_SECRET_KEY

**7. Upload the program**

    npx wrangler deploy

It prints an address ending in `workers.dev`. Copy it.

**8. Connect the website.** Open `assets/js/config.js` and put that address in `apiBase`, with no slash at the end, for example `apiBase: 'https://wuwei-api.yourname.workers.dev'`. Upload the site files to GitHub again.

**9. Test a payment.** Take the assessment, press the unlock button, and pay with Stripe's test card `4242 4242 4242 4242`, any future date, any three digits. You should return to the site with your code and full results. Then open `yoursite/admin/`, sign in, and look under Orders.

**10. Go live.** In Stripe, finish activating your account. Copy the **live** secret key (starts with `sk_live_`) and run step 6 again with it, then `npx wrangler deploy`.

## Using the admin page

Open `yoursite/admin/` and sign in with the username and password from step 5. Sections: Questions, Results and advice, Words on the site, Orders, Access codes, Settings. Press **Save changes** after editing. Changes appear for visitors straight away.

## Email with the access code (later, needs a domain)

Customers always see their code on the page right after paying, so email is a backup. To turn it on once you own a domain:
1. Make a free account at resend.com and add your domain there (it shows records to add at your domain provider).
2. Create an API key, then run `npx wrangler secret put RESEND_API_KEY`.
3. In `wrangler.toml` set `MAIL_FROM` to an address on your domain, for example `Wuwei <hello@yourdomain.com>`, then `npx wrangler deploy`.
4. Edit the email wording under Settings in the admin page.

## When you buy a domain

Change `SITE_URL` and `ALLOWED_ORIGINS` in `wrangler.toml` to the new address, run `npx wrangler deploy`, and replace `YOUR-DOMAIN.example` across the site as described in the main README.

## Good to know

- The free Cloudflare plan allows about 100,000 backend requests per day and a 500 MB database. That is far more than a small site needs. Check Cloudflare's current limits if traffic grows.
- Paid answers and advice are kept on the server and only sent with a valid code, so they cannot be read from the page source. The question texts and scoring points are public.
- Anyone who has an access code can use it on any device. If a code is shared, turn it off under Access codes.
- Fill in the bracketed items on the privacy and terms pages, including your payment provider's name, and have them checked by a qualified professional.
- Stripe takes a fee on each payment. Check Stripe's current pricing. Customers in Taiwan and elsewhere can pay by card. Local wallets are not set up.
