# CampusTrack

**Powering the Future of Campus.**

CampusTrack is a full-stack College Attendance Management System built with **React.js + Bootstrap 5 + Chart.js**, **Python Django + Django REST Framework**, and **PostgreSQL**.

---

## Implemented Capabilities

- **Admin Portal:** Dashboard analytics, Department/Course/Academic Year/Semester/Section CRUD, Faculty & Student management, Subject & Faculty Allocation management, Attendance Monitoring & Audit Trail, configurable Eligibility Threshold (`75%` default), and PDF/Excel report exports.
- **Faculty Portal:** Assigned Subjects & Rosters, Manual Attendance Marking (`Present`, `Absent`, `On Duty`), Mark All Present/Absent, search by name or registration number, Attendance History with inline edits & audit trail, Correction Request review, and PDF/Excel report exports.
- **Student Portal:** Overall & Subject-wise attendance percentages, automated Shortage Warnings & predictions (`classes needed` / `classes can miss`), Attendance History, Correction Request submission & tracking, Notifications, and PDF/Excel report downloads.

---

## Local Development on Windows (Docker PostgreSQL)

### Prerequisites
1. **Docker Desktop** (running)
2. **Python 3.11+**
3. **Node.js 18+**

No local PostgreSQL server installation is required.

### 1. Start PostgreSQL in Docker
```powershell
.\scripts\start-db.ps1
```
Default local ports configured in `.env` (editable if needed):
- PostgreSQL: `127.0.0.1:5434` (persistent volume: `campustrack_pgdata`)
- Django API: `http://127.0.0.1:8002`
- React Frontend: `http://127.0.0.1:5174`

### 2. Start the Django Backend
```powershell
.\scripts\start-backend.ps1
```
Automatically creates `backend\venv`, installs `requirements.txt`, applies migrations, seeds demo users/starter CSE structure, and runs Django.

### 3. Start the React Frontend
In a separate PowerShell terminal:
```powershell
.\scripts\start-frontend.ps1
```
Open **http://127.0.0.1:5174** in your browser.

---

## Seeded Demo Accounts

| Role | Username | Email | Password |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `admin@campustrack.edu` | `Admin@12345` |
| **Faculty** | `faculty1` | `faculty@campustrack.edu` | `Faculty@12345` |
| **Student** | `student1` | `student@campustrack.edu` | `Student@12345` |

---

## Safe Shutdown (Preserving Database Data)

To stop PostgreSQL without deleting database volumes or records:
```powershell
.\scripts\stop-db.ps1
```
Never run `docker compose down -v`, as `-v` removes the `campustrack_pgdata` volume.

---

## Running Backend Tests

With Docker PostgreSQL running:
```powershell
.\backend\venv\Scripts\python.exe backend\manage.py test accounts academics attendance
```

---

## Deploying to Render

This repository includes a ready-to-use Render Blueprint ([render.yaml](render.yaml)) and backend build script ([backend/build.sh](backend/build.sh)):

1. Push this repository to GitHub/GitLab.
2. In Render Dashboard, choose **New + -> Blueprint** and select your repository.
3. Render provisions:
   - `campustrack-db` (Managed PostgreSQL)
   - `campustrack-api` (Django + Gunicorn + WhiteNoise, health check `/api/health/`)
   - `campustrack-web` (React Static Site with `/* -> /index.html` SPA rewrite)
4. After the first deploy assigns your URLs, set:
   - On `campustrack-api`:
     - `CORS_ALLOWED_ORIGINS=https://<your-frontend>.onrender.com`
     - `CSRF_TRUSTED_ORIGINS=https://<your-frontend>.onrender.com`
   - On `campustrack-web`:
     - `VITE_API_BASE_URL=https://<your-api>.onrender.com/api`
5. Optionally seed starter users via Render Shell on `campustrack-api`:
   ```bash
   python manage.py seed_demo_users
   ```

---

## Troubleshooting

1. **`failed to connect to the docker API ... dockerDesktopLinuxEngine`**: Launch **Docker Desktop** and wait until the engine is running, then run `.\scripts\start-db.ps1`.
2. **Port conflict**: Adjust `POSTGRES_PORT`, `BACKEND_PORT`, `FRONTEND_PORT`, `CORS_ALLOWED_ORIGINS`, and `VITE_API_BASE_URL` in `.env`.
3. **PowerShell execution policy blocks `.ps1` scripts**: Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
