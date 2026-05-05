const jwt = require('jsonwebtoken');
const db = require('../db/database');

const JWT_SECRET = process.env.JWT_SECRET || 'taskflow-dev-secret-change-in-production';

function authenticate(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const token = auth.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.prepare('SELECT id,name,email,role,color,avatar FROM users WHERE id=?').get(payload.id);
    if (!user) return res.status(401).json({ error: 'User not found' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

// Check if user has access to a project (member or admin)
function requireProjectAccess(req, res, next) {
  const { projectId } = req.params;
  if (req.user.role === 'admin') return next();

  const member = db.prepare(
    'SELECT 1 FROM project_members WHERE project_id=? AND user_id=?'
  ).get(projectId, req.user.id);

  if (!member) return res.status(403).json({ error: 'Access denied to this project' });
  next();
}

module.exports = { authenticate, requireAdmin, requireProjectAccess, JWT_SECRET };
