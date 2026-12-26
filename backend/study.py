"""
Study Vault - MYSQL FULL BACKEND (STABLE)
"""

from flask import Flask, jsonify, request, send_from_directory, session
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename
from pymysql.err import MySQLError

from database import get_connection
from storage import upload_file, generate_download_url, delete_file

import uuid
from datetime import datetime
import os
import secrets

# ======================================
# PATH SETUP
# ======================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

FRONTEND_DIR = os.path.abspath(
    os.path.join(BASE_DIR, "..", "frontend")
)

# ======================================
# APP SETUP
# ======================================

app = Flask(
    __name__,
    static_folder=FRONTEND_DIR,
    static_url_path=""
)

secret_key = os.getenv("SECRET_KEY")
if not secret_key:
    raise RuntimeError("SECRET_KEY must be set in the environment")
app.secret_key = secret_key
app.config.update(
    MAX_CONTENT_LENGTH=int(os.getenv("MAX_UPLOAD_MB", "10")) * 1024 * 1024,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.getenv("COOKIE_SECURE", "false").lower() == "true",
    PERMANENT_SESSION_LIFETIME=__import__("datetime").timedelta(hours=8),
)

# The browser and API are served from the same origin by Nginx in production.
allowed_origins = [x.strip() for x in os.getenv("CORS_ORIGINS", "").split(",") if x.strip()]
if allowed_origins:
    CORS(app, origins=allowed_origins, supports_credentials=True)

# CSRF protection for cookie-based browser sessions.
@app.get("/api/csrf-token")
def csrf_token():
    if "csrf_token" not in session:
        session["csrf_token"] = secrets.token_urlsafe(32)
    return jsonify({"csrf_token": session["csrf_token"]})


@app.before_request
def protect_state_changing_requests():
    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        expected = session.get("csrf_token")
        supplied = request.headers.get("X-CSRF-Token", "")
        if not expected or not supplied or not secrets.compare_digest(expected, supplied):
            return jsonify({"error": "Invalid or missing CSRF token"}), 403


# ======================================
# HELPERS
# ======================================

def is_admin():
    return session.get("user_role") == "admin"


def query_all(sql, values=None):
    conn = get_connection()
    try:
        with conn.cursor() as cursor:
            cursor.execute(sql, values or ())
            return cursor.fetchall()
    finally:
        conn.close()


def query_one(sql, values=None):
    conn = get_connection()

    try:
        with conn.cursor() as cursor:
            cursor.execute(sql, values or ())
            return cursor.fetchone()

    finally:
        conn.close()


def execute_query(sql, values=None):
    conn = get_connection()

    try:
        with conn.cursor() as cursor:
            cursor.execute(sql, values or ())

        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

# ======================================
# AUTH
# ======================================

@app.post("/api/register")
def register():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = data.get("password", "")
    if not name or len(name) > 120 or not email or len(email) > 254:
        return jsonify({"error": "Valid name and email are required"}), 400
    if not isinstance(password, str) or len(password) < 8:
        return jsonify({"error": "Password must contain at least 8 characters"}), 400
    existing = query_one("SELECT id FROM users WHERE email=%s", (email,))
    if existing:
        return jsonify({"error": "Email already exists"}), 409
    execute_query("""
        INSERT INTO users (id, name, email, password, role, created_at)
        VALUES (%s,%s,%s,%s,%s,%s)
    """, (str(uuid.uuid4()), name, email, generate_password_hash(password), "student", datetime.utcnow()))
    return jsonify({"message": "registered"}), 201


@app.post("/api/login")
def login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    password = data.get("password", "")
    if not email or not isinstance(password, str) or not password:
        return jsonify({"error": "Email and password are required"}), 400
    user = query_one("SELECT * FROM users WHERE email=%s", (email,))
    if not user or not check_password_hash(user["password"], password):
        return jsonify({"error": "Invalid email or password"}), 401
    session.clear()
    session.permanent = True
    session["user_id"] = user["id"]
    session["user_name"] = user["name"]
    session["user_role"] = user["role"]
    return jsonify({"message": "ok", "user": {"id": user["id"], "name": user["name"], "role": user["role"]}})


@app.post("/api/logout")
def logout():

    session.clear()

    return jsonify({
        "message": "logged out"
    })


@app.get("/api/me")
def me():

    if "user_id" not in session:
        return jsonify({
            "error": "not logged in"
        }), 401

    return jsonify({
        "user": {
            "id": session["user_id"],
            "name": session["user_name"],
            "role": session["user_role"]
        }
    })

