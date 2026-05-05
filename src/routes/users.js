const express = require('express');
const db = require('../db/database');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/users — list all users (admin only)
router.get('/', authenticate, requireAdmin, (req, res) => {
  const users = db.prepare('SELECT id,name,email,role,color,avatar,created_at FROM users ORDER BY created_at').all();
  res.json(users);
});

// GET /api/users/me/tasks — current user's tasks
router.get('/me/tasks', authenticate, (req, res) => {
  const { status } = req.query;
  let query = `
    SELECT t.*, p.name as project_name, p.color as project_color
    FROM tasks t LEFT JOIN projects p ON p.id=t.project_id
    WHERE t.assignee_id=?
  `;
  const params = [req.user.id];
  if (status) { query += ' AND t.status=?'; params.push(status); }
  query += ' ORDER BY t.due_date ASC, t.priority DESC';
  res.json(db.prepare(query).all(...params));
});

// PUT /api/users/me — update own profile
router.put('/me', authenticate, (req, res) => {
  const { name, color } = req.body;
  db.prepare('UPDATE users SET name=COALESCE(?,name), color=COALESCE(?,color) WHERE id=?')
    .run(name||null, color||null, req.user.id);

  // Update avatar initials if name changed
  if (name) {
    const avatar = name.trim().split(' ').map(w=>w[0]).join('').toUpperCase().slice(0,2);
    db.prepare('UPDATE users SET avatar=? WHERE id=?').run(avatar, req.user.id);
  }

  const user = db.prepare('SELECT id,name,email,role,color,avatar FROM users WHERE id=?').get(req.user.id);
  res.json(user);
});

// PUT /api/users/:userId/role — admin only, change role
router.put('/:userId/role', authenticate, requireAdmin, (req, res) => {
  const { role } = req.body;
  if (!['admin','member'].includes(role))
    return res.status(400).json({ error: 'Role must be admin or member' });

  db.prepare('UPDATE users SET role=? WHERE id=?').run(role, req.params.userId);
  const user = db.prepare('SELECT id,name,email,role,color,avatar FROM users WHERE id=?').get(req.params.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

module.exports = router;
