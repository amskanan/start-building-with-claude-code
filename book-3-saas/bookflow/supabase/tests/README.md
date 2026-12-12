# Database rule tests

`test-rules.mjs` runs schema.sql on a real Postgres database inside Node.js (PGlite) and checks 43 rules:
two studios, owners, staff, members, logged-out visitors, plan limits, expired trials and the Stripe webhook.

    npm install @electric-sql/pglite
    node test-rules.mjs ../schema.sql

Run it before every change to schema.sql. Every line should start with PASS.
