"""One-time migration of legacy ./uploads PDFs to private S3.

Run from the project root after configuring AWS credentials/IAM and the same
DB/S3 environment variables used by the backend. The script uploads each
legacy PDF, verifies the object with HeadObject, then updates the matching
materials.file value. Database rows are only changed after S3 verification.

Example:
    python backend/migrate_uploads_to_s3.py

The script is intentionally idempotent: already-migrated S3 keys are skipped
when the database value is already an S3 object key.
"""

from pathlib import Path
import os
import sys

from botocore.exceptions import ClientError

# Allow running this file directly from the project root.
sys.path.insert(0, str(Path(__file__).resolve().parent))

from database import get_connection
from storage import upload_file, object_exists

PROJECT_ROOT = Path(__file__).resolve().parents[1]
UPLOAD_ROOT = Path(os.getenv("LEGACY_UPLOAD_ROOT", str(PROJECT_ROOT / "uploads")))


def rows():
    conn = get_connection()
    try:
        with conn.cursor() as cursor:
            cursor.execute("SELECT id, type, file FROM materials WHERE file LIKE '/uploads/%'")
            return cursor.fetchall()
    finally:
        conn.close()


def update_file(material_id: str, object_key: str):
    conn = get_connection()
    try:
        with conn.cursor() as cursor:
            cursor.execute("UPDATE materials SET file=%s WHERE id=%s", (object_key, material_id))
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def main():
    if not UPLOAD_ROOT.exists():
        raise SystemExit(f"Legacy uploads directory not found: {UPLOAD_ROOT}")

    records = rows()
    migrated = 0
    skipped = 0

    for row in records:
        legacy = str(row["file"] or "")
        relative = legacy.removeprefix("/uploads/")
        source = UPLOAD_ROOT / relative
        object_key = f"materials/{relative}"

        if not source.is_file():
            print(f"ERROR missing local file: {source}")
            continue

        if object_exists(object_key):
            update_file(row["id"], object_key)
            print(f"UPDATED existing S3 object: {object_key}")
            migrated += 1
            continue

        with source.open("rb") as file_obj:
            upload_file(file_obj, object_key)

        if not object_exists(object_key):
            print(f"ERROR verification failed: {object_key}")
            continue

        update_file(row["id"], object_key)
        print(f"MIGRATED: {source} -> {object_key}")
        migrated += 1

    print(f"Migration complete: {migrated} migrated, {skipped} skipped")


if __name__ == "__main__":
    main()
