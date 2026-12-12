# Database rule tests (advanced, optional)

`test-rules.mjs` runs schema.sql on a real Postgres database inside Node.js (PGlite) and checks 19 security rules.

    npm install @electric-sql/pglite
    node test-rules.mjs ../schema.sql

Every line should start with PASS. You don't need this to follow the book: Chapter 11's security-test.html checks the same things against your real Supabase project.
