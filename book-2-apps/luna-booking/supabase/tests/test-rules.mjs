// Tests Book 2's schema.sql on real Postgres (PGlite) with a stub of Supabase's auth schema.
import { PGlite } from "@electric-sql/pglite";
import fs from "fs";
const db = new PGlite();
const q = (s, p) => db.query(s, p);
const ok = (m) => console.log("PASS", m);
async function expectFail(label, fn) {
  try { await fn(); console.log("FAIL (should have errored)", label); }
  catch (e) { console.log("PASS", label, "->", e.message.split("\n")[0]); }
}
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
`);
await db.exec(fs.readFileSync(process.argv[2], "utf8"));
ok("schema.sql ran without errors");
const A = "00000000-0000-0000-0000-00000000000a", M = "00000000-0000-0000-0000-00000000000b", N = "00000000-0000-0000-0000-00000000000c";
await q(`insert into auth.users values ($1,'maya@x.com','{"full_name":"Maya"}'),($2,'hannah@x.com','{"full_name":"Hannah"}'),($3,'omar@x.com','{"full_name":"Omar"}')`, [A, M, N]);
const p = await q(`select count(*)::int n from profiles`); console.log(p.rows[0].n === 3 ? "PASS" : "FAIL", "profiles auto-created by trigger");
await q(`update profiles set role='admin' where id=$1`, [A]);
const as = async (uid) => { await db.exec(`reset role; select set_config('request.jwt.claim.sub','${uid}',false); set role authenticated;`); };
// admin adds classes
await as(A);
await q(`insert into classes (title, teacher, starts_at, capacity) values ('Gentle Flow','Daniel', now() + interval '1 day', 1), ('Yin','Sofia', now() + interval '2 day', 12), ('Past','Maya', now() - interval '1 day', 12)`);
ok("admin can add classes");
const cls = (await q(`select id, title from classes order by starts_at`)).rows;
const past = cls[0].id, gentle = cls[1].id, yin = cls[2].id;
// member cannot add classes
await as(M);
await expectFail("member cannot add a class", () => q(`insert into classes (title, teacher, starts_at) values ('Hack','X', now())`));
const seen = (await q(`select count(*)::int n from classes`)).rows[0].n; console.log(seen === 3 ? "PASS" : "FAIL", "member can read classes");
await q(`select book_class($1)`, [gentle]); ok("member books a class");
await expectFail("cannot book same class twice", () => q(`select book_class($1)`, [gentle]));
await expectFail("cannot book a past class", () => q(`select book_class($1)`, [past]));
await expectFail("member cannot make themselves admin", () => q(`update profiles set role='admin' where id=$1`, [M]));
await q(`update profiles set full_name='Hannah Reed' where id=$1`, [M]); ok("member can change own name");
await expectFail("member cannot insert booking directly for someone else", () => q(`insert into bookings (class_id, user_id) values ($1,$2)`, [yin, N]));
// other member: class full (capacity 1)
await as(N);
await expectFail("full class is refused", () => q(`select book_class($1)`, [gentle]));
const others = (await q(`select count(*)::int n from bookings`)).rows[0].n; console.log(others === 0 ? "PASS" : "FAIL", "member cannot see others' bookings");
const profs = (await q(`select count(*)::int n from profiles`)).rows[0].n; console.log(profs === 1 ? "PASS" : "FAIL", "member sees only own profile");
const spots = (await q(`select spots_left from class_spots where class_id=$1`, [gentle])).rows[0].spots_left; console.log(spots === 0 ? "PASS" : "FAIL", "spots view shows 0 left");
const del = await q(`delete from bookings returning id`); console.log(del.rows.length === 0 ? "PASS" : "FAIL", "member cannot cancel others' bookings");
// admin sees all
await as(A);
const all = (await q(`select count(*)::int n from bookings`)).rows[0].n; console.log(all === 1 ? "PASS" : "FAIL", "admin sees all bookings");
// anon
await db.exec(`reset role; select set_config('request.jwt.claim.sub','',false); set role anon;`);
const anonC = (await q(`select count(*)::int n from classes`)).rows[0].n; console.log(anonC === 0 ? "PASS" : "FAIL", "logged-out visitors see no classes");
await expectFail("logged-out visitors cannot book", () => q(`select book_class($1)`, [yin]));
