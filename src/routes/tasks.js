const express = require('express');
const db = require('../db/database');
const { authenticate, requireAdmin, requireProjectAccess } = require('../middleware/auth');

const router = express.Router();
const uid = () => Math.random().toString(36).slice(2, 9);

// GET /api/tasks — get all tasks accessible to user (with filters)
router.get('/', authenticate, (req, res) => {
  const { status, priority, assignee, overdue, projectId } = req.query;
  let query, params;

  if (req.user.role === 'admin') {
    query = `SELECT t.*, u.name as assignee_name, u.avatar as assignee_avatar, u.color as assignee_color,
             p.name as project_name, p.color as project_color
             FROM tasks t
             LEFT JOIN users u ON u.id=t.assignee_id
             LEFT JOIN projects p ON p.id=t.project_id WHERE 1=1`;
    params = [];
  } else {
    query = `SELECT t.*, u.name as assignee_name, u.avatar as assignee_avatar, u.color as assignee_color,
             p.name as project_name, p.color as project_color
             FROM tasks t
             LEFT JOIN users u ON u.id=t.assignee_id
             LEFT JOIN projects p ON p.id=t.project_id
             INNER JOIN project_members pm ON pm.project_id=t.project_id
             WHERE pm.user_id=?`;
    params = [req.user.id];
  }

  if (status) { query += ` AND t.status=?`; params.push(status); }
  if (priority) { query += ` AND t.priority=?`; params.push(priority); }
  if (assignee) { query += ` AND t.assignee_id=?`; params.push(assignee); }
  if (projectId) { query += ` AND t.project_id=?`; params.push(projectId); }
  if (overdue === 'true') {
    query += ` AND t.status != 'done' AND t.due_date < date('now')`;
  }

  query += ` ORDER BY t.created_at DESC`;
  const tasks = db.prepare(query).all(...params);
  res.json(tasks);
});

// GET /api/tasks/dashboard — summary stats for dashboard
router.get('/dashboard', authenticate, (req, res) => {
  let baseFilter, params;
  if (req.user.role === 'admin') {
    baseFilter = '1=1';
    params = [];
  } else {
    baseFilter = `project_id IN (SELECT project_id FROM project_members WHERE user_id=?)`;
    params = [req.user.id];
  }

  const stats = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status='done' THEN 1 ELSE 0 END) as done,
      SUM(CASE WHEN status='in-progress' THEN 1 ELSE 0 END) as in_progress,
      SUM(CASE WHEN status='todo' THEN 1 ELSE 0 END) as todo,
      SUM(CASE WHEN status != 'done' AND due_date < date('now') AND due_date IS NOT NULL THEN 1 ELSE 0 END) as overdue
    FROM tasks WHERE ${baseFilter}
  `).get(...params);

  res.json(stats);
});

// GET /api/projects/:projectId/tasks — tasks for a specific project
router.get('/project/:projectId', authenticate, requireProjectAccess, (req, res) => {
  const tasks = db.prepare(`
    SELECT t.*, u.name as assignee_name, u.avatar as assignee_avatar, u.color as assignee_color
    FROM tasks t LEFT JOIN users u ON u.id=t.assignee_id
    WHERE t.project_id=? ORDER BY
      CASE t.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
      t.created_at DESC
  `).all(req.params.projectId);
  res.json(tasks);
});

// POST /api/tasks — admin can create for any project, member only for their projects
router.post('/', authenticate, (req, res) => {
  const { title, description, projectId, assigneeId, status, priority, dueDate } = req.body;

  if (!title || !projectId)
    return res.status(400).json({ error: 'title and projectId are required' });

  // Verify project access
  if (req.user.role !== 'admin') {
    const member = db.prepare(
      'SELECT 1 FROM project_members WHERE project_id=? AND user_id=?'
    ).get(projectId, req.user.id);
    if (!member) return res.status(403).json({ error: 'No access to this project' });
  }

  // Validate assignee is a project member
  if (assigneeId) {
    const validAssignee = db.prepare(
      'SELECT 1 FROM project_members WHERE project_id=? AND user_id=?'
    ).get(projectId, assigneeId);
    if (!validAssignee) return res.status(400).json({ error: 'Assignee is not a project member' });
  }

  const id = uid();
  db.prepare(`
    INSERT INTO tasks (id,title,description,project_id,assignee_id,created_by,status,priority,due_date)
    VALUES (?,?,?,?,?,?,?,?,?)
  `).run(id, title.trim(), description || null, projectId, assigneeId || null,
         req.user.id, status || 'todo', priority || 'medium', dueDate || null);

  const task = db.prepare(`
    SELECT t.*, u.name as assignee_name, u.avatar as assignee_avatar, u.color as assignee_color
    FROM tasks t LEFT JOIN users u ON u.id=t.assignee_id WHERE t.id=?
  `).get(id);

  res.status(201).json(task);
});

// PUT /api/tasks/:taskId — admin can update all fields; member can update status if assignee
router.put('/:taskId', authenticate, (req, res) => {
  const task = db.prepare('SELECT * FROM tasks WHERE id=?').get(req.params.taskId);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const isAdmin = req.user.role === 'admin';
  const isAssignee = task.assignee_id === req.user.id;

  if (!isAdmin && !isAssignee)
    return res.status(403).json({ error: 'Only admins or the assignee can update this task' });

  const { title, description, assigneeId, status, priority, dueDate } = req.body;

  if (isAdmin) {
    db.prepare(`
      UPDATE tasks SET
        title=COALESCE(?,title), description=COALESCE(?,description),
        assignee_id=CASE WHEN ? IS NOT NULL THEN ? ELSE assignee_id END,
        status=COALESCE(?,status), priority=COALESCE(?,priority),
        due_date=COALESCE(?,due_date), updated_at=datetime('now')
      WHERE id=?
    `).run(title||null, description||null, assigneeId||null, assigneeId||null,
           status||null, priority||null, dueDate||null, req.params.taskId);
  } else {
    // Members can only update status
    if (status) {
      db.prepare(`UPDATE tasks SET status=?, updated_at=datetime('now') WHERE id=?`)
        .run(status, req.params.taskId);
    }
  }

  const updated = db.prepare(`
    SELECT t.*, u.name as assignee_name, u.avatar as assignee_avatar, u.color as assignee_color
    FROM tasks t LEFT JOIN users u ON u.id=t.assignee_id WHERE t.id=?
  `).get(req.params.taskId);

  res.json(updated);
});

// DELETE /api/tasks/:taskId — admin only
router.delete('/:taskId', authenticate, requireAdmin, (req, res) => {
  const task = db.prepare('SELECT id FROM tasks WHERE id=?').get(req.params.taskId);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  db.prepare('DELETE FROM tasks WHERE id=?').run(req.params.taskId);
  res.json({ message: 'Task deleted successfully' });
});

module.exports = router;
