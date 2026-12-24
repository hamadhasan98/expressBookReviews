const { randomBytes } = require('node:crypto');

// Users and sessions live in memory, so random per-run secrets lose nothing
// on restart. Set the variables if you add persistent storage.
const randomSecret = () => randomBytes(32).toString('hex');

module.exports = {
  PORT: process.env.PORT || 5000,
  JWT_SECRET: process.env.JWT_SECRET || randomSecret(),
  SESSION_SECRET: process.env.SESSION_SECRET || randomSecret(),
};
