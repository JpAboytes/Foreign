// Recorre los flujos críticos de la app exportada a web contra un Supabase LOCAL. Cómo correrlo: README.md de esta carpeta.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const { API_URL, ANON_KEY, DB_URL } = process.env;
if (!API_URL || !ANON_KEY || !DB_URL) throw new Error('Faltan API_URL, ANON_KEY o DB_URL');
// Crea y borra cuentas: nunca contra un proyecto remoto.
for (const value of [API_URL, DB_URL]) {
  const url = new URL(value);
  if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.searchParams.has('host') || url.searchParams.has('hostaddr')) {
    throw new Error(`Solo corre contra localhost/127.0.0.1, no contra ${url.hostname}`);
  }
}

const DIST = path.join(__dirname, 'dist');
const SHOTS = path.join(__dirname, 'capturas');
const PASSWORD = 'foreign-e2e-local';
const RUN = Date.now().toString(36);
const mail = (name) => `${name.toLowerCase()}.${RUN}@recorrido.test`;
const TERMS_VERSION = /TERMS_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(__dirname, '../services/auth.ts'), 'utf8'))[1];
const PHOTO = path.join(__dirname, '../assets/images/icon.png');
const REASON = 'Spam o publicidad';

const sql = (query) => execFileSync('psql', [DB_URL, '-XAtqc', query], { encoding: 'utf8' }).trim();

