"""MySQL connection factory for Study Vault."""
import os
import pymysql
from dotenv import load_dotenv

# Loads backend/.env for local development. Production should inject env vars.
load_dotenv()

_REQUIRED = ("DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME")

def get_connection():
    missing = [key for key in _REQUIRED if not os.getenv(key)]
    if missing:
        raise RuntimeError("Missing required database configuration: " + ", ".join(missing))

    connect_args = {
        "host": os.environ["DB_HOST"],
        "user": os.environ["DB_USER"],
        "password": os.environ["DB_PASSWORD"],
        "database": os.environ["DB_NAME"],
        "port": int(os.getenv("DB_PORT", "3306")),
        "charset": "utf8mb4",
        "cursorclass": pymysql.cursors.DictCursor,
        "connect_timeout": int(os.getenv("DB_CONNECT_TIMEOUT", "10")),
        "read_timeout": int(os.getenv("DB_READ_TIMEOUT", "30")),
        "write_timeout": int(os.getenv("DB_WRITE_TIMEOUT", "30")),
        "autocommit": False,
    }

    # Enable TLS for managed databases when DB_SSL=true.
    if os.getenv("DB_SSL", "false").lower() == "true":
        ssl_options = {"check_hostname": True}
        ca_file = os.getenv("DB_SSL_CA")
        if ca_file:
            ssl_options["ca"] = ca_file
        connect_args["ssl"] = ssl_options

    return pymysql.connect(**connect_args)
