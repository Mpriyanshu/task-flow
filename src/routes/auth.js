const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db/database');
const { authenticate, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();
const uid = () => Math.random().toString(36).slice(2, 9);

// POST /api/auth/signup
router.post('/signup', (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password)
    return res.status(400).json({ error: 'name, email, and password are required' });

  if (password.length < 6)
    return res.status(400).json({ error: 'Password must be at least 6 characters' });

  const existing = db.prepare('SELECT id FROM users WHERE email=?').get(email.toLowerCase());
  if (existing) return res.status(409).json({ error: 'Email already registered' });

  const initials = name.trim().split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
  const colors = ['#7c6af7', '#34c47c', '#f5a623', '#4d9ef7', '#f05252', '#f087b3'];
  const color = colors[Math.floor(Math.random() * colors.length)];
  const hashedPassword = bcrypt.hashSync(password, 10);
  const id = uid();

  db.prepare(
    'INSERT INTO users (id,name,email,password,role,color,avatar) VALUES (?,?,?,?,?,?,?)'
  ).run(id, name.trim(), email.toLowerCase(), hashedPassword, 'member', color, initials);

  const user = db.prepare('SELECT id,name,email,role,color,avatar FROM users WHERE id=?').get(id);
  const token = jwt.sign({ id }, JWT_SECRET, { expiresIn: '7d' });

  res.status(201).json({ user, token });
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ error: 'Email and password required' });

  const user = db.prepare('SELECT * FROM users WHERE email=?').get(email.toLowerCase());
  if (!user || !bcrypt.compareSync(password, user.password))
    return res.status(401).json({ error: 'Invalid email or password' });

  const { password: _, ...safeUser } = user;
  const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ user: safeUser, token });
});

// GET /api/auth/me
router.get('/me', authenticate, (req, res) => {
  res.json(req.user);
});

module.exports = router;
