# Study Vault — Manual Deployment Guide (Without Docker)

This guide explains how to run and deploy **Study Vault** manually **without Docker or Docker Compose**, covering:

1. [Local Development Setup (Windows / Linux / macOS)](#part-1-local-development-without-docker)
2. [Production Deployment on Linux EC2 (Python venv + Gunicorn + systemd + Nginx)](#part-2-production-deployment-on-linux-ec2-without-docker)

> Prefer containers? Use [README-DOCKER-DEPLOYMENT.md](README-DOCKER-DEPLOYMENT.md) instead.

---

## Architecture (Production Without Docker)

```text
Browser
  │  HTTP :80 (or HTTPS :443)
  ▼
Nginx (system service)
  ├── Static files: /var/www/study-vault/frontend/
  ├── /api/    ──► http://127.0.0.1:8000
  └── /health  ──► http://127.0.0.1:8000/health
  │
  ▼
Gunicorn + Flask (systemd service: study-vault.service)
  ├──► MySQL / AWS RDS (TCP 3306, TLS enabled when DB_SSL=true)
  └──► Private Amazon S3 bucket (EC2 IAM Role, presigned URLs)
```

---

## Part 1: Local Development (Without Docker)

The Flask backend (`backend/study.py`) automatically serves `frontend/` static files when run directly, so you do not need Nginx for local testing.

### Prerequisites
- Python **3.10+** (3.12 recommended to match production)
- A reachable MySQL database (local MySQL 8 or AWS RDS)
- A private Amazon S3 bucket with valid AWS credentials available in your shell (`aws configure` or environment variables — **do not commit keys**)

### 1. Create a Virtual Environment & Install Dependencies

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

**Linux / macOS:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### 2. Initialize the Database

From the repository root, import `RDS schema/study_vault_rds_schema_seeded.sql` into your MySQL server (e.g., via MySQL Workbench or the `mysql` CLI):

```bash
mysql -h localhost -P 3306 -u root -p < "RDS schema/study_vault_rds_schema_seeded.sql"
```

### 3. Configure `backend/.env`

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

**Linux / macOS:**
```bash
cp .env.example .env
```

Generate a `SECRET_KEY`:
```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Update `backend/.env` with your local/dev settings:
- Set `SECRET_KEY`
- Set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- Set `DB_SSL=false` for local non-TLS MySQL (keep `true` for AWS RDS)
- Set `AWS_REGION` and `S3_BUCKET_NAME`
- Keep `COOKIE_SECURE=false` for `http://127.0.0.1:8000`

### 4. Verify DB & Start the App

Run inside `backend/` with your virtual environment active:

```bash
python check_db.py
python study.py
```

Open `http://127.0.0.1:8000` in your browser and verify `http://127.0.0.1:8000/health` returns `{"database":"connected","status":"ok"}`.

> Note: `python study.py` uses Flask's built-in server and is **for local development only**. Use Gunicorn + Nginx for production below.

---

## Part 2: Production Deployment on Linux EC2 (Without Docker)

### Step 1: AWS Prerequisites

1. **EC2 Instance**: Ubuntu 22.04/24.04 LTS or Amazon Linux 2023.
2. **EC2 Security Group**:
   - Allow TCP `80` (HTTP) and `443` (HTTPS) from `0.0.0.0/0` (or from your ALB).
   - Allow TCP `22` (SSH) from **your IP only**.
3. **Private Amazon S3 Bucket**:
   - Block Public Access: **ON**
   - Object Ownership: **Bucket owner enforced**
   - Default Encryption: **SSE-S3 (`AES256`)**
4. **IAM Role attached to EC2** (do not store AWS keys in `.env`):

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": [
           "s3:PutObject",
           "s3:GetObject",
           "s3:DeleteObject"
         ],
         "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME/*"
       },
       {
         "Effect": "Allow",
         "Action": ["s3:ListBucket"],
         "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME"
       }
     ]
   }
   ```

5. **AWS RDS MySQL Instance** (private):
   - RDS security group allows inbound **TCP/3306 only from the EC2 security group**.
   - Database user has `SELECT`, `INSERT`, `UPDATE`, and `DELETE` privileges on `study_vault`.

---

### Step 2: Install System Packages

**Ubuntu 22.04 / 24.04:**
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y python3 python3-venv python3-pip nginx git mysql-client curl
```

### Step 3: Clone the Repository to `/var/www/study-vault`

```bash
sudo mkdir -p /var/www/study-vault
sudo chown "$USER":"$USER" /var/www/study-vault
git clone https://github.com/<YOUR_USERNAME>/<YOUR_REPO_NAME>.git /var/www/study-vault
cd /var/www/study-vault
```

*(If uploading files instead of cloning, place `backend/`, `frontend/`, and `RDS schema/` inside `/var/www/study-vault`.)*