# ======================================
# UNIVERSITIES
# ======================================

@app.get("/api/universities")
def universities():

    data = query_all(
        "SELECT * FROM universities"
    )

    return jsonify(data)


@app.post("/api/admin/universities")
def add_uni():

    if not is_admin():
        return jsonify({
            "error": "admin required"
        }), 403

    data = request.json

    execute_query("""
        INSERT INTO universities
        (id, name, full_name)
        VALUES (%s,%s,%s)
    """, (
        str(uuid.uuid4())[:8],
        data["name"],
        data["full_name"]
    ))

    return jsonify({
        "message": "added"
    })


@app.put("/api/admin/universities/<id>")
def update_uni(id):

    if not is_admin():
        return jsonify({
            "error": "admin required"
        }), 403

    data = request.json

    execute_query("""
        UPDATE universities
        SET name=%s, full_name=%s
        WHERE id=%s
    """, (
        data["name"],
        data["full_name"],
        id
    ))

    return jsonify({
        "message": "updated"
    })


@app.delete("/api/admin/universities/<id>")
def delete_uni(id):

    if not is_admin():
        return jsonify({
            "error": "admin required"
        }), 403

    execute_query(
        "DELETE FROM universities WHERE id=%s",
        (id,)
    )

    return jsonify({
        "message": "deleted"
    })
    

# ======================================
# UNIVERSITY -> COURSES
# ======================================

@app.get("/api/university-courses")
def university_courses():

    university = request.args.get("university", "").strip()

    data = query_all("""
        SELECT *
        FROM courses
        WHERE TRIM(LOWER(university)) = TRIM(LOWER(%s))
        ORDER BY name ASC
    """, (university,))

    return jsonify(data)

# ======================================
# COURSES
# ======================================

@app.get("/api/courses")
def courses():

    data = query_all(
        "SELECT * FROM courses"
    )

    return jsonify(data)


# ======================================
# COURSE -> SEMESTERS
# ======================================

@app.get("/api/course/<course>/semesters")
def course_semesters(course):

    data = query_all("""
        SELECT DISTINCT semester
        FROM materials
        WHERE course=%s
        ORDER BY semester ASC
    """, (course,))

    return jsonify(data)

@app.post("/api/admin/courses")
def add_course():

    if not is_admin():
        return jsonify({
            "error": "admin required"
        }), 403

    data = request.json

    execute_query("""
        INSERT INTO courses
        (id, name, icon, university,
         duration_type, duration_value)
        VALUES (%s,%s,%s,%s,%s,%s)
    """, (
        str(uuid.uuid4())[:8],
        data["name"],
        data.get("icon", "book"),
        data["university"],
        data.get("duration_type"),
        data.get("duration_value")
    ))

    return jsonify({
        "message": "added"
    })

@app.put("/api/admin/courses/<id>")
def update_course(id):

    if not is_admin():
        return jsonify({
            "error": "admin required"
        }), 403

    data = request.json

    execute_query("""
        UPDATE courses
        SET
            name=%s,
            university=%s,
            duration_type=%s,
            duration_value=%s
        WHERE id=%s
    """, (
        data["name"],
        data["university"],
        data["duration_type"],
        data["duration_value"],
        id
    ))

    return jsonify({
        "message": "updated"
    })

@app.delete("/api/admin/courses/<id>")
def delete_course(id):

    if not is_admin():
        return jsonify({
            "error": "admin required"
        }), 403

    execute_query(
        "DELETE FROM courses WHERE id=%s",
        (id,)
    )

    return jsonify({
        "message": "deleted"
    })

# ======================================
# MATERIALS
# ======================================

@app.get("/api/materials")
def materials():

    q = request.args.get("q", "").strip()
    material_type = request.args.get("type", "").strip()
    university = request.args.get("university", "").strip()
    course = request.args.get("course", "").strip()
    semester = request.args.get("semester", "").strip()

    sql = """
        SELECT *
        FROM materials
        WHERE 1=1
    """
    values = []

    if q:
        sql += """
            AND (
                title LIKE %s
                OR subject LIKE %s
            )
        """
        values.extend([f"%{q}%", f"%{q}%"])

    if material_type:
        if material_type == "pyq":
            material_type = "question-paper"
        sql += " AND type=%s"
        values.append(material_type)

    if university and university != "All":
        sql += " AND university=%s"
        values.append(university)

    if course and course != "All":
        sql += " AND course=%s"
        values.append(course)

    if semester and semester != "All":
        sql += " AND semester=%s"
        values.append(semester)

    sql += " ORDER BY created_at DESC"
    data = query_all(sql, tuple(values))
    return jsonify(serialize_materials(data))


