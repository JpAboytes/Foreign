// Borrado de cuenta de punta a punta contra Auth, Storage y Edge Functions reales de un Supabase LOCAL.
// Cómo correrla: ver supabase/tests/README.md (sección «Integración»).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { after, before, describe, test } from 'node:test';

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY, DB_URL } = process.env;
assert.ok(API_URL && ANON_KEY && SERVICE_ROLE_KEY && DB_URL, 'Faltan API_URL, ANON_KEY, SERVICE_ROLE_KEY o DB_URL');

// La prueba crea y borra cuentas: nunca contra un proyecto remoto.
for (const value of [API_URL, DB_URL]) {
  const url = new URL(value);
  if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.searchParams.has('host') || url.searchParams.has('hostaddr')) {
    throw new Error(`Solo corre contra localhost/127.0.0.1, no contra ${url.hostname}`);
  }
}

const require = createRequire(new URL('../../../MyApp/package.json', import.meta.url));
const { createClient } = require('@supabase/supabase-js');

const BUCKETS = ['avatars', 'post-images', 'housing-photos', 'plan-photos'];
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const PASSWORD = `Pw-${randomUUID()}`;
const RUN = randomUUID().slice(0, 8);
const created = [];

const newClient = (key = ANON_KEY) =>
  createClient(API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
const service = newClient(SERVICE_ROLE_KEY);

const psql = (sql) =>
  execFileSync('psql', [DB_URL, '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-f', '-'], {
    input: sql,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  }).trim();
const count = (from) => Number(psql(`select count(*) from ${from};`));

const emailHash = (email) => createHash('sha256').update(email).digest('hex');

async function signUp(label) {
  const email = `borrado-${RUN}-${label}@test.invalid`;
  const client = newClient();
  const { data, error } = await client.auth.signUp({
    email,
    password: PASSWORD,
    options: { data: { name: `Prueba ${label}`, terms_version: '2026-10' } },
  });
  assert.ifError(error);
  assert.ok(data.session, 'signUp no devolvió sesión (¿enable_confirmations activo?)');
  const user = { id: data.user.id, email, client, session: data.session };
  created.push(user);
  return user;
}

// Sube con la sesión del propio usuario, así pasan las políticas y los límites de cada bucket.
async function upload(user, bucket, names) {
  for (let i = 0; i < names.length; i += 20) {
    await Promise.all(
      names.slice(i, i + 20).map(async (name) => {
        const { error } = await user.client.storage
          .from(bucket)
          .upload(`${user.id}/${name}`, PNG, { contentType: 'image/png' });
        assert.ifError(error);
      }),
    );
  }
}

async function uploadFiles(user, manyPosts) {
  await upload(user, 'avatars', ['avatar.png']);
  await upload(user, 'post-images', ['post.png', 'sub/carpeta/anidada.png']);
  if (manyPosts) await upload(user, 'post-images', Array.from({ length: 105 }, (_, i) => `lote-${i}.png`));
  await upload(user, 'housing-photos', ['cuarto.png']);
  await upload(user, 'plan-photos', ['plan.png']);
}

const objects = (user) =>
  Object.fromEntries(
    BUCKETS.map((b) => [b, count(`storage.objects where bucket_id = '${b}' and name like '${user.id}/%'`)]),
  );
const NO_OBJECTS = Object.fromEntries(BUCKETS.map((b) => [b, 0]));

// Contenido propio de `u`, con `o` como contraparte y `w` como tercero (el bloqueado).
function seed(u, o, w) {
  const post = randomUUID();
  const otherPost = randomUUID();
  const question = randomUUID();
  const answer = randomUUID();
  const chat = randomUUID();
  const place = randomUUID();
  const plan = randomUUID();
  const otherPlan = randomUUID();
  const raite = randomUUID();
  const otherRaite = randomUUID();
  const image = (user, name) => `${API_URL}/storage/v1/object/public/post-images/${user.id}/${name}`;
  psql(`
begin;
insert into public.adult_confirmations (user_id) values ('${u.id}'), ('${o.id}') on conflict do nothing;
insert into public.posts (id, user_id, image_url, caption) values
  ('${post}', '${u.id}', '${image(u, 'post.png')}', 'hola'),
  ('${otherPost}', '${o.id}', '${image(o, 'post.png')}', 'hola');
insert into public.comments (post_id, user_id, text) values ('${otherPost}', '${u.id}', 'va'), ('${post}', '${o.id}', 'va');
insert into public.post_likes (post_id, user_id) values ('${otherPost}', '${u.id}'), ('${post}', '${o.id}');
insert into public.forum_questions (id, user_id, title) values ('${question}', '${o.id}', 'dudas');
insert into public.forum_answers (id, question_id, user_id, content) values ('${answer}', '${question}', '${u.id}', 'claro');
insert into public.forum_answer_likes (answer_id, user_id) values ('${answer}', '${o.id}');
insert into public.forum_answer_comments (answer_id, user_id, content) values ('${answer}', '${u.id}', 'y también');
insert into public.friendships (requester_id, addressee_id, status) values ('${u.id}', '${o.id}', 'pending');
update public.friendships set status = 'accepted' where requester_id = '${u.id}';
insert into public.blocks (blocker_id, blocked_id) values ('${u.id}', '${w.id}');
insert into public.mentors (user_id, bio) values ('${u.id}', 'mentor');
insert into public.chat_sessions (id, mentor_id, student_id) values ('${chat}', '${u.id}', '${o.id}');
insert into public.messages (session_id, sender_id, text) values ('${chat}', '${u.id}', 'hola'), ('${chat}', '${o.id}', 'hola');
insert into public.map_locations (id, created_by, title, latitude, longitude, image_urls)
  values ('${place}', '${u.id}', 'café', 24.8, -107.4, array['${image(u, 'post.png')}']);
insert into public.map_location_ratings (location_id, user_id, stars) values ('${place}', '${u.id}', 5);
insert into public.roomie_profiles (user_id, schedule, cleanliness, guests, noise, smoking, pets)
  values ('${u.id}', 1, 1, 1, 1, 1, 1);
insert into public.housing_listings (owner_id, kind, campus_id, zone, price_mxn, available_from, photo_paths)
  select '${u.id}', 'room', id, 'Centro', 3000, current_date, array['${u.id}/cuarto.png'] from public.campuses limit 1;
insert into public.plans (id, organizer_id, campus_id, title, category, place, starts_at, starts_tz, capacity, photo_path)
  select v.id::uuid, v.org::uuid, c.id, 'comer', 'food', 'plaza', now() + interval '1 day', 'America/Tijuana', 5, v.photo
    from (select id from public.campuses limit 1) c,
         (values ('${plan}', '${u.id}', '${u.id}/plan.png'), ('${otherPlan}', '${o.id}', null)) as v(id, org, photo);
insert into public.plan_attendees (plan_id, user_id, status) values
  ('${plan}', '${u.id}', 'going'), ('${plan}', '${o.id}', 'going'),
  ('${otherPlan}', '${o.id}', 'going'), ('${otherPlan}', '${u.id}', 'going');
insert into public.plan_messages (plan_id, sender_id, text) values ('${otherPlan}', '${u.id}', 'llego'), ('${plan}', '${o.id}', 'va');
insert into public.raites (id, driver_id, origin, destination, departs_at, departure_tz, university)
  select v.id::uuid, v.driver::uuid, 'casa', 'campus', now() + interval '1 day', 'America/Tijuana', c.short_name
    from (select short_name from public.campuses limit 1) c,
         (values ('${raite}', '${u.id}'), ('${otherRaite}', '${o.id}')) as v(id, driver);
insert into public.raite_seats (raite_id, passenger_id, status) values ('${raite}', '${o.id}', 'accepted'), ('${otherRaite}', '${u.id}', 'accepted');
-- Solicitudes de raite en ambos sentidos: en la de la contraparte, el usuario queda como destinatario y quien acepta.
insert into public.raite_requests (requester_id, to_lat, to_lng, recipients) values
  ('${u.id}', 24.8, -107.4, array['${o.id}']::uuid[]), ('${o.id}', 24.8, -107.4, array['${u.id}', '${w.id}']::uuid[]);
update public.raite_requests set status = 'accepted', accepted_by = '${u.id}' where requester_id = '${o.id}';
insert into public.reports (reporter_id, target_type, target_id, reason) values
  ('${u.id}', 'post', '${otherPost}', 'spam'),
  ('${o.id}', 'post', '${post}', 'spam'),
  ('${o.id}', 'user', '${u.id}', 'spam');
insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[${randomUUID()}]', '${u.id}', 'android');
insert into public.analytics_events (user_id, name, platform) values ('${u.id}', 'app_open', 'android');
insert into public.university_verifications (user_id, university, email)
  select '${u.id}', short_name, '${u.email}' from public.campuses limit 1;
insert into public.university_requests (user_id, name, campus, city, state, email, status)
  values ('${u.id}', 'Universidad Prueba', 'Centro', 'Culiacán', 'Sinaloa', '${u.email}', 'rejected');
with s as (
  insert into private.university_code_sends (user_id, email_hash) values ('${u.id}', '${emailHash(u.email)}') returning id
)
insert into private.university_codes (user_id, send_id, email, code_hash, expires_at)
  select '${u.id}', id, '${u.email}', 'x', now() + interval '10 minutes' from s;
commit;`);
}

// Dónde aparecen el uid o el correo en cualquier columna de texto, uuid, arreglo o JSON de public y private.
function sweep(user) {
  const columns = psql(`
select format('%I.%I', table_schema, table_name) || '|' || format('%I', column_name)
  from information_schema.columns
  join information_schema.tables using (table_schema, table_name)
 where table_schema in ('public', 'private') and table_type = 'BASE TABLE'
   and data_type in ('uuid', 'text', 'character varying', 'character', 'ARRAY', 'json', 'jsonb', 'USER-DEFINED');`)
    .split('\n')
    .map((line) => line.split('|'));
  assert.ok(columns.length > 50, 'el barrido no encontró las columnas');

  const query = columns
    .map(([table, column]) => {
      const has = (value) => `strpos(lower(${column}::text), '${value.toLowerCase()}') > 0`;
      let hasId = has(user.id);
      // Excepción documentada en 20261226000045_purga_avisos_enviados.sql: el registro de push ya enviados a OTRAS
      // personas conserva from_user_id/content_id hasta 7 días (también en docs/web/privacidad.html).
      if (table === 'public.push_queue' && column === 'data') {
        hasId = `(${hasId} and created_at <= now() - interval '7 days')`;
      }
      return `select '${table}.${column}', count(*) from ${table} where ${hasId} or ${has(user.email)} having count(*) > 0`;
    })
    .join('\nunion all ');
  return psql(`${query}\norder by 1;`).split('\n').filter(Boolean);
}

// Un reporte contra una cuenta conserva su id después de borrarla. Falta que el dueño decida si se guarda (y por cuánto
// tiempo) para moderación; mientras, se revisa aparte y sale como `todo` en lugar de ocultarse.
const REPORTED = 'public.reports.target_id|';
const reportResidue = (user) => sweep(user).filter((line) => line.startsWith(REPORTED));
const residue = (user) => sweep(user).filter((line) => !line.startsWith(REPORTED));
const PENDING = { todo: 'decisión del dueño: conservar o no los reportes contra cuentas borradas' };

async function invoke(name, token, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) Object.assign(headers, { Authorization: `Bearer ${token}`, apikey: ANON_KEY });
  const res = await fetch(`${API_URL}/functions/v1/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  return { status: res.status, text };
}

const exists = (user) => count(`auth.users where id = '${user.id}'`) === 1;

// Todo lo que es de `user` y debe sobrevivir al borrado de otra persona.
const snapshot = (user) => ({
  objects: objects(user),
  rows: psql(`
select (select count(*) from public.profiles where id = '${user.id}'),
       (select count(*) from public.posts where user_id = '${user.id}'),
       (select count(*) from public.forum_questions where user_id = '${user.id}'),
       (select count(*) from public.plans where organizer_id = '${user.id}'),
       (select count(*) from public.raites where driver_id = '${user.id}'),
       (select count(*) from public.raite_requests where requester_id = '${user.id}'),
       (select count(*) from public.reports where reporter_id = '${user.id}');`),
});

async function assertGone(user) {
  assert.deepEqual(objects(user), NO_OBJECTS, 'quedaron archivos en Storage');
  assert.equal(exists(user), false, 'sigue en auth.users');
  assert.equal(count(`auth.identities where user_id = '${user.id}'`), 0);
  const { data, error } = await newClient().auth.signInWithPassword({ email: user.email, password: PASSWORD });
  assert.ok(error, 'pudo volver a iniciar sesión');
  assert.equal(data.session, null);
  const refreshed = await newClient().auth.refreshSession({ refresh_token: user.session.refresh_token });
  assert.ok(refreshed.error, 'el refresh token sigue sirviendo');
}

let other;
let witness;

before(async () => {
  [other, witness] = await Promise.all([signUp('otro'), signUp('tercero')]);
  await uploadFiles(other, false);
});

after(async () => {
  if (!created.length) return;
  for (const user of created) {
    for (const bucket of BUCKETS) {
      const names = psql(`select name from storage.objects where bucket_id = '${bucket}' and name like '${user.id}/%';`)
        .split('\n')
        .filter(Boolean);
      if (names.length) assert.ifError((await service.storage.from(bucket).remove(names)).error);
    }
  }
  const ids = created.map((u) => `'${u.id}'`).join(',');
  const hashes = created.map((u) => `'${emailHash(u.email)}'`).join(',');
  const any = `array[${created.map((u) => `'%${u.id}%','%${u.email}%'`).join(',')}]`;
  // Lo que no cae en cascada al borrar auth.users.
  psql(`
delete from auth.users where id in (${ids});
delete from public.reports where target_type = 'user' and target_id in (${ids});
delete from public.raite_requests where recipients && array[${ids}]::uuid[];
delete from public.push_queue where data::text like any (${any});
delete from private.university_code_sends where email_hash in (${hashes});
delete from auth.audit_log_entries where payload::text like any (${any});`);
});

// Las comprobaciones de residuos van en su propia prueba para que un hallazgo no oculte lo demás.
describe('delete-account', { concurrency: false }, () => {
  let user;

  test('sin token responde 401 y no borra nada', async () => {
    assert.equal((await invoke('delete-account', null)).status, 401);
    assert.equal((await invoke('delete-account', ANON_KEY)).status, 401);
    assert.ok([other, witness].every(exists));
  });

  test('borra la cuenta y sus archivos, ignora el user_id del cuerpo y no toca lo ajeno', async () => {
    user = await signUp('titular');
    await uploadFiles(user, true);
    seed(user, other, witness);

    const mine = objects(user);
    assert.ok(mine['post-images'] > 100 && BUCKETS.every((b) => mine[b] > 0), JSON.stringify(mine));
    // Comprueba que el barrido sí ve los datos antes de borrar.
    const seeded = sweep(user).map((line) => line.split('|')[0]);
    for (const column of ['public.profiles.id', 'public.posts.user_id', 'public.reports.target_id',
      'public.raite_requests.recipients', 'public.university_requests.email', 'private.university_codes.email']) {
      assert.ok(seeded.includes(column), `el barrido no vio ${column}`);
    }
    const before = snapshot(other);

    const res = await invoke('delete-account', user.session.access_token, { user_id: other.id });
    assert.equal(res.status, 200, res.text);

    await assertGone(user);
    assert.equal(exists(other), true);
    assert.deepEqual(snapshot(other), before, 'cambió lo de otro usuario');
    assert.equal((await invoke('delete-account', user.session.access_token)).status, 401, 'el token viejo sigue sirviendo');
  });

  test('no quedan el uid ni el correo en public ni private', () => {
    assert.ok(user && !exists(user), 'la cuenta no se borró');
    assert.deepEqual(residue(user), [], 'residuos (columna|filas)');
  });

  test('los reportes contra la cuenta no conservan su id', PENDING, () => {
    assert.deepEqual(reportResidue(user), []);
  });
});

describe('admin-delete-user', { concurrency: false }, () => {
  let admin;
  let otherAdmin;
  let target;

  before(async () => {
    [admin, otherAdmin, target] = await Promise.all([signUp('admin'), signUp('admin2'), signUp('objetivo')]);
    psql(`insert into public.user_roles (user_id, role) values ('${admin.id}', 'admin'), ('${otherAdmin.id}', 'admin');`);
  });

  const call = (caller, userId) => invoke('admin-delete-user', caller.session.access_token, { user_id: userId });

  test('rechaza sin token, sin permisos, a sí mismo, a otro admin y un id inválido', async () => {
    assert.equal((await invoke('admin-delete-user', null, { user_id: target.id })).status, 401);
    for (const [caller, userId, status] of [
      [other, target.id, 403],
      [admin, admin.id, 422],
      [admin, otherAdmin.id, 422],
      [admin, 'no-es-un-uuid', 400],
    ]) {
      const res = await call(caller, userId);
      assert.equal(res.status, status, res.text);
    }
    assert.ok([admin, otherAdmin, target, other].every(exists), 'un rechazo borró una cuenta');
  });

  test('borra a un usuario normal y sus archivos sin tocar lo ajeno', async () => {
    // Contraparte nueva: `other` ya tiene su única solicitud de raite de la prueba anterior.
    const peer = await signUp('contraparte');
    await uploadFiles(peer, false);
    await uploadFiles(target, true);
    seed(target, peer, witness);
    assert.ok(objects(target)['post-images'] > 100);
    const before = snapshot(peer);

    const res = await call(admin, target.id);
    assert.equal(res.status, 200, res.text);

    await assertGone(target);
    assert.ok([admin, peer].every(exists));
    assert.deepEqual(snapshot(peer), before, 'cambió lo de otro usuario');
  });

  test('no quedan el uid ni el correo en public ni private', () => {
    assert.ok(!exists(target), 'la cuenta no se borró');
    assert.deepEqual(residue(target), [], 'residuos (columna|filas)');
  });

  test('los reportes contra la cuenta no conservan su id', PENDING, () => {
    assert.deepEqual(reportResidue(target), []);
  });
});