---

### Step 4: Initialize the Database Schema

Import the SQL schema into RDS:

```bash
mysql -h YOUR_RDS_ENDPOINT -P 3306 -u study_vault_user -p < "/var/www/study-vault/RDS schema/study_vault_rds_schema_seeded.sql"
```

> **Important path & bucket check:**
> - `study_vault_rds_schema_seeded.sql` seeds `materials.file` with keys like `uploads/syllabus/...` (no leading `/`) and references `study-vault-db` in its comments.
> - New uploads via the admin panel store objects at `materials/<type>/<uuid>.pdf`.
> - `backend/.env.example` sets `S3_BUCKET_NAME=study-vault-materials-2026`.
> - `backend/migrate_uploads_to_s3.py` queries `WHERE file LIKE '/uploads/%'` (with a leading `/`) and uploads to `materials/<relative>`.
>
> Ensure `materials.file` keys match the actual object keys inside your configured `S3_BUCKET_NAME` bucket.

---

### Step 5: Set Up Python Virtual Environment & Dependencies

```bash
cd /var/www/study-vault/backend
python3 -m venv venv
source venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
deactivate
```

---

### Step 6: Configure `backend/.env`

```bash
cd /var/www/study-vault/backend
cp .env.example .env
```

Generate a strong `SECRET_KEY`:
```bash
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
```

If using `DB_SSL=true` with AWS RDS, download the AWS RDS CA bundle:
```bash
curl -fsSL https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem \
  -o /var/www/study-vault/backend/rds-global-bundle.pem
```

Edit `/var/www/study-vault/backend/.env`:
```dotenv
SECRET_KEY=<generated-long-random-secret>

DB_HOST=your-rds-endpoint.amazonaws.com
DB_PORT=3306
DB_USER=study_vault_user
DB_PASSWORD=your-strong-db-password
DB_NAME=study_vault
DB_CONNECT_TIMEOUT=10
DB_READ_TIMEOUT=30
DB_WRITE_TIMEOUT=30
DB_SSL=true
DB_SSL_CA=/var/www/study-vault/backend/rds-global-bundle.pem

MAX_UPLOAD_MB=10

AWS_REGION=ap-south-1
S3_BUCKET_NAME=your-private-s3-bucket-name
S3_URL_EXPIRES=900

COOKIE_SECURE=false
CORS_ORIGINS=
```

Lock down file permissions on `.env`:
```bash
chmod 600 /var/www/study-vault/backend/.env
```

> Set `COOKIE_SECURE=true` only after HTTPS is enabled (Step 10).

---

### Step 7: Test Database & Gunicorn Manually

Verify database connectivity:
```bash
cd /var/www/study-vault/backend
source venv/bin/activate
python check_db.py
```

Quick Gunicorn smoke test (binds to localhost only):
```bash
set -a && source .env && set +a
gunicorn --bind 127.0.0.1:8000 --workers 2 --threads 4 --timeout 60 study:app
```

Open a second SSH terminal and run:
```bash
curl -i http://127.0.0.1:8000/health
```

Expected response: `200 OK` with `{"database":"connected","status":"ok"}`.  
Press `Ctrl+C` in the first terminal and run `deactivate`.

---

### Step 8: Run Gunicorn as a `systemd` Service

Running Gunicorn under `systemd` ensures it starts on boot and restarts automatically on crashes.

First determine the service user:
- On **Ubuntu**: `www-data` (usually exists already)

Grant that user read access to `/var/www/study-vault` (replace `www-data` with `nginx` on Amazon Linux):
```bash
sudo chown -R "$USER":www-data /var/www/study-vault
sudo chmod -R o-rwx /var/www/study-vault/backend/.env
sudo chmod 640 /var/www/study-vault/backend/.env
```

Create `/etc/systemd/system/study-vault.service`:

```bash
sudo tee /etc/systemd/system/study-vault.service > /dev/null <<'EOF'
[Unit]
Description=Study Vault Gunicorn Backend
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/var/www/study-vault/backend
EnvironmentFile=/var/www/study-vault/backend/.env
Environment=PYTHONUNBUFFERED=1
ExecStart=/var/www/study-vault/backend/venv/bin/gunicorn \
  --bind 127.0.0.1:8000 \
  --workers 2 \
  --threads 4 \
  --timeout 60 \
  study:app
ExecReload=/bin/kill -s HUP $MAINPID
Restart=always
RestartSec=5
KillMode=mixed

[Install]
WantedBy=multi-user.target
EOF
```

