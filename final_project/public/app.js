const $ = (id) => document.getElementById(id);

// The session cookie is what grants access; this only remembers whose name to show.
let user = sessionStorage.getItem('user');
let search = null; // { field, text }, or null for all books
let authMode = 'login';
let latestLoad = 0;
let draft = null; // { isbn, text } kept when the session ends mid-save

const api = async (method, path, body) => {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body && { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('Cannot reach the server. Check that it is running.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data.message ?? 'Something went wrong'), { status: res.status });
  }
  return data;
};

// Builds elements with textContent, so review text can never run as HTML.
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const setUser = (name) => {
  user = name;
  if (name) sessionStorage.setItem('user', name);
  else sessionStorage.removeItem('user');
  $('signed-in').hidden = !name;
  $('signed-out').hidden = Boolean(name);
  $('who').textContent = name ?? '';
};

const reviewForm = (isbn, reviews) => {
  const mine = Object.hasOwn(reviews, user) ? reviews[user] : null;
  const text = el('textarea', { rows: 3, required: true, value: mine ?? '' });
  if (draft?.isbn === isbn) {
    text.value = draft.text;
    draft = null;
  }
  const error = el('p', { className: 'error' });
  error.setAttribute('role', 'alert');
  const actions = el('div', { className: 'actions' });
  const form = el('form', { className: 'review-form' },
    el('label', {}, mine === null ? 'Write a review' : 'Your review', text), error, actions);

  const run = async (method, body) => {
    const buttons = [...actions.children];
    buttons.forEach((b) => { b.disabled = true; });
    try {
      const { message, reviews: updated } = await api(method, `/customer/auth/review/${isbn}`, body);
      // Replace only this card, so drafts on other books are kept.
      const card = form.closest('li');
      card.querySelector('.review-area').replaceWith(reviewArea(isbn, updated));
      $('status').textContent = message;
    } catch (err) {
      if (err.status === 401) {
        if (method === 'PUT') draft = { isbn, text: text.value };
        setUser(null);
        openAuth('login', 'Your session has ended. Log in again to continue.');
      }
      error.textContent = err.message;
      buttons.forEach((b) => { b.disabled = false; });
    }
  };

  if (mine !== null) {
    actions.append(el('button', {
      type: 'button', className: 'plain', textContent: 'Delete', onclick: () => run('DELETE'),
    }));
  }
  actions.append(el('button', { textContent: mine === null ? 'Add review' : 'Save changes' }));
  form.onsubmit = (event) => {
    event.preventDefault();
    run('PUT', { review: text.value });
  };
  return form;
};

const reviewArea = (isbn, reviews) => {
  const entries = Object.entries(reviews);
  const area = el('div', { className: 'review-area' }, el('h3', { textContent: 'Reviews' }));
  area.append(entries.length
    ? el('ul', { className: 'reviews' }, ...entries.map(([name, review]) =>
        el('li', {}, el('strong', { textContent: name === user ? `${name} (you)` : name }), review)))
    : el('p', { className: 'meta', textContent: 'No reviews yet.' }));
  if (user) area.append(reviewForm(isbn, reviews));
  return area;
};

const load = async () => {
  const id = ++latestLoad;
  let books = {};
  let status;
  try {
    if (!search) {
      books = await api('GET', '/');
    } else {
      const found = await api('GET', `/${search.field}/${encodeURIComponent(search.text)}`);
      books = search.field === 'isbn' ? { [search.text]: found } : found;
    }
    const count = Object.keys(books).length;
    status = `${count} ${count === 1 ? 'book' : 'books'}`;
  } catch (err) {
    status = err.status === 404 ? `No books match "${search.text}".` : err.message;
  }
  if (id !== latestLoad) return; // a newer search has started
  $('status').textContent = status;
  $('books').replaceChildren(...Object.entries(books).map(([isbn, book]) =>
    el('li', {},
      el('h2', { textContent: book.title }),
      el('p', { className: 'meta', textContent: `${book.author} · ISBN ${isbn}` }),
      reviewArea(isbn, book.reviews))));
};

const openAuth = (mode, message = '') => {
  authMode = mode;
  const label = mode === 'login' ? 'Log in' : 'Register';
  $('auth-title').textContent = label;
  $('auth-submit').textContent = label;
  $('auth-hint').hidden = mode === 'login';
  $('auth-error').textContent = message;
  $('auth-form').elements.password.autocomplete =
    mode === 'login' ? 'current-password' : 'new-password';
  $('auth').showModal();
};

$('auth-form').onsubmit = async (event) => {
  event.preventDefault();
  const { username, password } = Object.fromEntries(new FormData(event.target));
  $('auth-submit').disabled = true;
  $('auth-error').textContent = '';
  try {
    if (authMode === 'register') await api('POST', '/register', { username, password });
    await api('POST', '/customer/login', { username, password });
    setUser(username);
    event.target.reset();
    $('auth').close();
    await load();
  } catch (err) {
    $('auth-error').textContent = err.message;
  } finally {
    $('auth-submit').disabled = false;
  }
};

$('auth-cancel').onclick = () => $('auth').close();
document.querySelectorAll('[data-auth]').forEach((button) => {
  button.onclick = () => openAuth(button.dataset.auth);
});

$('logout').onclick = async () => {
  try {
    await api('POST', '/customer/logout');
    setUser(null);
    await load();
  } catch (err) {
    $('status').textContent = err.message;
  }
};

$('search').onsubmit = (event) => {
  event.preventDefault();
  const text = $('query').value.trim();
  search = text ? { field: $('field').value, text } : null;
  load();
};
$('show-all').onclick = () => {
  $('query').value = '';
  search = null;
  load();
};

setUser(user);
load();
