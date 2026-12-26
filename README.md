# Study Vault

Study Vault is a full-stack web application for organizing and sharing university study materials — including notes, previous year question papers (PYQs), syllabus PDFs, and assignments. Students can browse and search materials by university, course, semester, and category, while administrators manage universities, courses, materials, and users from a dedicated admin dashboard.

In production, uploaded PDFs are stored in a **private Amazon S3 bucket** and delivered through **short-lived presigned URLs**, while metadata is stored in **MySQL / AWS RDS**.

---

## Features

### Student Portal
- Browse study materials by **university**, **course**, **semester/year**, and **material type** (`notes`, `question-paper`, `syllabus`, `assignment`).
- Search materials by title or subject.
- Dynamic home dashboard statistics loaded live from `/api/stats` (materials, universities, courses) with singular/plural labels.
- Dark/light theme toggle and collapsible sidebar.
- Open PDFs securely via short-lived S3 presigned URLs.

### Admin Dashboard
- Live platform statistics (`materials`, `courses`, `universities`, `users`).
- Create and delete **universities** and **courses** (semester- or year-based duration).
- Upload PDF study materials directly to private Amazon S3 with category, university, course, subject, and semester/year metadata.
- Delete materials (deletes the S3 object before removing the database record to avoid orphaned files).
- View registered users.

### Security
- Cookie-based sessions (`HttpOnly`, `SameSite=Lax`, configurable `Secure`, 8-hour lifetime).
- **CSRF protection** on all `POST`, `PUT`, `PATCH`, and `DELETE` requests via `GET /api/csrf-token` and the `X-CSRF-Token` header (automatically handled by `frontend/js/security.js`).
- Password hashing using Werkzeug (`generate_password_hash` / `check_password_hash`), with a minimum password length of 8 characters.
- PDF validation on upload: checks `.pdf` extension, sanitizes filename with `secure_filename`, validates `%PDF-` magic-byte header, and enforces `MAX_UPLOAD_MB` (default 10 MB).
- Private S3 storage with server-side encryption (`AES256`) and no direct exposure of S3 object keys in API responses.
- Explicit admin promotion via CLI (`backend/set_admin.py`) — no public admin registration shortcut.
- Browser history and bfcache protection (`location.replace()` on login/logout and `pageshow` reload guard) so logged-out dashboards cannot remain visible via the Back button.
- TLS support for MySQL / AWS RDS connections (`DB_SSL=true`).

---

## Architecture

```text
Browser
  │
  ▼
Nginx (serves frontend static files, proxies /api/* and /health)
  │
  ▼
Gunicorn + Flask API (backend/study.py)
  ├──► MySQL / AWS RDS        (users, universities, courses, materials metadata)
  └──► Private Amazon S3      (PDF files, accessed via short-lived presigned URLs)
```

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML5, CSS3, Vanilla JavaScript, Lucide Icons, Google Fonts |
| Backend | Python 3.12, Flask 3.1.1, Flask-Cors 6.0.1, Gunicorn 23.0.0 |
| Database | MySQL / AWS RDS via PyMySQL 1.1.1 |
| File Storage | Amazon S3 (private bucket, SSE-S3 `AES256`) via `boto3` 1.42.16 |
| Config | `python-dotenv` 1.1.1 (environment variables / `backend/.env`) |
| Web Server / Proxy | Nginx 1.27 |
| Containerization | Docker & Docker Compose (optional — manual deployment supported) |

---

## Repository Structure

