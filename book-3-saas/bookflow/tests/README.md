# Server function tests

`functions.test.mjs` runs the Netlify functions against fake Stripe, Supabase and Resend servers
(no real keys, no network) and checks 12 things, including that a forged Stripe webhook is rejected.

    npm install
    node tests/functions.test.mjs

This folder is blocked on the live site by netlify.toml.