# ======================================
# FILTER MATERIALS
# ======================================

@app.get("/api/materials/filter")
def filter_materials():

    university = request.args.get("university")
    course = request.args.get("course")
    semester = request.args.get("semester")

    sql = """
        SELECT *
        FROM materials
        WHERE 1=1
    """
    values = []

    if university and university != "All":
        sql += " AND university=%s"
        values.append(university)

    if course and course != "All":
        sql += " AND course=%s"
        values.append(course)

    if semester and semester != "All":
        sql += " AND semester=%s"
        values.append(semester)

    sql += " ORDER BY created_at DESC"
    data = query_all(sql, tuple(values))
    return jsonify(serialize_materials(data))


def serialize_materials(materials):
    """Replace private S3 object keys with short-lived authorized URLs."""
    serialized = []
    for material in materials:
        item = dict(material)
        object_key = item.get("file")
        if object_key:
            item["file"] = generate_download_url(
                object_key,
                filename=item.get("title") or "study-material",
            )
        serialized.append(item)
    return serialized


@app.post("/api/admin/materials")
def add_material():

    if not is_admin():
        return jsonify({"error": "admin required"}), 403

    title = (request.form.get("title") or "").strip()
    subject = (request.form.get("subject") or "").strip() or None
    university = (request.form.get("university") or "").strip() or None
    course = (request.form.get("course") or "").strip() or None
    semester = (request.form.get("semester") or "").strip() or None
    material_type = (request.form.get("type") or "notes").strip()
    uploaded_file = request.files.get("file")

    allowed_types = {"notes", "question-paper", "syllabus", "assignment"}
    if material_type not in allowed_types:
        return jsonify({"error": "Unsupported material category"}), 400
    if not title:
        return jsonify({"error": "Material title is required"}), 400
    if len(title) > 255:
        return jsonify({"error": "Material title is too long"}), 400
    if not uploaded_file or not uploaded_file.filename:
        return jsonify({"error": "A PDF file is required"}), 400

    original_name = secure_filename(uploaded_file.filename)
    if not original_name or not original_name.lower().endswith(".pdf"):
        return jsonify({"error": "Only PDF files are allowed"}), 400

    # Validate the file signature before it reaches object storage.
    signature = uploaded_file.stream.read(5)
    uploaded_file.stream.seek(0)
    if signature != b"%PDF-":
        return jsonify({"error": "Uploaded file is not a valid PDF"}), 400

    material_id = str(uuid.uuid4())
    object_key = f"materials/{material_type}/{material_id}.pdf"

    try:
        upload_file(uploaded_file.stream, object_key)
        execute_query("""
            INSERT INTO materials
            (id, title, subject, type,
             university, course, semester,
             created_at, file)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)
        """, (
            material_id,
            title,
            subject,
            material_type,
            university,
            course,
            semester,
            datetime.utcnow(),
            object_key,
        ))
    except Exception:
        app.logger.exception("Material upload failed")
        try:
            delete_file(object_key)
        except Exception:
            app.logger.exception("Failed to clean up orphaned S3 object: %s", object_key)
        return jsonify({"error": "Unable to upload study material"}), 500

    return jsonify({
        "message": "Material uploaded successfully",
        "id": material_id,
    }), 201


@app.put("/api/admin/materials/<id>")
def update_material(id):

    if not is_admin():
        return jsonify({"error": "admin required"}), 403

    title = (request.form.get("title") or "").strip()
    subject = (request.form.get("subject") or "").strip() or None
    university = (request.form.get("university") or "").strip() or None
    course = (request.form.get("course") or "").strip() or None
    semester = (request.form.get("semester") or "").strip() or None
    material_type = (request.form.get("type") or "notes").strip()

    allowed_types = {"notes", "question-paper", "syllabus", "assignment"}
    if material_type not in allowed_types:
        return jsonify({"error": "Unsupported material category"}), 400
    if not title:
        return jsonify({"error": "Material title is required"}), 400

    execute_query("""
        UPDATE materials
        SET
            title=%s,
            subject=%s,
            university=%s,
            course=%s,
            semester=%s,
            type=%s
        WHERE id=%s
    """, (title, subject, university, course, semester, material_type, id))

    return jsonify({"message": "updated"})


