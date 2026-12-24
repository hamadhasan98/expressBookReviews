const express = require('express');
const jwt = require('jsonwebtoken');
const { promisify } = require('node:util');
const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { JWT_SECRET } = require('../config.js');
const { asyncHandler, getBookByIsbn } = require('./helpers.js');

const regd_users = express.Router();
const scryptAsync = promisify(scrypt);

const users = new Map(); // username -> { salt, hash }

const isValid = (username) =>
  typeof username === 'string' && /^[A-Za-z][\w.-]{2,29}$/.test(username);

const isTaken = (username) => users.has(username);

// Returns false if the username is taken.
const addUser = async (username, password) => {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  // Checked after the await: a simultaneous request may have registered it.
  if (users.has(username)) return false;
  users.set(username, { salt, hash });
  return true;
};

const authenticatedUser = async (username, password) => {
  const user = users.get(username);
  if (!user) return false;
  return timingSafeEqual(user.hash, await scryptAsync(password, user.salt, 64));
};

// Only registered users can log in
regd_users.post('/login', asyncHandler(async (req, res) => {
  const { username, password } = req.body;
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ message: 'Username and password are required' });
  }
  if (!(await authenticatedUser(username, password))) {
    return res.status(401).json({ message: 'Invalid username or password' });
  }
  // A fresh session id on login prevents session fixation.
  await promisify(req.session.regenerate).call(req.session);
  const accessToken = jwt.sign({ username }, JWT_SECRET, { expiresIn: '1h' });
  req.session.authorization = { accessToken };
  res.json({ message: 'Logged in successfully' });
}));

regd_users.post('/logout', asyncHandler(async (req, res) => {
  await promisify(req.session.destroy).call(req.session);
  res.clearCookie('connect.sid');
  res.json({ message: 'Logged out' });
}));

// Reviews are keyed by username, so users can only ever touch their own.

// Add or modify the logged-in user's review
regd_users.put('/auth/review/:isbn', asyncHandler(async (req, res) => {
  const review = req.body.review ?? req.query.review;
  if (typeof review !== 'string' || !review.trim()) {
    return res.status(400).json({ message: 'Review text is required' });
  }
  const book = await getBookByIsbn(req.params.isbn);
  if (!book) return res.status(404).json({ message: 'Book not found' });

  const exists = Object.hasOwn(book.reviews, req.user);
  book.reviews[req.user] = review.trim();
  res.status(exists ? 200 : 201).json({
    message: exists ? 'Review updated' : 'Review added',
    reviews: book.reviews,
  });
}));

// Delete the logged-in user's review
regd_users.delete('/auth/review/:isbn', asyncHandler(async (req, res) => {
  const book = await getBookByIsbn(req.params.isbn);
  if (!book) return res.status(404).json({ message: 'Book not found' });
  if (!Object.hasOwn(book.reviews, req.user)) {
    return res.status(404).json({ message: 'You have not reviewed this book' });
  }
  delete book.reviews[req.user];
  res.json({ message: 'Review deleted', reviews: book.reviews });
}));

module.exports = { authenticated: regd_users, isValid, isTaken, addUser };