```text
Study-Vault/
├── backend/
│   ├── .env.example              # Environment variable template (safe to commit)
│   ├── check_db.py               # Database connectivity and schema diagnostic script
│   ├── database.py               # PyMySQL connection factory with optional TLS
│   ├── Dockerfile                # Production Python 3.12 + Gunicorn image
│   ├── migrate_uploads_to_s3.py  # One-time migration script for legacy local PDFs
│   ├── requirements.txt          # Pinned Python dependencies
│   ├── set_admin.py              # CLI script to promote a user to admin
│   ├── storage.py                # Private S3 upload, delete, head & presigned URL helpers
│   └── study.py                  # Main Flask app (API routes + fallback static routes)
├── frontend/
│   ├── css/
│   │   ├── admin-dashboard.css
│   │   ├── dashboard.css
│   │   └── styles.css
│   ├── js/
│   │   ├── admin-dashboard.js    # Admin dashboard controller
│   │   ├── app.js                # Public landing page logic
│   │   ├── dashboard.js          # Student dashboard controller
│   │   └── security.js           # Automatic CSRF token fetch & header injection
│   ├── admin-dashboard.html
│   ├── dashboard.html
│   ├── Dockerfile                # Nginx 1.27 image serving static files + proxy
│   ├── index.html
│   ├── login.html
│   ├── nginx.conf                # Nginx reverse proxy config for Docker setup
│   └── register.html
├── RDS schema/
│   └── study_vault_rds_schema_seeded.sql   # MySQL schema + initial seed data
├── .dockerignore
├── .gitignore
├── CHANGELOG-2026-12-21.md       # Notes on dynamic stats & bfcache history fixes
├── docker-compose.yml            # Multi-container setup (+ migration profile)
├── README.md                     # This file
├── README-DOCKER-DEPLOYMENT.md   # Deployment guide using Docker & Docker Compose
└── README-MANUAL-DEPLOYMENT.md   # Manual deployment guide without Docker
```

> **Note:** Never commit `backend/.env`, Python cache files (`__pycache__/`), virtual environments (`venv/`), backup ZIP archives, or private uploaded PDFs (`uploads/`).

---

## Deployment Guides

Choose the deployment method that fits your environment:

- **Docker & Docker Compose (recommended for quick EC2 setup):**  
  See [README-DOCKER-DEPLOYMENT.md](README-DOCKER-DEPLOYMENT.md)
- **Manual deployment without Docker (Python venv + Gunicorn + systemd + Nginx, plus local dev):**  
  See [README-MANUAL-DEPLOYMENT.md](README-MANUAL-DEPLOYMENT.md)

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and configure the values below.

| Variable | Required | Default | Description |
| --- | :---: | --- | --- |
| `SECRET_KEY` | Yes | — | Long random string used to sign Flask sessions. App refuses to start without it. |
| `DB_HOST` | Yes | — | MySQL or AWS RDS hostname. |
| `DB_PORT` | No | `3306` | MySQL TCP port. |
| `DB_USER` | Yes | — | Database username. |
| `DB_PASSWORD` | Yes | — | Database password. |
| `DB_NAME` | Yes | — | Database name (e.g., `study_vault`). |
| `DB_CONNECT_TIMEOUT` | No | `10` | MySQL connection timeout (seconds). |
| `DB_READ_TIMEOUT` | No | `30` | MySQL read timeout (seconds). |
| `DB_WRITE_TIMEOUT` | No | `30` | MySQL write timeout (seconds). |
| `DB_SSL` | No | `false` (`true` in example) | Enable TLS verification for managed databases such as AWS RDS. |
| `DB_SSL_CA` | No | empty | Path to CA bundle PEM file (e.g., AWS RDS `global-bundle.pem`). |
| `AWS_REGION` | No | `ap-south-1` | AWS region where the S3 bucket resides. |
| `S3_BUCKET_NAME` | Yes | — | Name of the private Amazon S3 bucket. App refuses to start without it. |
| `S3_URL_EXPIRES` | No | `900` | Presigned URL lifetime in seconds (900 = 15 minutes). |
| `MAX_UPLOAD_MB` | No | `10` | Maximum allowed PDF upload size in MB. |
| `COOKIE_SECURE` | No | `false` | Set to `true` when serving over HTTPS. |
| `CORS_ORIGINS` | No | empty | Comma-separated allowed origins (leave empty when Nginx serves same-origin). |
| `PORT` | No | `8000` | Port used by Flask when run directly or by Gunicorn configuration. |
| `LEGACY_UPLOAD_ROOT` | No | `<project>/uploads` | Used only by `migrate_uploads_to_s3.py`. |

> **AWS Credentials:** Do **not** store AWS access keys or secret keys in `backend/.env` in production. Attach an IAM role to your EC2 instance instead; `boto3` uses the default AWS credential chain automatically.

---

## Database Schema