@app.delete("/api/admin/materials/<id>")
def delete_material(id):

    if not is_admin():
        return jsonify({"error": "admin required"}), 403

    material = query_one("SELECT file FROM materials WHERE id=%s", (id,))
    if not material:
        return jsonify({"error": "Material not found"}), 404

    object_key = material.get("file")
    try:
        if object_key:
            delete_file(object_key)
        execute_query("DELETE FROM materials WHERE id=%s", (id,))
    except Exception:
        app.logger.exception("Material deletion failed: %s", id)
        return jsonify({"error": "Unable to delete material"}), 500

    return jsonify({"message": "deleted"})


# ======================================
# USERS
# ======================================

@app.get("/api/users")
def users():

    if not is_admin():
        return jsonify({
            "error": "admin only"
        }), 403

    data = query_all("""
        SELECT id, name, email, role
        FROM users
    """)

    return jsonify(data)

@app.put("/api/admin/users/<id>")
def update_user(id):

    if not is_admin():
        return jsonify({
            "error": "admin required"
        }), 403

    data = request.json

    execute_query("""
        UPDATE users
        SET
            name=%s,
            email=%s,
            role=%s
        WHERE id=%s
    """, (
        data["name"],
        data["email"],
        data["role"],
        id
    ))

    return jsonify({
        "message": "updated"
    })

@app.delete("/api/admin/users/<id>")
def delete_user(id):

    if not is_admin():
        return jsonify({
            "error": "admin required"
        }), 403

    # ✅ SAFETY UPGRADE (PUT HERE)
    if id == session["user_id"]:
        return jsonify({
            "error": "You cannot delete yourself"
        }), 400

    execute_query(
        "DELETE FROM users WHERE id=%s",
        (id,)
    )

    return jsonify({
        "message": "user deleted"
    })
    
    
# ======================================
# STATS
# ======================================

@app.get("/api/stats")
def stats():

    materials = query_one(
        "SELECT COUNT(*) AS c FROM materials"
    )["c"]

    courses = query_one(
        "SELECT COUNT(*) AS c FROM courses"
    )["c"]

    universities = query_one(
        "SELECT COUNT(*) AS c FROM universities"
    )["c"]

    users = query_one(
        "SELECT COUNT(*) AS c FROM users"
    )["c"]

    return jsonify({
        "materials": materials,
        "courses": courses,
        "universities": universities,
        "users": users
    })

@app.get("/health")
def health():
    try:
        query_one("SELECT 1 AS ok")
        return jsonify({"status": "ok", "database": "connected"}), 200
    except Exception:
        app.logger.exception("Health check database failure")
        return jsonify({"status": "degraded", "database": "unavailable"}), 503


@app.errorhandler(413)
def request_too_large(_error):
    return jsonify({"error": "Upload exceeds the configured size limit"}), 413


@app.errorhandler(MySQLError)
def database_error(error):
    app.logger.exception("Database operation failed: %s", error.__class__.__name__)
    return jsonify({"error": "A database operation failed. Please try again later."}), 503


# ======================================
# FRONTEND ROUTES
# ======================================

@app.route("/")
def home():
    return send_from_directory(
        FRONTEND_DIR,
        "index.html"
    )


@app.route("/login.html")
def login_page():
    return send_from_directory(
        FRONTEND_DIR,
        "login.html"
    )


@app.route("/register.html")
def register_page():
    return send_from_directory(
        FRONTEND_DIR,
        "register.html"
    )


@app.route("/dashboard.html")
def dashboard():

    if "user_id" not in session:
        return send_from_directory(
            FRONTEND_DIR,
            "login.html"
        )

    return send_from_directory(
        FRONTEND_DIR,
        "dashboard.html"
    )


@app.route("/admin-dashboard.html")
def admin_dashboard():

    if "user_id" not in session:
        return send_from_directory(
            FRONTEND_DIR,
            "login.html"
        )

    if not is_admin():
        return send_from_directory(
            FRONTEND_DIR,
            "dashboard.html"
        )

    return send_from_directory(
        FRONTEND_DIR,
        "admin-dashboard.html"
    )

@app.route("/<path:path>")
def static_files(path):
    return send_from_directory(
        FRONTEND_DIR,
        path
    )
    
# ======================================
# RUN
# ======================================

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "8000")), debug=False)