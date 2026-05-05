const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

let db;
const DB_PATH = path.resolve(process.env.DB_PATH || './data/taskflow.db');

async function initDB() {
  const SQL = await initSqlJs();

  // Ensure data directory exists
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  // Load existing DB from disk or create new
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  // Save to disk helper
  function save() {
    const data = db.export();
    fs.writeFileSync(DB_PATH, Buffer.from(data));
  }

  // Create tables
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'member',
      color TEXT DEFAULT '#7c6cff',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      created_by TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS project_members (
      project_id TEXT,
      user_id TEXT,
      PRIMARY KEY (project_id, user_id),
      FOREIGN KEY (project_id) REFERENCES projects(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'todo',
      priority TEXT DEFAULT 'medium',
      assignee TEXT,
      due_date TEXT,
      created_by TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id),
      FOREIGN KEY (assignee) REFERENCES users(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );
  `);
  save();

  // Seed admin user if no users exist
  const existing = db.exec("SELECT COUNT(*) as count FROM users");
  const count = existing[0]?.values[0][0];
  if (count === 0) {
    const bcrypt = require('bcryptjs');
    const hash = bcrypt.hashSync('admin123', 10);
    const uid = () => Math.random().toString(36).slice(2, 9);
    const adminId = uid();
    db.run("INSERT INTO users (id,name,email,password,role,color) VALUES (?,?,?,?,?,?)",
      [adminId, 'Admin User', 'admin@demo.com', hash, 'admin', '#7c6cff']);
    save();
    console.log('✅ Seeded admin user: admin@demo.com / admin123');
  }

  // Wrapper to mimic better-sqlite3 API
  return {
    prepare: (sql) => ({
      all: (...params) => {
        try {
          const res = db.exec(sql, params);
          if (!res.length) return [];
          const { columns, values } = res[0];
          return values.map(row => Object.fromEntries(columns.map((c, i) => [c, row[i]])));
        } catch (e) { console.error(e); return []; }
      },
      get: (...params) => {
        try {
          const res = db.exec(sql, params);
          if (!res.length || !res[0].values.length) return undefined;
          const { columns, values } = res[0];
          return Object.fromEntries(columns.map((c, i) => [c, values[0][i]]));
        } catch (e) { console.error(e); return undefined; }
      },
      run: (...params) => {
        try { db.run(sql, params); save(); return { changes: 1 }; }
        catch (e) { console.error(e); return { changes: 0 }; }
      }
    }),
    exec: (sql) => { db.run(sql); save(); },
    // Direct query helper
    query: (sql, params = []) => {
      try {
        const res = db.exec(sql, params);
        if (!res.length) return [];
        const { columns, values } = res[0];
        return values.map(row => Object.fromEntries(columns.map((c, i) => [c, row[i]])));
      } catch (e) { console.error(e); return []; }
    },
    run: (sql, params = []) => { db.run(sql, params); save(); }
  };
}

module.exports = { initDB };