The SQL schema and initial seed data are located at `RDS schema/study_vault_rds_schema_seeded.sql`. It creates the `study_vault` database (if missing) with four tables:

- `users` — user accounts (`id`, `name`, `email`, `password`, `role`: `student` | `admin`, `created_at`)
- `universities` — universities (`id`, `name`, `full_name`)
- `courses` — courses (`id`, `name`, `icon`, `university`, `duration_type`, `duration_value`)
- `materials` — study resources (`id`, `title`, `subject`, `type`: `notes` | `question-paper` | `syllabus` | `assignment`, `university`, `course`, `semester`, `created_at`, `file` storing the S3 object key)

> **Seed Data Note:** The SQL file currently seeds sample `materials.file` keys starting with `uploads/...` (no leading slash) and mentions bucket name `study-vault-db` in comments, while new uploads use `materials/<type>/<uuid>.pdf` and `backend/.env.example` uses `S3_BUCKET_NAME=study-vault-materials-2026`. Verify that your S3 bucket name and object keys match before running in production. See the deployment guides for details.

---

## API Overview

All state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) require a valid session CSRF token sent in the `X-CSRF-Token` header.

### Health & Security
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Checks Flask and MySQL connectivity (`200` or `503`). |
| `GET` | `/api/csrf-token` | Public | Returns `{ "csrf_token": "..." }` stored in the session. |

### Authentication
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/register` | Public | Registers a new student account (password min 8 chars). |
| `POST` | `/api/login` | Public | Logs in a user and creates a session cookie. |
| `POST` | `/api/logout` | Session | Clears the current user session. |
| `GET` | `/api/me` | Session | Returns the logged-in user's `id`, `name`, and `role`. |

### Public Catalog & Materials
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/stats` | Public | Returns counts for `materials`, `courses`, `universities`, and `users`. |
| `GET` | `/api/universities` | Public | Lists all universities. |
| `GET` | `/api/university-courses?university=...` | Public | Lists courses for a given university. |
| `GET` | `/api/courses` | Public | Lists all courses. |
| `GET` | `/api/course/<course>/semesters` | Public | Lists distinct semesters with materials for a course. |
| `GET` | `/api/materials` | Public | Lists/searches materials (`q`, `type`, `university`, `course`, `semester`). `type=pyq` maps to `question-paper`. Returns presigned URLs in `file`. |
| `GET` | `/api/materials/filter` | Public | Filters materials by `university`, `course`, and `semester`. Returns presigned URLs in `file`. |

### Admin Management
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/admin/universities` | Admin | Adds a university. |
| `PUT` | `/api/admin/universities/<id>` | Admin | Updates a university. |
| `DELETE` | `/api/admin/universities/<id>` | Admin | Deletes a university. |
| `POST` | `/api/admin/courses` | Admin | Adds a course. |
| `PUT` | `/api/admin/courses/<id>` | Admin | Updates a course. |
| `DELETE` | `/api/admin/courses/<id>` | Admin | Deletes a course. |
| `POST` | `/api/admin/materials` | Admin | Uploads a PDF (`multipart/form-data`) to S3 and saves metadata. |
| `PUT` | `/api/admin/materials/<id>` | Admin | Updates material metadata. |
| `DELETE` | `/api/admin/materials/<id>` | Admin | Deletes the S3 object and database row. |
| `GET` | `/api/users` | Admin | Lists all users (without password hashes). |
| `PUT` | `/api/admin/users/<id>` | Admin | Updates a user's name, email, or role. |
| `DELETE` | `/api/admin/users/<id>` | Admin | Deletes a user (prevents deleting yourself). |

---

## Utility Scripts

Run these inside your Docker `backend` container or with your Python virtual environment activated:

- **Database diagnostic:** `python check_db.py`  
  Verifies MySQL reachability, prints MySQL version, lists tables, and checks expected columns for `users`, `universities`, `courses`, and `materials`.
- **Promote user to admin:** `python set_admin.py admin@example.com`  
  Updates an already-registered user's role to `admin`.
- **Migrate legacy local PDFs to S3:** `python migrate_uploads_to_s3.py`  
  One-time idempotent migration for rows whose `materials.file` starts with `/uploads/`.

---



---


