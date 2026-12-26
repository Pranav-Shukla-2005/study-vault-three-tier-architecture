# Study Vault — Docker & Docker Compose Deployment Guide

This guide deploys **Study Vault** using **Docker** and **Docker Compose** (typically on an AWS EC2 Linux instance connected to **AWS RDS MySQL** and a **private Amazon S3 bucket**).

> Looking to deploy **without Docker** (Python venv + Gunicorn + systemd + Nginx), or run locally for development? See [README-MANUAL-DEPLOYMENT.md](README-MANUAL-DEPLOYMENT.md).

---

## Architecture

```text
Browser
  │  HTTP :80 (or HTTPS :443 via ALB / reverse proxy)
  ▼
Nginx container (frontend, nginx:1.27-alpine)
  ├── Static files: /usr/share/nginx/html/
  ├── /api/    ──► http://backend:8000
  └── /health  ──► http://backend:8000/health
  │
  ▼
Flask + Gunicorn container (backend, python:3.12-slim)
  ├──► AWS RDS MySQL (TCP 3306, TLS enabled when DB_SSL=true)
  └──► Private Amazon S3 bucket (IAM Instance Role, presigned URLs)
```

- Study PDFs are stored in a **private Amazon S3 bucket** (`AES256` server-side encryption).
- MySQL stores only the **S3 object key** in `materials.file`.
- API responses replace each key with a short-lived S3 presigned URL valid for `S3_URL_EXPIRES` seconds (default `900`).

---

## Prerequisites

Before running containers, ensure you have:

1. **AWS EC2 instance** (Ubuntu 22.04/24.04 or Amazon Linux 2023) with **Docker** and **Docker Compose v2** installed (`docker compose version`).
2. **Private Amazon S3 bucket**:
   - **Block all public access**: ON
   - **Object Ownership**: Bucket owner enforced
   - **Default encryption**: SSE-S3 (`AES256`)
3. **EC2 IAM Instance Role** attached to the EC2 instance with minimal S3 permissions (replace `YOUR_BUCKET_NAME`):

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

   > **Do not** put AWS access keys or secret keys inside `backend/.env`. The backend uses `boto3`'s default credential chain, which reads temporary credentials from the EC2 IAM role automatically.

4. **AWS RDS MySQL instance** (private, no public access):
   - RDS security group allows inbound **TCP/3306 only from the EC2 instance's security group** (never `0.0.0.0/0`).
   - Database user has `SELECT`, `INSERT`, `UPDATE`, and `DELETE` privileges on `study_vault`.
5. **EC2 Security Group**:
   - Inbound TCP `80` (and `443` if terminating TLS on the host, or allow from your Load Balancer only).
   - Inbound TCP `22` restricted to your IP address.
6. **Credentials rotated**: Rotate any DB password or `SECRET_KEY` that was ever included in a shared archive or old Git history.

---

## Step 1: Initialize the Database Schema

The schema and optional seed file are included at:

```text
RDS schema/study_vault_rds_schema_seeded.sql
```

Review it before running against production:

> **Important path & bucket check:**
> - `study_vault_rds_schema_seeded.sql` seeds `materials.file` with keys like `uploads/syllabus/...` and `uploads/question-paper/...` (no leading `/`) and references `study-vault-db` in its comments.
> - New uploads via the admin panel store objects at `materials/<type>/<uuid>.pdf`.
> - `backend/.env.example` sets `S3_BUCKET_NAME=study-vault-materials-2026`.
> - `backend/migrate_uploads_to_s3.py` specifically queries `WHERE file LIKE '/uploads/%'` (with a leading `/`) and uploads to `materials/<relative>`.
>
> Make sure your `materials.file` keys match the actual object keys inside the bucket configured in `S3_BUCKET_NAME`.

Run the SQL file against your RDS instance from the EC2 instance (or a bastion with RDS access):

```bash
mysql -h YOUR_RDS_ENDPOINT -P 3306 -u study_vault_user -p < "RDS schema/study_vault_rds_schema_seeded.sql"
```

---

## Step 2: Configure Environment Variables

Create `backend/.env` from the template:

```bash
cp backend/.env.example backend/.env
```

Generate a strong `SECRET_KEY`:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
```

Edit `backend/.env` with your real values (never commit this file):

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
DB_SSL_CA=

MAX_UPLOAD_MB=10

AWS_REGION=ap-south-1
S3_BUCKET_NAME=your-private-s3-bucket-name
S3_URL_EXPIRES=900

COOKIE_SECURE=false
CORS_ORIGINS=
```

The archive contains the legacy `uploads/` directory. **Do not delete it until migration and verification are complete.**

   ```bash
   curl -fsSL https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem -o backend/rds-global-bundle.pem
   ```

2. Set `DB_SSL_CA=/app/rds-global-bundle.pem` in `backend/.env`.
3. Rebuild the backend image (or mount the file via `volumes:` in `docker-compose.yml`).

> Set `COOKIE_SECURE=true` **only** once your site is served over HTTPS; otherwise browsers will not send session cookies over plain HTTP.

---

## Step 3: Build & Start Containers

From the repository root:

```bash
docker compose build
docker compose up -d
```

Check container status and logs:

```bash
docker compose ps
docker compose logs -f backend
```

Verify the health endpoint:

```bash
curl -i http://localhost/health
```

Expected response (`200 OK`):

```json
{"database":"connected","status":"ok"}
```

Run the deeper database diagnostic script:

