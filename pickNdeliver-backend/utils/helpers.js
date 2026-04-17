const jwt = require('jsonwebtoken');

exports.generateToken = (payload) => {
  return jwt.sign(payload, process.env.PASSWORD_KEY, { expiresIn: '30d' });
};
