const { test, before, after, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { PGlite } = require("@electric-sql/pglite");

const admin = "00000000-0000-0000-0000-000000000001";
const event = "00000000-0000-0000-0000-000000000002";
const day = "00000000-0000-0000-0000-000000000003";
const request = "00000000-0000-0000-0000-000000000004";
const hash = digit => digit.repeat(64);
let db;

before(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  `);
  for (const name of [
    "20261211084500_initial_schema.sql", "20261211095000_delete_event.sql", "20261211124500_donations.sql",
    "20261211142000_edit_days_shifts.sql"
  ]) {
    const sql = readFileSync(join(__dirname, "..", "supabase", "migrations", name), "utf8");
    // PGlite provides gen_random_uuid() in core, without the pgcrypto extension.
    await db.exec(sql.replace("create extension if not exists pgcrypto;", ""));
  }
});
after(async () => db?.close());
beforeEach(async () => {
  await db.exec("begin");
  await db.query("insert into auth.users values ($1)", [admin]);
  await db.query("insert into public.administrators(user_id) values ($1)", [admin]);
  await db.query("select set_config('request.jwt.claim.sub',$1,true)", [admin]);
  await db.query("insert into public.events(id,name,slug,status) values ($1,'Test','test','published')", [event]);
  await db.query("insert into public.event_days(id,event_id,date) values ($1,$2,'2026-12-12')", [day,event]);
  await db.query(`insert into public.donation_requests(id,event_day_id,name,description,start_time,end_time,capacity)
    values ($1,$2,'Kuchen','Bitte geschnitten','09:00','10:00',2)`, [request,day]);
});
afterEach(async () => db.exec("rollback"));

async function failure(sql, params, expected) {
  await db.exec("savepoint expected_failure");
  await assert.rejects(db.query(sql, params), expected);
  await db.exec("rollback to savepoint expected_failure");
}
async function pledge(item, token) {
  return db.query("select public.register_donation($1,'Anna','Test',$2,$3) as id", [request,item,token]);
}

test("one item per pledge, multiple cakes by the same person, no overbooking or public hashes", async () => {
  await pledge("Apfelkuchen",hash("a"));
  await pledge("Kirschkuchen",hash("b"));
  await failure("select public.register_donation($1,'Max','Test','Kuchen',$2)",[request,hash("c")],/DONATION_FULL/);
  const { rows } = await db.query("select public.get_public_donations('test') as data");
  assert.equal(rows[0].data[0].count,2);
  assert.equal(rows[0].data[0].capacity,2);
  assert.deepEqual(rows[0].data[0].donors.map(donor => donor.item_description).sort(),["Apfelkuchen","Kirschkuchen"]);
  assert.equal(JSON.stringify(rows[0].data).includes("cancel_token_hash"),false);
});

test("editing days updates related dates and rejects duplicate dates without losing pledges", async () => {
  await pledge("Apfelkuchen",hash("a"));
  await db.query("select public.admin_upsert_day($1,$2,'2026-12-13','Sonntag',2)",[day,event]);
  assert.equal((await db.query("select public.get_donation_cancellation_details($1) as data",[hash("a")])).rows[0].data.date,"2026-12-13");
  await db.query("select public.admin_upsert_day(null,$1,'2026-12-14','Montag',3)",[event]);
  await failure("select public.admin_upsert_day($1,$2,'2026-12-14','Sonntag',2)",[day,event],/DAY_DATE_EXISTS/);
  assert.equal((await db.query("select public.get_donation_cancellation_details($1) as data",[hash("a")])).rows[0].data.date,"2026-12-13");
  await db.query("select set_config('request.jwt.claim.sub','',true)");
  await failure("select public.admin_upsert_day($1,$2,'2026-12-15','',0)",[day,event],/UNAUTHORIZED/);
});

test("editing shifts preserves registrations, moves days, enforces capacity, validates times and permissions", async () => {
  const { rows } = await db.query(
    "select public.admin_upsert_shift(null,$1,'Verkauf','09:00','10:00',2,true,true,0) as id",[day]);
  const shift = rows[0].id;
  await db.query("select public.register_for_shift($1,'Anna','Test',$2)",[shift,hash("e")]);
  await db.query("select public.register_for_shift($1,'Max','Test',$2)",[shift,hash("f")]);
  const update = "select public.admin_upsert_shift($1,$2,'Verkauf neu',$3,$4,$5,false,false,4)";
  await failure(update,[shift,day,"10:00","11:00",1],/CAPACITY_BELOW_REGISTRATIONS/);
  await failure(update,[shift,day,"11:00","10:00",2],/INVALID_INPUT/);
  const target = (await db.query("select public.admin_upsert_day(null,$1,'2026-12-13','Sonntag',1) as id",[event])).rows[0].id;
  await db.query(update,[shift,target,"10:00","11:00",2]);
  const details = (await db.query("select public.get_cancellation_details($1) as data",[hash("e")])).rows[0].data;
  assert.equal(details.shift_name,"Verkauf neu");
  assert.equal(details.date,"2026-12-13");
  assert.equal(details.start_time,"10:00:00");
  assert.equal((await db.query("select count(*)::int as count from public.registrations")).rows[0].count,2);
  await failure("select public.register_for_shift($1,'Neu','Test',$2)",[shift,hash("d")],/REGISTRATION_CLOSED/);
  await db.query("select set_config('request.jwt.claim.sub','',true)");
  await failure(update,[shift,target,"10:00","11:00",2],/UNAUTHORIZED/);
});

test("cancellation is read-only until confirmed, frees exactly one place, and works after event deletion", async () => {
  await pledge("Apfelkuchen",hash("a"));
  await pledge("Kirschkuchen",hash("b"));
  const { rows } = await db.query("select public.get_donation_cancellation_details($1) as data",[hash("a")]);
  assert.equal(rows[0].data.item_description,"Apfelkuchen");
  assert.equal((await db.query("select count(*)::int as count from public.donation_pledges")).rows[0].count,2);
  await db.query("select public.admin_delete_event($1)",[event]);
  await failure("select public.register_donation($1,'Max','Test','Kuchen',$2)",[request,hash("c")],/EVENT_NOT_FOUND/);
  await failure("select public.get_public_donations('test')",[],/EVENT_NOT_FOUND/);
  await db.query("select public.cancel_donation($1)",[hash("a")]);
  await failure("select public.cancel_donation($1)",[hash("a")],/INVALID_TOKEN/);
  assert.equal((await db.query("select count(*)::int as count from public.donation_pledges")).rows[0].count,1);
  await db.query("update public.events set deleted_at=null,active=true,registration_open=true where id=$1",[event]);
  await pledge("Nusskuchen",hash("c"));
});

test("admin edits respect occupied capacity and deleting offers requires removing their pledges", async () => {
  await pledge("Apfelkuchen",hash("a"));
  await pledge("Kirschkuchen",hash("b"));
  const update = "select public.admin_upsert_donation($1,$2,'Kuchen','Neu','09:30','10:30',$3,$4)";
  await failure(update,[request,day,1,true],/CAPACITY_BELOW_REGISTRATIONS/);
  await db.query(update,[request,day,3,false]);
  await failure("select public.register_donation($1,'Max','Test','Kuchen',$2)",[request,hash("c")],/REGISTRATION_CLOSED/);
  await failure("select public.admin_delete_donation($1)",[request],/DONATION_HAS_PLEDGES/);
  const { rows } = await db.query("select public.admin_list_donations($1) as data",[event]);
  assert.equal(rows[0].data[0].description,"Neu");
  for (const p of rows[0].data[0].pledges) await db.query("select public.admin_delete_donation_pledge($1)",[p.id]);
  await db.query("select public.admin_delete_donation($1)",[request]);
  assert.deepEqual((await db.query("select public.get_public_donations('test') as data")).rows[0].data,[]);
});

test("validation, RLS and server-side administrator permissions reject invalid requests", async () => {
  await failure("select public.register_donation($1,' ','Test','Kuchen',$2)",[request,hash("a")],/INVALID_INPUT/);
  await failure("select public.register_donation($1,'Anna','Test','Kuchen',null)",[request],/INVALID_TOKEN/);
  await failure("select public.admin_upsert_donation(null,$1,'Kuchen','','10:00','09:00',2,true)",[day],/INVALID_INPUT/);
  await db.query("select set_config('request.jwt.claim.sub','',true)");
  await failure("select public.admin_list_donations($1)",[event],/UNAUTHORIZED/);
  await failure("select public.admin_delete_donation($1)",[request],/UNAUTHORIZED/);
  await db.exec("set local role anon");
  await failure("select * from public.donation_pledges",[],/permission denied/);
  await failure("select public.admin_list_donations($1)",[event],/permission denied/);
  await db.query("select public.register_donation($1,'Anna','Test','Kuchen',$2)",[request,hash("a")]);
  await db.exec("reset role");
});

test("donation cancellation leaves existing helper registrations and their cancellation functions intact", async () => {
  const shift = "00000000-0000-0000-0000-000000000005";
  await db.query(`insert into public.shifts(id,event_day_id,name,start_time,end_time,capacity)
    values($1,$2,'Verkauf','10:00','11:00',2)`,[shift,day]);
  await db.query("select public.register_for_shift($1,'Anna','Test',$2)",[shift,hash("f")]);
  await pledge("Apfelkuchen",hash("a"));
  await db.query("select public.cancel_donation($1)",[hash("a")]);
  assert.equal((await db.query("select public.get_cancellation_details($1) as data",[hash("f")])).rows[0].data.shift_name,"Verkauf");
  await db.query("select public.cancel_registration($1)",[hash("f")]);
});