```bash
docker compose exec backend python check_db.py
```

This checks MySQL connectivity, version, database name, table list, and column names for `users`, `universities`, `courses`, and `materials`.

---

## Step 4: Create the First Admin User

There is no public admin signup endpoint or hardcoded admin email.

1. Open the app in your browser and register a normal account at `/register.html` (password must be at least 8 characters).
2. Promote that user to `admin` from the EC2 shell:

   ```bash
   docker compose exec backend python set_admin.py admin-user@example.com
   ```

3. Log in at `/login.html` — you will be redirected to `/admin-dashboard.html`.

---

## Step 5: Migrate Legacy `uploads/` PDFs to S3 (Optional)

If you are migrating existing database rows whose `materials.file` values start with `/uploads/...` and whose PDFs live in `./uploads/`:

1. **Keep `uploads/` intact** until migration and verification are finished.
2. Run the one-time migration profile from the project root:

   ```bash
   docker compose --profile migration run --rm migrate-uploads
   ```

3. Verify the migrated objects appear in S3 under `materials/<type>/...` and that `materials.file` in MySQL now stores the S3 object keys (not `/uploads/...`).
4. Log in as a student and open several migrated PDFs to confirm presigned URLs work.
5. Only after verification should you archive or remove the local `uploads/` directory.

The script is idempotent: it checks S3 with `HeadObject` before updating each database row.

---

## Step 6: Verify Upload & Download Flow

1. Log in as an admin at `/admin-dashboard.html`.
2. Open **Materials**, fill in metadata, select a valid `.pdf` file (max `10 MB` by default), and click **Upload**.
3. Confirm the object appears in S3 under `materials/<type>/<uuid>.pdf`.
4. Confirm `materials.file` in MySQL contains that S3 object key.
5. Log in as a student at `/dashboard.html` and click **Open** on the uploaded material.
6. Confirm the link is a temporary S3 presigned URL (`X-Amz-Signature=...`) that expires after `S3_URL_EXPIRES` seconds.

---

## Updating a Running Deployment

When you pull new changes from GitHub:

```bash
git pull origin main
docker compose up -d --build
docker compose ps
curl -i http://localhost/health
```

Useful operational commands:

```bash
docker compose logs -f backend      # Tail backend logs
docker compose logs -f frontend     # Tail Nginx logs
docker compose restart backend      # Restart after editing backend/.env (use up -d to reload env_file)
docker compose down                 # Stop and remove containers
```

> **Note:** Changing values in `backend/.env` requires recreating the container (`docker compose up -d --force-recreate backend`), not just `restart`.

---

## HTTPS & Production Hardening

1. **Enable HTTPS**: Place an AWS Application Load Balancer (ALB) with an ACM certificate or a host reverse proxy (Certbot/Nginx) in front of the frontend container.
2. **Secure cookies**: Once HTTPS is active, set `COOKIE_SECURE=true` in `backend/.env` and recreate the backend container.
3. **CSRF requirement**: All state-changing API requests (`POST`, `PUT`, `PATCH`, `DELETE`) require a valid session CSRF token in `X-CSRF-Token` (fetched from `GET /api/csrf-token`). The built-in frontend handles this via `frontend/js/security.js`.
4. **Upload size limit**: If you raise `MAX_UPLOAD_MB` in `backend/.env`, also update `client_max_body_size` in `frontend/nginx.conf` and rebuild the frontend image.
5. **Keep S3 private**: Never attach a public bucket policy to the materials bucket.
6. **Backups & monitoring**: Enable automated RDS backups, CloudWatch alarms/logs, and keep admin accounts restricted.

---

## Troubleshooting

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| Backend exits immediately with `RuntimeError: SECRET_KEY must be set` | Missing or empty `SECRET_KEY` | Set `SECRET_KEY` in `backend/.env` and recreate container. |
| Backend exits immediately with `RuntimeError: S3_BUCKET_NAME must be set` | Missing or empty `S3_BUCKET_NAME` | Set `S3_BUCKET_NAME` in `backend/.env` and recreate container. |
| `GET /health` returns `503` | Cannot reach/query MySQL | Run `docker compose exec backend python check_db.py`; check `DB_*` vars, RDS status, SG TCP/3306, and `DB_SSL`/`DB_SSL_CA`. |
| SSL certificate verify error connecting to RDS | Container lacks RDS CA bundle | Download `global-bundle.pem`, set `DB_SSL_CA=/app/rds-global-bundle.pem`, and rebuild/mount it. |
| Upload fails with `500` / `AccessDenied` | Missing EC2 IAM role or wrong bucket/region | Verify IAM role attachment, bucket policy/ARN, `AWS_REGION`, and `S3_BUCKET_NAME`. |
| `403 Invalid or missing CSRF token` | Direct API call without CSRF token or cookie mismatch | Fetch `GET /api/csrf-token` first and send `X-CSRF-Token` with session cookie. Check `COOKIE_SECURE` matches HTTP vs HTTPS. |
| `413 Request Entity Too Large` | PDF exceeds 10 MB | Reduce file size or increase both `MAX_UPLOAD_MB` and Nginx `client_max_body_size`. |
| Logged in, then bounced back to `/login.html` | `COOKIE_SECURE=true` on plain HTTP | Set `COOKIE_SECURE=false` until HTTPS is configured. |
| Frontend container stays `Created` / waiting | Backend health check failing | Inspect `docker compose logs backend` until `/health` returns `200`. |
