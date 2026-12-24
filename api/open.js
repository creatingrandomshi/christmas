// Runs on Vercel's server only. Keep the repo private: passwords are below.
const crypto = require('crypto');
const images = require('./_image');
const list = { dipu: 'nashedi', ayan: 'zehru', zishan: 'buslim', harshu: 'harshi', tanu: 'vion',
  angad: 'ngr', kebin: 'autism', priyanshu: 'obese', cumran: 'unloved', tinu: 'cistar' };
const hash = s => crypto.createHash('sha256').update(s.trim().toLowerCase()).digest();

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { id, password } = req.body || {};
  const real = typeof id === 'string' && Object.prototype.hasOwnProperty.call(list, id) ? list[id] : null;
  if (!real || typeof password !== 'string' || !crypto.timingSafeEqual(hash(password), hash(real))) {
    await new Promise(r => setTimeout(r, 1500)); // slows down guessing
    return res.status(401).json({ error: 'Wrong password' });
  }
  res.status(200).json({ image: id === 'tinu' ? images.special : images.usual });
};
