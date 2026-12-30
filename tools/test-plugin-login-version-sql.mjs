import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.APCP_PGLITE_MODULE).href);
const db=new PGlite();
const a='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const rpc='select public.record_apcp_plugin_login_version($1)';
const table='apcp_telemetry_private.plugin_login_versions';
try {
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid primary key); CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; INSERT INTO auth.users VALUES ('${a}'),('${b}');`);
 await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261230082441_record_apcp_latest_plugin_login_version.sql',import.meta.url),'utf8'));
 const role=async (r,id='')=>{await db.exec('RESET ROLE; SET ROLE '+r);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])};
 await role('anon');await assert.rejects(db.query(rpc,['2.3.048']));
 await role('authenticated');await assert.rejects(db.query(rpc,['2.3.048']));
 await role('authenticated',a);await db.query(rpc,['2.3.048']);await assert.rejects(db.query(rpc,['invalid']));await assert.rejects(db.query(`SELECT * FROM ${table}`));await assert.rejects(db.query(`INSERT INTO ${table} (user_id,plugin_version) VALUES ($1,'2.3.144')`,[b]));
 await db.exec('RESET ROLE');const old=(await db.query(`select plugin_version,last_login_at from ${table} where user_id=$1`,[a])).rows[0];assert.equal(old.plugin_version,'2.3.048');
 await role('authenticated',a);await db.query(rpc,['2.3.144']);await role('authenticated',b);await db.query(rpc,['2.3.048']);
 await db.exec('RESET ROLE');const rows=(await db.query(`select user_id,plugin_version,last_login_at from ${table} order by user_id`)).rows;assert.equal(rows.length,2);assert.equal(rows[0].plugin_version,'2.3.144');assert(rows[0].last_login_at>=old.last_login_at);assert.equal(rows[1].plugin_version,'2.3.048');
 console.log('PASS: one latest row per account; authenticated only; no caller ID or timestamps; invalid version denied; private table denied; old version replaced.');
}finally{await db.close()}