// Tests BookFlow's schema.sql (multi-studio) on real Postgres with a stub of Supabase's auth schema.
import { PGlite } from "@electric-sql/pglite";
import fs from "fs";
const db = new PGlite();
const q = (s, p) => db.query(s, p);
let pass = 0, fail = 0;
const check = (cond, m) => { console.log(cond ? "PASS" : "FAIL", m); cond ? pass++ : fail++; };
async function refused(m, fn) { try { await fn(); check(false, m + " (was allowed!)"); } catch (e) { check(true, m + " -> " + e.message.split("\n")[0]); } }
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema public, auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);
const sql = fs.readFileSync(process.argv[2], "utf8");
await db.exec(sql); await db.exec(sql);
check(true, "schema.sql ran twice without errors");
const id = (n) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`;
const [MAYA, HANNAH, RIO, ZOE, DAN] = [1, 2, 3, 4, 5].map(id);
await q(`insert into auth.users values ($1,'maya@x','{"full_name":"Maya"}'),($2,'hannah@x','{"full_name":"Hannah"}'),($3,'rio@x','{"full_name":"Rio"}'),($4,'zoe@x','{"full_name":"Zoe"}'),($5,'dan@x','{"full_name":"Dan"}')`, [MAYA, HANNAH, RIO, ZOE, DAN]);
const as = async (uid) => db.exec(`reset role; select set_config('request.jwt.claim.sub','${uid || ""}',false); set role ${uid ? "authenticated" : "anon"};`);

// Two studios: Luna (Maya) and Riverside (Rio)
await as(MAYA);
const luna = (await q(`select create_studio('Luna Yoga','luna-yoga') id`)).rows[0].id;
await as(RIO);
const river = (await q(`select create_studio('Riverside Pilates','riverside') id`)).rows[0].id;
await refused("slug must be unique", () => q(`select create_studio('Copycat','luna-yoga')`));
await refused("slug must be a valid web address", () => q(`select create_studio('Bad','Bad Slug!')`));
await q(`insert into classes (studio_id,title,teacher,starts_at,capacity) values ($1,'Reformer','Rio', now()+interval '1 day', 8)`, [river]);

await as(MAYA);
await q(`insert into classes (studio_id,title,teacher,starts_at,capacity) values ($1,'Gentle Flow','Daniel', now()+interval '1 day', 1),($1,'Yin','Sofia', now()+interval '2 day', 12),($1,'Past','Maya', now()-interval '1 day', 12)`, [luna]);
check(true, "owner adds classes to own studio");
await refused("owner can't add classes to another studio", () => q(`insert into classes (studio_id,title,starts_at) values ($1,'Hack', now())`, [river]));
check((await q(`select count(*)::int n from classes`)).rows[0].n === 3, "owner sees only own studio's classes");
check((await q(`select count(*)::int n from studios`)).rows[0].n === 1, "owner sees only own studio");
await refused("owner can't give themselves a paid plan", () => q(`update studios set plan='pro', status='active' where id=$1`, [luna]));
await q(`update studios set name='Luna Yoga Studio' where id=$1`, [luna]);
check(true, "owner can rename studio");
await refused("owner can't insert memberships directly", () => q(`insert into memberships values ($1,$2,'staff')`, [luna, ZOE]));

// Hannah joins Luna as a member
await as(HANNAH);
check((await q(`select count(*)::int n from classes`)).rows[0].n === 0, "non-member can't read studio classes");
await q(`select join_studio('luna-yoga')`);
check((await q(`select count(*)::int n from classes`)).rows[0].n === 3, "member reads her studio's classes");
const [gentle, yin, past] = (await q(`select id from classes order by starts_at desc`)).rows.map((r) => r.id).reverse().slice(0).sort(() => 0);
const ids = (await q(`select id, title from classes`)).rows;
const G = ids.find((r) => r.title === "Gentle Flow").id, Y = ids.find((r) => r.title === "Yin").id, P = ids.find((r) => r.title === "Past").id;
await q(`select book_class($1)`, [G]); check(true, "member books a class");
await refused("can't book twice / full", () => q(`select book_class($1)`, [G]));
await refused("can't book a past class", () => q(`select book_class($1)`, [P]));
await refused("member can't add classes", () => q(`insert into classes (studio_id,title,starts_at) values ($1,'x', now())`, [luna]));
await refused("member can't rename studio", async () => { const r = await q(`update studios set name='Mine' where id=$1 returning id`, [luna]); if (!r.rows.length) throw new Error("blocked by RLS"); });
await refused("member can't make themselves owner", async () => { const r = await q(`update memberships set role='owner' where user_id=$1 returning 1`, [HANNAH]); if (!r.rows.length) throw new Error("blocked"); });
check((await q(`select count(*)::int n from profiles`)).rows[0].n === 1, "member sees only own profile");
const riverClass = (await db.exec(`reset role;`), (await q(`select id from classes where studio_id=$1`, [river])).rows[0].id);
await as(HANNAH);
await refused("can't book at a studio you haven't joined", () => q(`select book_class($1)`, [riverClass]));

// Zoe: second member, class full
await as(ZOE); await q(`select join_studio('luna-yoga')`);
await refused("full class refused", () => q(`select book_class($1)`, [G]));
check((await q(`select count(*)::int n from bookings`)).rows[0].n === 0, "member can't see others' bookings");
check((await q(`delete from bookings returning id`)).rows.length === 0, "member can't cancel others' bookings");

// Owner view
await as(MAYA);
check((await q(`select count(*)::int n from bookings`)).rows[0].n === 1, "owner sees studio bookings");
check((await q(`select count(*)::int n from profiles`)).rows[0].n === 3, "owner sees profiles of own members only");
const stats = (await q(`select studio_stats($1) s`, [luna])).rows[0].s;
check(stats.members === 2 && stats.bookings_7d === 1, "dashboard stats correct " + JSON.stringify(stats));
await refused("owner can't read another studio's stats", () => q(`select studio_stats($1)`, [river]));
await refused("staff accounts need the Pro plan", () => q(`update memberships set role='staff' where studio_id=$1 and user_id=$2`, [luna, ZOE]));
await db.exec(`reset role; update studios set plan='pro', status='active' where id='${luna}';`); await as(MAYA);
await q(`update memberships set role='staff' where studio_id=$1 and user_id=$2`, [luna, ZOE]);
check(true, "owner makes Zoe staff on Pro");
await refused("owner can't make someone owner", () => q(`update memberships set role='owner' where studio_id=$1 and user_id=$2`, [luna, HANNAH]));
await as(ZOE);
check((await q(`select count(*)::int n from bookings`)).rows[0].n === 1, "staff sees studio bookings");
await q(`insert into classes (studio_id,title,starts_at) values ($1,'Staff class', now()+interval '3 day')`, [luna]);
check(true, "staff adds classes");

// Rio (other owner) sees nothing of Luna
await as(RIO);
check((await q(`select count(*)::int n from bookings where studio_id=$1`, [luna])).rows[0].n === 0, "other studio's owner can't see Luna bookings");
check((await q(`select count(*)::int n from profiles`)).rows[0].n === 1, "other studio's owner can't see Luna members");

// Public timetable (logged out)
await as(null);
const pub = (await q(`select * from public_timetable('luna-yoga', now(), now()+interval '7 days')`)).rows;
check(pub.length === 3 && pub.every((r) => r.studio_name && r.spots_left !== undefined && !("user_id" in r)), "public timetable shows classes and spots, no names");
check((await q(`select count(*)::int n from classes`)).rows[0].n === 0, "logged-out visitors can't read classes table directly");
await refused("logged-out visitors can't book", () => q(`select book_class($1)`, [Y]));
await refused("public timetable refuses huge ranges", async () => { const r = await q(`select * from public_timetable('luna-yoga', now(), now()+interval '365 days')`); if (!r.rows.length) throw new Error("returns nothing"); });

// Trial expiry and billing (webhook uses service_role)
await db.exec(`reset role; update studios set plan='trial', status='trialing', trial_ends_at = now() - interval '1 day' where id='${luna}';`);
await as(HANNAH);
await refused("expired trial pauses booking", () => q(`select book_class($1)`, [Y]));
await db.exec(`reset role; set role service_role; update studios set plan='starter', status='active', stripe_customer_id='cus_1', stripe_subscription_id='sub_1' where id='${luna}';`);
check(true, "webhook (service role) activates subscription");
await as(HANNAH);
await q(`select book_class($1)`, [Y]); check(true, "paid studio takes bookings again");
// Member limit on Starter/trial: 150 people per studio
await db.exec(`reset role;`);
await as(RIO);
const small = (await q(`select create_studio('Small Studio','small-studio') id`)).rows[0].id;
await db.exec(`reset role;
  insert into auth.users select gen_random_uuid(), 'x'||g||'@x', '{}' from generate_series(1,148) g;
  insert into memberships (studio_id, user_id) select '${small}', id from profiles p where p.id not in (select user_id from memberships where studio_id='${small}') and p.id not in ('${HANNAH}','${DAN}') limit 148;`);
await as(HANNAH); await q(`select join_studio('small-studio')`); check(true, "150th person can join");
await as(DAN); await refused("151st person is refused on Starter", () => q(`select join_studio('small-studio')`));
console.log(`\n${pass} passed, ${fail} failed`);
