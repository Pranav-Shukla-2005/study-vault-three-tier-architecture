"""
Study Vault - MYSQL FULL BACKEND (STABLE)
"""

from flask import Flask, jsonify, request, send_from_directory, session
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash

from database import get_connection

import uuid
from datetime import datetime
import os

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

app.secret_key = "super_secret_key_change_this"

CORS(app, supports_credentials=True)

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

    finally:
        conn.close()

# ======================================
# AUTH
# ======================================

@app.post("/api/register")
def register():

    data = request.json

    existing = query_one(
        "SELECT * FROM users WHERE email=%s",
        (data["email"],)
    )

    if existing:
        return jsonify({
            "error": "Email already exists"
        }), 400

    execute_query("""
        INSERT INTO users
        (id, name, email, password, role, created_at)
        VALUES (%s,%s,%s,%s,%s,%s)
    """, (
        str(uuid.uuid4()),
        data["name"],
        data["email"],
        generate_password_hash(data["password"]),
        "admin" if data["email"] == "admin@gmail.com" else "student",
        datetime.utcnow()
    ))

    return jsonify({
        "message": "registered"
    })


@app.post("/api/login")
def login():

    data = request.json

    user = query_one(
        "SELECT * FROM users WHERE email=%s",
        (data["email"],)
    )

    if not user:
        return jsonify({
            "error": "Invalid email"
        }), 401

    if not check_password_hash(
        user["password"],
        data["password"]
    ):
        return jsonify({
            "error": "Invalid password"
        }), 401

    session.clear()

    session["user_id"] = user["id"]
    session["user_name"] = user["name"]
    session["user_role"] = user["role"]

    return jsonify({
        "message": "ok",
        "user": {
            "id": user["id"],
            "name": user["name"],
            "role": user["role"]
        }
    })


@app.get("/api/logout")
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

    # SEARCH
    if q:
        sql += """
            AND (
                title LIKE %s
                OR subject LIKE %s
            )
        """
        values.extend([
            f"%{q}%",
            f"%{q}%"
        ])

    # TYPE
    if material_type:
        sql += " AND type=%s"
        values.append(material_type)

    # UNIVERSITY
    if university:
        sql += " AND university=%s"
        values.append(university)

    # COURSE
    if course:
        sql += " AND course=%s"
        values.append(course)

    # SEMESTER
    if semester:
        sql += " AND semester=%s"
        values.append(semester)

    sql += " ORDER BY created_at DESC"

    data = query_all(sql, tuple(values))

    return jsonify(data)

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

    if university:
        sql += " AND university=%s"
        values.append(university)

    if course:
        sql += " AND course=%s"
        values.append(course)

    if semester:
        sql += " AND semester=%s"
        values.append(semester)

    sql += " ORDER BY created_at DESC"

    data = query_all(sql, tuple(values))

    return jsonify(data)


@app.post("/api/admin/materials")
def add_material():

    if not is_admin():
        return jsonify({
            "error": "admin required"
        }), 403

    # =========================
    # GET FORM DATA
    # =========================

    title = request.form.get("title")
    subject = request.form.get("subject")
    university = request.form.get("university")
    course = request.form.get("course")
    semester = request.form.get("semester")
    material_type = request.form.get("type", "notes")

    # =========================
    # FILE UPLOAD
    # =========================

    uploaded_file = request.files.get("file")

    file_path = None

    if uploaded_file:

        upload_folder = os.path.join(
            BASE_DIR,
            "uploads",
            material_type
        )

        os.makedirs(upload_folder, exist_ok=True)

        filename = uploaded_file.filename

        save_path = os.path.join(
            upload_folder,
            filename
        )

        uploaded_file.save(save_path)

        file_path = f"/uploads/{material_type}/{filename}"

    # =========================
    # SAVE TO DATABASE
    # =========================

    execute_query("""
        INSERT INTO materials
        (id, title, subject, type,
         university, course, semester,
         created_at, file)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)
    """, (
        str(uuid.uuid4())[:8],
        title,
        subject or None,
        material_type,
        university or None,
        course or None,
        semester or None,
        datetime.utcnow(),
        file_path
    ))

    return jsonify({
        "message": "Material uploaded successfully"
    })

@app.put("/api/admin/materials/<id>")
def update_material(id):

    if not is_admin():
        return jsonify({
            "error": "admin required"
        }), 403

    title = request.form.get("title")
    subject = request.form.get("subject")
    university = request.form.get("university")
    course = request.form.get("course")
    semester = request.form.get("semester")
    material_type = request.form.get("type")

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
    """, (
        title,
        subject,
        university,
        course,
        semester,
        material_type,
        id
    ))

    return jsonify({
        "message": "updated"
    })

@app.delete("/api/admin/materials/<id>")
def delete_material(id):

    if not is_admin():
        return jsonify({
            "error": "admin required"
        }), 403

    execute_query(
        "DELETE FROM materials WHERE id=%s",
        (id,)
    )

    return jsonify({
        "message": "deleted"
    })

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

@app.route("/uploads/<path:filename>")
def uploaded_files(filename):
    return send_from_directory(
        os.path.join(BASE_DIR, "uploads"),
        filename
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
    app.run(debug=True)