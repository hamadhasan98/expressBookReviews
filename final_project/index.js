const path = require('node:path');
const express = require('express');
const jwt = require('jsonwebtoken');
const session = require('express-session');
const { JWT_SECRET, SESSION_SECRET, PORT } = require('./config.js');
const customer_routes = require('./router/auth_users.js').authenticated;
const genl_routes = require('./router/general.js').general;

const app = express();

app.use(express.json());

app.use('/customer', session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 60 * 60 * 1000 },
}));

// Everything under /customer/auth needs a session holding a valid JWT.
app.use('/customer/auth', (req, res, next) => {
  const token = req.session.authorization?.accessToken;
  if (!token) {
    return res.status(401).json({ message: 'Please log in first' });
  }
  jwt.verify(token, JWT_SECRET, (err, payload) => {
    if (err) {
      return res.status(401).json({ message: 'Session expired or invalid, please log in again' });
    }
    req.user = payload.username;
    next();
  });
});

app.use('/app', express.static(path.join(__dirname, 'public')));
app.use('/customer', customer_routes);
app.use('/', genl_routes);

app.use((req, res) => res.status(404).json({ message: 'Route not found' }));

// Express recognises error handlers by their four parameters.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ message: status < 500 ? err.message : 'Internal server error' });
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`Server is running on http://localhost:${PORT}`));
}

module.exports = app;
