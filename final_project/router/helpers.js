const books = require('./booksdb.js');

// Forwards rejected promises to the error handler (Express 4 does not).
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// The data is in memory, but these are async so that a real database can
// replace it without changing the routes.
const getAllBooks = async () => books;

const getBookByIsbn = async (isbn) =>
  Object.hasOwn(books, isbn) ? books[isbn] : undefined;

// Case-insensitive partial match on "author" or "title", keyed by ISBN.
const searchBooks = async (field, text) => {
  const needle = text.trim().toLowerCase();
  if (!needle) return {};
  return Object.fromEntries(
    Object.entries(books).filter(([, book]) => book[field].toLowerCase().includes(needle))
  );
};

module.exports = { asyncHandler, getAllBooks, getBookByIsbn, searchBooks };
