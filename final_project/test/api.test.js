const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../index.js');

let server, base;
before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

const call = async (method, path, body, cookie) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie && { cookie }) },
    body: body && JSON.stringify(body),
  });
  return {
    status: res.status,
    body: await res.json(),
    cookie: res.headers.get('set-cookie')?.split(';')[0],
  };
};

const signIn = async (username) => {
  const creds = { username, password: 'password123' };
  assert.equal((await call('POST', '/register', creds)).status, 201);
  const login = await call('POST', '/customer/login', creds);
  assert.equal(login.status, 200);
  return login.cookie;
};

test('lists and searches books', async () => {
  assert.equal(Object.keys((await call('GET', '/')).body).length, 10);
  assert.equal((await call('GET', '/isbn/1')).body.title, 'Things Fall Apart');
  assert.equal((await call('GET', '/isbn/99')).status, 404);
  assert.equal((await call('GET', '/isbn/constructor')).status, 404);
  assert.deepEqual(Object.keys((await call('GET', '/author/jane%20austen')).body), ['8']);
  assert.equal(Object.keys((await call('GET', '/author/Unknown')).body).length, 4);
  assert.deepEqual(Object.keys((await call('GET', '/title/fairy')).body), ['2']);
  assert.equal((await call('GET', '/title/nope')).status, 404);
  assert.deepEqual((await call('GET', '/review/1')).body, {});
});

test('Axios routes match the direct routes', async () => {
  for (const [viaAxios, direct] of [
    ['/async/books', '/'],
    ['/async/isbn/1', '/isbn/1'],
    ['/async/isbn/99', '/isbn/99'],
    ['/async/author/Jane%20Austen', '/author/Jane%20Austen'],
    ['/async/title/Fairy%20tales', '/title/Fairy%20tales'],
    ['/async/title/nope', '/title/nope'],
  ]) {
    const [a, b] = [await call('GET', viaAxios), await call('GET', direct)];
    assert.deepEqual([a.status, a.body], [b.status, b.body]);
  }
});

test('validates registration and login', async () => {
  assert.equal((await call('POST', '/register')).status, 400);
  assert.equal((await call('POST', '/register', { username: '__proto__', password: 'password123' })).status, 400);
  assert.equal((await call('POST', '/register', { username: 'shorty', password: 'abc' })).status, 400);
  assert.equal((await call('POST', '/customer/login', { username: 'ghost', password: 'password123' })).status, 401);
  await signIn('carol');
  assert.equal((await call('POST', '/customer/login', { username: 'carol', password: 'wrong-pass' })).status, 401);
});

test('simultaneous registrations of one username create one user', async () => {
  const creds = { username: 'racer', password: 'password123' };
  const results = await Promise.all(Array.from({ length: 5 }, () => call('POST', '/register', creds)));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409, 409, 409]);
});

test('review changes require login', async () => {
  assert.equal((await call('PUT', '/customer/auth/review/1', { review: 'x' })).status, 401);
  assert.equal((await call('DELETE', '/customer/auth/review/1')).status, 401);
});

test('serves the web page', async () => {
  const res = await fetch(`${base}/app`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /<title>BooksOnline/);
});

test('logout ends the session', async () => {
  const cookie = await signIn('dave');
  const path = '/customer/auth/review/2';
  assert.equal((await call('PUT', path, { review: 'Good' }, cookie)).status, 201);
  assert.equal((await call('POST', '/customer/logout', undefined, cookie)).status, 200);
  assert.equal((await call('DELETE', path, undefined, cookie)).status, 401);
});

test('simultaneous users manage only their own reviews', async () => {
  const [alice, bob] = await Promise.all([signIn('alice'), signIn('bob')]);
  const path = '/customer/auth/review/1';

  const added = await Promise.all([
    call('PUT', path, { review: 'Great' }, alice),
    call('PUT', `${path}?review=Fine`, undefined, bob),
  ]);
  assert.deepEqual(added.map((r) => r.status), [201, 201]);
  assert.deepEqual((await call('GET', '/review/1')).body, { alice: 'Great', bob: 'Fine' });

  assert.equal((await call('PUT', path, { review: 'Superb' }, alice)).status, 200);
  assert.equal((await call('PUT', path, { review: ' ' }, alice)).status, 400);
  assert.equal((await call('PUT', '/customer/auth/review/99', { review: 'x' }, alice)).status, 404);

  assert.equal((await call('DELETE', path, undefined, bob)).status, 200);
  assert.equal((await call('DELETE', path, undefined, bob)).status, 404);
  assert.deepEqual((await call('GET', '/review/1')).body, { alice: 'Superb' });
});
