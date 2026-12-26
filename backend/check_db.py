"""Check MySQL reachability and report table/column metadata without exposing secrets."""
from database import get_connection

EXPECTED = {"users", "universities", "courses", "materials"}
conn = get_connection()
try:
    with conn.cursor() as cursor:
        cursor.execute("SELECT VERSION() AS mysql_version, DATABASE() AS database_name")
        info = cursor.fetchone()
        print("Connection: OK")
        print("MySQL version:", info["mysql_version"])
        print("Database:", info["database_name"])
        cursor.execute("SHOW TABLES")
        rows = cursor.fetchall()
        tables = [next(iter(row.values())) for row in rows]
        print("Tables:", ", ".join(sorted(tables)) if tables else "(none)")
        missing = EXPECTED - set(tables)
        if missing:
            print("Missing application tables:", ", ".join(sorted(missing)))
        for table in sorted(EXPECTED & set(tables)):
            cursor.execute(f"SHOW COLUMNS FROM `{table}`")
            columns = [row["Field"] for row in cursor.fetchall()]
            print(f"{table}: " + ", ".join(columns))
except Exception:
    print("Database diagnostic failed. Check DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, TLS and AWS network rules.")
    raise
finally:
    conn.close()