const createUser = async (name) => {
  const res = await fetch(`${API_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: mail(name), password: PASSWORD, data: { name: `${name} Prueba`, terms_version: TERMS_VERSION } }),
  });
  if (!res.ok) throw new Error(`No se pudo crear a ${name}: ${await res.text()}`);
  return (await res.json()).user.id;
};

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png', '.ttf': 'font/ttf' };
const serve = () =>
  new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let file = path.join(DIST, decodeURIComponent(req.url.split('?')[0]));
      if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
      res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });

const problems = [];

const main = async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('Falta exportar la app a e2e-web/dist (ver README.md)');
  fs.rmSync(SHOTS, { recursive: true, force: true });
  fs.mkdirSync(SHOTS);
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();

  const open = async (name) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-MX' });
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    page.on('pageerror', (error) => problems.push(`${name}: error de JavaScript: ${error.message}`));
    page.on('response', (res) => {
      // Al borrar la cuenta, cerrar la sesión local da 403 porque el usuario ya no existe.
      const expected = page.expectsFailure || (name === 'Nueva' && res.status() === 403 && res.url().includes('/auth/v1/logout'));
      if (res.status() >= 400 && !expected) problems.push(`${name}: HTTP ${res.status()} en ${res.url()}`);
    });
    // Las pantallas apiladas siguen montadas debajo: solo cuenta lo visible.
    page.id = (id) => page.getByTestId(id).filter({ visible: true }).first();
    page.text = (text) => page.getByText(text).filter({ visible: true }).first();
    page.button = (label) => page.getByRole('button', { name: label }).filter({ visible: true }).first();
    page.who = name;
    return page;
  };

  // Si un paso falla, los que siguen de esa persona no tienen sentido: se corta su recorrido.
  const step = async (page, name, run) => {
    try {
      await run();
      console.log(`ok    ${page.who}: ${name}`);
    } catch (error) {
      console.log(`FALLA ${page.who}: ${name}`);
      throw new Error(`${page.who}: ${name}: ${error.message}`);
    } finally {
      await page.screenshot({ path: path.join(SHOTS, `${page.who}-${name.replace(/\W+/g, '-')}.png`) }).catch(() => {});
    }
  };

  const signIn = async (page, email) => {
    await page.goto(base);
    await page.id('auth-tab-login').click();
    await page.id('login-email').fill(email);
    await page.id('login-password').fill(PASSWORD);
    await page.id('login-submit').click();
  };
  const enter = async (page, name) => {
    await signIn(page, mail(name));
    // Sin campus sale «Completa tu perfil» la primera vez.
    await page.id('complete-profile-skip').click();
    await page.id('tab-feed').waitFor();
  };
  const fromMenu = async (page, item) => {
    await page.id('drawer-open').click();
    await page.id(`drawer-item-${item}`).click();
  };

  const accountFlow = async () => {
    const page = await open('Nueva');
    const email = mail('nueva');
    await step(page, 'registro', async () => {
      await page.goto(base);
      await page.id('auth-tab-signup').click();
      await page.id('signup-name').fill('Nueva Prueba');
      await page.id('signup-origin').click();
      await page.id('signup-origin-search').fill('Jalisco');
      await page.id('signup-origin-option-Jalisco').click();
      await page.id('signup-university').click();
      await page.text('CETYS, Mexicali').click();
      await page.id('signup-interest-deportes').click();
      await page.id('signup-email').fill(`${email} `); // el autocompletado deja un espacio
      await page.id('signup-password').fill(PASSWORD);
      await page.id('signup-confirm-password').fill(PASSWORD);
      await page.id('signup-terms-checkbox').click();
      await page.id('signup-submit').click();
      await page.id('tab-feed').waitFor();
    });
    await step(page, 'la sesion sigue al reabrir', async () => {
      await page.goto(base);
      await page.id('tab-feed').waitFor();
    });
    await step(page, 'borrar cuenta pide la contrasena correcta', async () => {
      page.expectsFailure = true;
      await fromMenu(page, 'settings');
      await page.id('settings-delete-account').click();
      await page.id('settings-delete-password').fill('incorrecta1');
      await page.id('settings-delete-confirm').click();
      await page.text('Contraseña incorrecta').waitFor();
      page.expectsFailure = false;
    });
    await step(page, 'borrar cuenta', async () => {
      await page.id('settings-delete-password').fill(PASSWORD);
      await page.id('settings-delete-confirm').click();
      await page.id('auth-tab-login').waitFor();
      if (sql(`select count(*) from auth.users where email = '${email}'`) !== '0') throw new Error('la cuenta sigue en la base');
    });
    await step(page, 'ya no puede entrar', async () => {
      page.expectsFailure = true;
      await signIn(page, email);
      await page.text('Correo o contraseña incorrectos').waitFor();
    });
  };

  const socialFlow = async () => {
    const [anaId, betoId, adminId] = await Promise.all(['Ana', 'Beto', 'Admin'].map(createUser));
    sql(`insert into public.user_roles (user_id, role) values ('${adminId}', 'admin')`);
    const [ana, beto, admin] = await Promise.all(['Ana', 'Beto', 'Admin'].map(open));

    await Promise.all([step(ana, 'entrar', () => enter(ana, 'Ana')), step(beto, 'entrar', () => enter(beto, 'Beto'))]);
    await step(ana, 'mandar postal', async () => {
      await ana.id('feed-create-post').click();
      const [chooser] = await Promise.all([ana.waitForEvent('filechooser'), ana.id('create-post-gallery').click()]);
      await chooser.setFiles(PHOTO);
      await ana.id('create-post-caption').fill(`Postal ${RUN}`);
      await ana.id('create-post-submit').click();
      await ana.id('tab-feed').waitFor();
      await ana.text(`Postal ${RUN}`).waitFor();
    });
    const postId = sql(`select id from public.posts where user_id = '${anaId}'`);
    await step(ana, 'preguntar en el foro y buscarla sin acentos', async () => {
      const question = `¿Dónde rentar cerca del campus? ${RUN}`;
      await ana.id('tab-forum').click();
      await ana.id('forum-category-vivienda').click();
      await ana.text(/^(Preguntar|Hacer la primera)$/).click();
      await ana.id('new-question-text').fill(question);
      await ana.id('new-question-submit').click();
      await ana.text(question).waitFor();
      await ana.id('forum-search').fill(`donde ${RUN}`);
      await ana.text(/^1 /).waitFor({ timeout: 2000 }).catch(() => {}); // deja correr la búsqueda
      await ana.text(question).waitFor();
    });
    await step(beto, 'contestar la postal', async () => {
      await beto.goto(`${base}/extra/post?id=${postId}`);
      await beto.id('post-reply-input').fill('Qué bonita');
      await beto.id('post-reply-send').click();
      await beto.getByLabel('Ver el perfil de Beto Prueba').filter({ visible: true }).first().waitFor();
    });
    await step(beto, 'agregar a Ana', async () => {
      await beto.goto(`${base}/extra/friendProfile?uid=${anaId}`);
      await beto.button(/^Agregar/).click();
      await beto.text(/Pendiente|Solicitud enviada|Cancelar solicitud/).waitFor();
    });
    await step(ana, 'le llegan los avisos y acepta', async () => {
      await ana.goto(`${base}/extra/notifications`);
      await ana.text(/Beto/).waitFor();
      await ana.goto(`${base}/extra/friendRequest`);
      await ana.button(/^Aceptar/).click();
      // Exacto: 'Amigos' a secas también encuentra el título «Buscar amigos» y no esperaría a que se guarde.
      await ana.text(/^(Solicitud aceptada|Amigos)$/).waitFor();
      if (sql(`select status from public.friendships where requester_id = '${betoId}'`) !== 'accepted') throw new Error('la amistad no quedó aceptada');
    });
    await step(beto, 'mandar mensaje', async () => {
      await beto.goto(base);
      await fromMenu(beto, 'messages');
      await beto.id(`messages-item-${anaId}`).click();
      await beto.id('chat-input').fill('Hola, Ana');
      await beto.id('chat-send').click();
      await beto.text('Hola, Ana').waitFor();
    });
    await step(ana, 'contesta y a Beto le llega en vivo', async () => {
      await ana.goto(base);
      await fromMenu(ana, 'messages');
      await ana.id(`messages-item-${betoId}`).click();
      await ana.text('Hola, Ana').waitFor();
      await ana.id('chat-input').fill('Hola, Beto');
      await ana.id('chat-send').click();
      await beto.text('Hola, Beto').waitFor();
    });
    await step(beto, 'reportar la postal', async () => {
      await beto.goto(`${base}/extra/post?id=${postId}`);
      await beto.id('post-menu').click();
      await beto.button('Reportar').click();
      await beto.button(REASON).click();
      await beto.text('Reporte enviado').waitFor();
    });
    await step(admin, 'ver el reporte en el panel', async () => {
      await signIn(admin, mail('Admin'));
      await admin.id('admin-open-students').waitFor();
      await admin.goto(`${base}/reports`);
      await admin.text(REASON).waitFor();
    });
    await step(beto, 'bloquear a Ana quita su postal del inicio', async () => {
      await beto.goto(`${base}/extra/post?id=${postId}`);
      await beto.id('post-menu').click();
      await beto.button('Bloquear usuario').click();
      await beto.getByRole('button', { name: 'Bloquear', exact: true }).filter({ visible: true }).click();
      await beto.id('tab-feed').waitFor();
      await beto.goto(base);
      await beto.text('Todavía no hay postales').or(beto.locator('[data-testid^="post-"]').first()).first().waitFor();
      if (await beto.text(`Postal ${RUN}`).isVisible()) throw new Error('la postal de Ana sigue en el inicio');
    });
  };

  const results = await Promise.allSettled([accountFlow(), socialFlow()]);
  for (const result of results) if (result.status === 'rejected') problems.push(result.reason.message);
  await browser.close();
  server.close();
};

main()
  .catch((error) => problems.push(error.message))
  .finally(() => {
    sql(`delete from auth.users where email like '%.${RUN}@recorrido.test'`);
    if (problems.length) {
      console.error(`\n${problems.length} problema(s):\n- ${problems.join('\n- ')}`);
      process.exitCode = 1;
    } else console.log('\nTodo en orden.');
  });
