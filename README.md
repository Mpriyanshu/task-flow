# Taskflow — Project Management App

A full-stack project management application with role-based access control (RBAC), built with Node.js/Express and SQLite.

## Live Demo

> **[https://taskflow.up.railway.app](https://taskflow.up.railway.app)**

Demo credentials:
- Admin: `admin@demo.com` / `demo123`
- Member: `member@demo.com` / `demo123`

---

## Features

### Authentication
- JWT-based authentication (7-day expiry)
- Secure password hashing with bcrypt
- Sign up (always creates Member role)
- Sign in with email/password

### Role-Based Access Control

| Feature | Admin | Member |
|---|---|---|
| View all projects | ✅ | ❌ (own only) |
| Create/edit/delete projects | ✅ | ❌ |
| Manage team members | ✅ | ❌ |
| Create/delete tasks | ✅ | ❌ |
| Update task status | ✅ | ✅ (if assigned) |
| Assign tasks | ✅ | ❌ |
| View dashboard | ✅ | ✅ |
| Change user roles | ✅ | ❌ |

### Project Management
- Create, edit, and delete projects (Admin)
- Add/remove team members per project
- Color-coded projects
- Progress tracking per project

### Task Management
- Kanban-style board per project (To Do / In Progress / Done)
- Task priority: Low / Medium / High
- Due dates with overdue detection
- Task assignment to project members
- Filtering by status, priority, assignee, overdue

### Dashboard
- Summary stats (total, in-progress, done, overdue)
- Recent tasks list
- Per-project progress bars

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 18+ |
| Framework | Express.js |
| Database | SQLite (via better-sqlite3) |
| Auth | JWT + bcryptjs |
| Deployment | Railway |

---

## API Reference

### Auth
```
POST   /api/auth/signup        Register new user (becomes member)
POST   /api/auth/login         Login, returns JWT
GET    /api/auth/me            Get current user (requires auth)
```

### Projects
```
GET    /api/projects            List accessible projects
POST   /api/projects            Create project (admin only)
GET    /api/projects/:id        Get project details
PUT    /api/projects/:id        Update project (admin only)
DELETE /api/projects/:id        Delete project (admin only)
```

### Tasks
```
GET    /api/tasks               List tasks (filtered by access)
POST   /api/tasks               Create task (admin only)
GET    /api/tasks/dashboard     Dashboard stats
GET    /api/tasks/project/:id   Tasks for specific project
PUT    /api/tasks/:id           Update task (admin or assignee)
DELETE /api/tasks/:id           Delete task (admin only)
```

#### Task query parameters
```
GET /api/tasks?status=todo&priority=high&assignee=userId&overdue=true&projectId=p1
```

### Users
```
GET    /api/users               List all users (admin only)
GET    /api/users/me/tasks      Current user's tasks
PUT    /api/users/me            Update own profile
PUT    /api/users/:id/role      Change user role (admin only)
```

### Example Request
```bash
# Login
curl -X POST https://your-app.up.railway.app/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.com","password":"demo123"}'

# Create project (use token from login)
curl -X POST https://your-app.up.railway.app/api/projects \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"New Project","description":"Description","color":"#7c6af7","members":["userId1"]}'
```

---

## Local Development

### Prerequisites
- Node.js 18+
- npm or yarn

### Setup
```bash
# 1. Clone the repository
git clone https://github.com/yourusername/taskflow.git
cd taskflow

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env
# Edit .env and set a strong JWT_SECRET

# 4. Start development server
npm run dev
# → Server running at http://localhost:3000
# → API health: http://localhost:3000/api/health
# → DB auto-created at ./data/taskflow.db with seed data
```

---

## Deployment on Railway

### One-click deploy

[![Deploy on Railway](https://railway.app/button.svg)](https://railway.app/new/template)

### Manual steps

1. **Push to GitHub**
```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/yourusername/taskflow.git
git push -u origin main
```

2. **Deploy on Railway**
   - Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub repo
   - Select your `taskflow` repository
   - Railway auto-detects Node.js and runs `npm start`

3. **Set environment variables** in Railway dashboard:
```
JWT_SECRET=your-super-secret-32-char-minimum-string
NODE_ENV=production
PORT=3000          (Railway sets this automatically)
DB_PATH=/app/data/taskflow.db
```

4. **Add a volume** (for SQLite persistence):
   - In Railway: Service → Volumes → Add Volume
   - Mount path: `/app/data`

5. **Generate domain**: Service → Settings → Generate Domain

Your app is live! The database seeds automatically on first run.

---

## Project Structure

```
taskflow/
├── src/
│   ├── index.js              # Express app & server
│   ├── db/
│   │   └── database.js       # SQLite setup, schema, seeding
│   ├── middleware/
│   │   └── auth.js           # JWT auth, RBAC middleware
│   └── routes/
│       ├── auth.js           # /api/auth/*
│       ├── projects.js       # /api/projects/*
│       ├── tasks.js          # /api/tasks/*
│       └── users.js          # /api/users/*
├── public/                   # Static frontend files
│   └── index.html            # SPA frontend
├── data/                     # SQLite DB (gitignored)
├── .env.example
├── railway.toml              # Railway deployment config
├── package.json
└── README.md
```

---

## Database Schema

```sql
users         id, name, email, password, role, color, avatar, created_at
projects      id, name, description, owner_id, color, created_at, updated_at
project_members  project_id, user_id, joined_at
tasks         id, title, description, project_id, assignee_id, created_by,
              status, priority, due_date, created_at, updated_at
```

---

## Security Notes

- Passwords are hashed with bcrypt (cost factor 10)
- JWT tokens expire in 7 days
- Foreign keys enforced at DB level
- Role checks on every protected route
- SQL injection prevented via parameterized queries (better-sqlite3)
- CORS configurable via `ALLOWED_ORIGINS` env var

---

## License

MIT
