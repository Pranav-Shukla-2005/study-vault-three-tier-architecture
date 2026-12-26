"""Promote an existing user to admin. Run manually from a trusted shell."""
import sys
from database import get_connection

if len(sys.argv) != 2:
    raise SystemExit("Usage: python set_admin.py user@example.com")
email = sys.argv[1].strip().lower()
conn = get_connection()
try:
    with conn.cursor() as cursor:
        cursor.execute("UPDATE users SET role=%s WHERE email=%s", ("admin", email))
        if cursor.rowcount != 1:
            raise SystemExit("No unique matching user was updated; check the email.")
    conn.commit()
    print("Administrator role assigned.")
except Exception:
    conn.rollback()
    raise
finally:
    conn.close()