Reload `systemd`, enable and start the service:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now study-vault
sudo systemctl status study-vault
```

Check logs at any time:
```bash
sudo journalctl -u study-vault -f
```

Confirm Gunicorn responds:
```bash
curl -i http://127.0.0.1:8000/health
```

> `Type=simple` works out of the box with Gunicorn without extra systemd notification packages.

---

### Step 9: Configure Nginx (Static Files + Reverse Proxy)

Create the Nginx server config:

- **Ubuntu**: `/etc/nginx/sites-available/study-vault`

Replace `your-domain.com` with your domain name or `_` if accessing by public IP:

```nginx
server {
    listen 80;
    server_name your-domain.com;

    root /var/www/study-vault/frontend;
    index index.html;
    client_max_body_size 10m;

    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /health {
        proxy_pass http://127.0.0.1:8000/health;
        access_log off;
    }

    location / {
        try_files $uri $uri/ =404;
        add_header X-Content-Type-Options nosniff always;
        add_header Referrer-Policy strict-origin-when-cross-origin always;
    }
}
```

**On Ubuntu**, enable the site and remove the default site:
```bash
sudo ln -sf /etc/nginx/sites-available/study-vault /etc/nginx/sites-enabled/study-vault
sudo rm -f /etc/nginx/sites-enabled/default
```

**Ensure Nginx can traverse `/var/www/study-vault/frontend`:**
```bash
sudo chmod 755 /var/www /var/www/study-vault /var/www/study-vault/frontend
```

Test and start Nginx:
```bash
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx
```

Verify through Nginx:
```bash
curl -i http://localhost/health
```

### Step 10: Create the First Admin User

1. Open `http://<your-domain-or-ip>/register.html` and register a user account (password min 8 characters).
2. Promote the user using the virtual environment:

   ```bash
   cd /var/www/study-vault/backend
   set -a && source .env && set +a
   ./venv/bin/python set_admin.py admin-user@example.com
   ```

3. Log in at `/login.html` to access `/admin-dashboard.html`.

---

### Step 11: Migrate Legacy `uploads/` PDFs to S3 (Optional)

If migrating legacy rows whose `materials.file` starts with `/uploads/...`:

```bash
cd /var/www/study-vault/backend
set -a && source .env && set +a
LEGACY_UPLOAD_ROOT=/var/www/study-vault/uploads ./venv/bin/python migrate_uploads_to_s3.py
```

Verify objects in S3 and test opening PDFs as a student before deleting or archiving `uploads/`.

---

### Step 12: End-to-End Verification Checklist

- [ ] `http://<host>/health` returns `200 OK` with `{"database":"connected","status":"ok"}`.
- [ ] Home page (`/`) loads live stats from `/api/stats`, universities, courses, and materials.
- [ ] Registering a new user succeeds and assigns the `student` role.
- [ ] Admin login redirects to `/admin-dashboard.html`.
- [ ] Uploading a PDF stores it in S3 under `materials/<type>/<uuid>.pdf` and saves the key in MySQL.
- [ ] Student login opens the PDF via a temporary S3 presigned URL.
- [ ] Logging out and clicking browser **Back** does not display the previous user's dashboard.
- [ ] Deleting a test material removes both the S3 object and the database row.

---

## Troubleshooting

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| `study-vault` fails to start | Bad `.env` path, missing `SECRET_KEY` / `S3_BUCKET_NAME`, or syntax error | Check `sudo journalctl -u study-vault -n 100 --no-pager`. |
| `PermissionError` reading `.env` | File owned only by deploy user, unreadable by `www-data`/`nginx` | Run `sudo chown "$USER":www-data backend/.env && sudo chmod 640 backend/.env`. |
| `502 Bad Gateway` from Nginx | Gunicorn stopped or SELinux blocking proxy | Check `systemctl status study-vault` and `sudo tail -n 50 /var/log/nginx/error.log`. On SELinux systems run `sudo setsebool -P httpd_can_network_connect 1`. |
| `503` on `/health` | RDS unreachable or bad credentials/TLS | Run `backend/venv/bin/python backend/check_db.py` (with `.env` sourced) and check RDS SG TCP/3306 + `DB_SSL_CA`. |
| `404` for CSS/JS files | Wrong Nginx `root` path or missing execute bit on parent dir | Verify `root /var/www/study-vault/frontend;` and `chmod 755` on parent directories. |
| `500` / `AccessDenied` on PDF upload | Missing IAM role or wrong bucket/region | Check EC2 IAM role policies, `AWS_REGION`, and `S3_BUCKET_NAME`. |
| `413 Request Entity Too Large` | PDF > 10 MB | Increase both `MAX_UPLOAD_MB` in `.env` and `client_max_body_size` in Nginx, then restart/reload both. |
| Login succeeds, dashboard redirects back to login | `COOKIE_SECURE=true` without HTTPS | Set `COOKIE_SECURE=false` until HTTPS is enabled, then restart `study-vault`. |
| `403 Invalid or missing CSRF token` | Direct API call missing token header | Call `GET /api/csrf-token` first and pass `X-CSRF-Token` with session cookie. |
