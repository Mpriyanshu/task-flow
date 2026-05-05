const express = require('express');
const db = require('../db/database');
const { authenticate, requireAdmin, requireProjectAccess } = require('../middleware/auth');

const router = express.Router();
const uid = () => Math.random().toString(36).slice(2, 9);

// GET /api/projects — list accessible projects
router.get('/', authenticate, (req, res) => {
  let projects;
  if (req.user.role === 'admin') {
    projects = db.prepare('SELECT * FROM projects ORDER BY created_at DESC').all();
  } else {
    projects = db.prepare(`
      SELECT p.* FROM projects p
      INNER JOIN project_members pm ON pm.project_id=p.id
      WHERE pm.user_id=?
      ORDER BY p.created_at DESC
    `).all(req.user.id);
  }

  // Attach members and task stats
  const result = projects.map(p => {
    const members = db.prepare(`
      SELECT u.id,u.name,u.email,u.role,u.color,u.avatar
      FROM users u INNER JOIN project_members pm ON pm.user_id=u.id
      WHERE pm.project_id=?
    `).all(p.id);

    const stats = db.prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status='done' THEN 1 ELSE 0 END) as done,
        SUM(CASE WHEN status='in-progress' THEN 1 ELSE 0 END) as in_progress,
        SUM(CASE WHEN status='todo' THEN 1 ELSE 0 END) as todo
      FROM tasks WHERE project_id=?
    `).get(p.id);

    return { ...p, members, stats };
  });

  res.json(result);
});

// POST /api/projects — admin only
router.post('/', authenticate, requireAdmin, (req, res) => {
  const { name, description, color, members } = req.body;
  if (!name) return res.status(400).json({ error: 'Project name is required' });

  const id = uid();
  db.prepare(
    'INSERT INTO projects (id,name,description,owner_id,color) VALUES (?,?,?,?,?)'
  ).run(id, name.trim(), description || '', req.user.id, color || '#7c6af7');

  // Add owner as member
  const memberIds = new Set([req.user.id, ...(members || [])]);
  const insertMember = db.prepare('INSERT OR IGNORE INTO project_members (project_id,user_id) VALUES (?,?)');
  memberIds.forEach(uid_ => insertMember.run(id, uid_));

  const project = db.prepare('SELECT * FROM projects WHERE id=?').get(id);
  const projectMembers = db.prepare(`
    SELECT u.id,u.name,u.email,u.role,u.color,u.avatar FROM users u
    INNER JOIN project_members pm ON pm.user_id=u.id WHERE pm.project_id=?
  `).all(id);

  res.status(201).json({ ...project, members: projectMembers });
});

// GET /api/projects/:projectId
router.get('/:projectId', authenticate, requireProjectAccess, (req, res) => {
  const p = db.prepare('SELECT * FROM projects WHERE id=?').get(req.params.projectId);
  if (!p) return res.status(404).json({ error: 'Project not found' });

  const members = db.prepare(`
    SELECT u.id,u.name,u.email,u.role,u.color,u.avatar FROM users u
    INNER JOIN project_members pm ON pm.user_id=u.id WHERE pm.project_id=?
  `).all(p.id);

  const stats = db.prepare(`
    SELECT COUNT(*) as total,
      SUM(CASE WHEN status='done' THEN 1 ELSE 0 END) as done,
      SUM(CASE WHEN status='in-progress' THEN 1 ELSE 0 END) as in_progress
    FROM tasks WHERE project_id=?
  `).get(p.id);

  res.json({ ...p, members, stats });
});

// PUT /api/projects/:projectId — admin only
router.put('/:projectId', authenticate, requireAdmin, (req, res) => {
  const { name, description, color, members } = req.body;
  const { projectId } = req.params;

  const existing = db.prepare('SELECT id FROM projects WHERE id=?').get(projectId);
  if (!existing) return res.status(404).json({ error: 'Project not found' });

  db.prepare(`
    UPDATE projects SET name=COALESCE(?,name), description=COALESCE(?,description),
    color=COALESCE(?,color), updated_at=datetime('now') WHERE id=?
  `).run(name || null, description || null, color || null, projectId);

  if (members && Array.isArray(members)) {
    db.prepare('DELETE FROM project_members WHERE project_id=?').run(projectId);
    const insertMember = db.prepare('INSERT OR IGNORE INTO project_members (project_id,user_id) VALUES (?,?)');
    const owner = db.prepare('SELECT owner_id FROM projects WHERE id=?').get(projectId);
    new Set([owner.owner_id, ...members]).forEach(uid_ => insertMember.run(projectId, uid_));
  }

  const project = db.prepare('SELECT * FROM projects WHERE id=?').get(projectId);
  const projectMembers = db.prepare(`
    SELECT u.id,u.name,u.email,u.role,u.color,u.avatar FROM users u
    INNER JOIN project_members pm ON pm.user_id=u.id WHERE pm.project_id=?
  `).all(projectId);

  res.json({ ...project, members: projectMembers });
});

// DELETE /api/projects/:projectId — admin only
router.delete('/:projectId', authenticate, requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT id FROM projects WHERE id=?').get(req.params.projectId);
  if (!existing) return res.status(404).json({ error: 'Project not found' });
  db.prepare('DELETE FROM projects WHERE id=?').run(req.params.projectId);
  res.json({ message: 'Project deleted successfully' });
});

module.exports = router;
