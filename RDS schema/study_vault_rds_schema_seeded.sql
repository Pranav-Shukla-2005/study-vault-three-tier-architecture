-- Study Vault RDS schema + initial seed data
-- Based on the user's uploaded study-vault-rds-schema.sql.
-- The CREATE DATABASE / USE statements and all four table definitions below
-- preserve that uploaded schema. The seed section is the only addition.
--
-- SAFE TO RE-RUN:
--   * No DROP DATABASE or DROP TABLE statements.
--   * Existing rows are retained.
--   * Seed rows are inserted only when the matching natural key is absent.
--
-- IMPORTANT:
--   * Run this against the RDS MySQL user that has permission to create/use
--     the study_vault database.
--   * Verify the S3 keys exist in bucket study-vault-db before running.
--   * universities.full_name is temporarily set to 'MCU'; replace it with
--     the university's verified official full name when confirmed.
--   * The two syllabus objects appeared under different S3 prefixes in the
--     supplied listing. This seed uses uploads/syllabus/... only, so it does
--     not create two material rows for the same apparent syllabus.
--   * No semester is inferred from filenames; semester is NULL.

CREATE DATABASE IF NOT EXISTS study_vault
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE study_vault;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('student','admin') NOT NULL DEFAULT 'student',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS universities (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  KEY idx_universities_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS courses (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  icon VARCHAR(80) NULL,
  university VARCHAR(150) NOT NULL,
  duration_type VARCHAR(50) NULL,
  duration_value VARCHAR(50) NULL,
  KEY idx_courses_university (university),
  KEY idx_courses_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS materials (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  subject VARCHAR(150) NULL,
  type ENUM('notes','question-paper','syllabus','assignment') NOT NULL DEFAULT 'notes',
  university VARCHAR(150) NULL,
  course VARCHAR(150) NULL,
  semester VARCHAR(50) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  file VARCHAR(512) NOT NULL,
  KEY idx_materials_created_at (created_at),
  KEY idx_materials_course_semester (course, semester),
  KEY idx_materials_university (university),
  KEY idx_materials_type (type)
) ENGINE=InnoDB;

-- Seed university. Replace full_name with the verified official expansion
-- of MCU when you have confirmed it.
START TRANSACTION;

INSERT INTO universities (id, name, full_name)
SELECT UUID(), 'MCU', 'MCU'
WHERE NOT EXISTS (
  SELECT 1 FROM universities WHERE name = 'MCU'
);

-- Course row follows the uploaded schema: university is stored by name.
INSERT INTO courses
  (id, name, icon, university, duration_type, duration_value)
SELECT UUID(), 'BCA', 'laptop', 'MCU', NULL, NULL
WHERE NOT EXISTS (
  SELECT 1 FROM courses
  WHERE name = 'BCA' AND university = 'MCU'
);

-- Material records use S3 object keys in materials.file.
-- Actual PDF files remain in the private S3 bucket study-vault-db.

INSERT INTO materials
  (id, title, subject, type, university, course, semester, file)
SELECT UUID(), 'BCA CBCS Syllabus 2024', 'BCA CBCS Syllabus',
       'syllabus', 'MCU', 'BCA', NULL,
       'uploads/syllabus/BCA-CBCS-Syllabus-2024.pdf'
WHERE NOT EXISTS (
  SELECT 1 FROM materials
  WHERE file = 'uploads/syllabus/BCA-CBCS-Syllabus-2024.pdf'
);

INSERT INTO materials
  (id, title, subject, type, university, course, semester, file)
SELECT UUID(), 'Communication English MCU BCA PYQs 2026',
       'Communication English', 'question-paper', 'MCU', 'BCA', NULL,
       'uploads/question-paper/Communication English MCU-BCA-PYQs 2026.pdf'
WHERE NOT EXISTS (
  SELECT 1 FROM materials
  WHERE file = 'uploads/question-paper/Communication English MCU-BCA-PYQs 2026.pdf'
);

INSERT INTO materials
  (id, title, subject, type, university, course, semester, file)
SELECT UUID(), 'Digital Electronics MCU BCA PYQs 2026',
       'Digital Electronics', 'question-paper', 'MCU', 'BCA', NULL,
       'uploads/question-paper/Digital Electronics MCU-BCA-PYQs 2026.pdf'
WHERE NOT EXISTS (
  SELECT 1 FROM materials
  WHERE file = 'uploads/question-paper/Digital Electronics MCU-BCA-PYQs 2026.pdf'
);

INSERT INTO materials
  (id, title, subject, type, university, course, semester, file)
SELECT UUID(),
       'Fundamental of Computer and Information Technology MCU BCA PYQs 2026',
       'Fundamental of Computer and Information Technology',
       'question-paper', 'MCU', 'BCA', NULL,
       'uploads/question-paper/Fundamental Of Computer And Information Technology MCU-BCA-PYQs 2026.pdf'
WHERE NOT EXISTS (
  SELECT 1 FROM materials
  WHERE file = 'uploads/question-paper/Fundamental Of Computer And Information Technology MCU-BCA-PYQs 2026.pdf'
);

INSERT INTO materials
  (id, title, subject, type, university, course, semester, file)
SELECT UUID(), 'Office Automation Using PC Packages MCU BCA PYQs 2026',
       'Office Automation Using PC Packages', 'question-paper',
       'MCU', 'BCA', NULL,
       'uploads/question-paper/Office Automation Using PC Packages MCU-BCA-PYQs 2026.pdf'
WHERE NOT EXISTS (
  SELECT 1 FROM materials
  WHERE file = 'uploads/question-paper/Office Automation Using PC Packages MCU-BCA-PYQs 2026.pdf'
);

INSERT INTO materials
  (id, title, subject, type, university, course, semester, file)
SELECT UUID(), 'Programming with C and C++ MCU BCA PYQs 2026',
       'Programming with C and C++', 'question-paper',
       'MCU', 'BCA', NULL,
       'uploads/question-paper/Pragramming With C And C++ MCU-BCA-PYQs 2026.pdf'
WHERE NOT EXISTS (
  SELECT 1 FROM materials
  WHERE file = 'uploads/question-paper/Pragramming With C And C++ MCU-BCA-PYQs 2026.pdf'
);

COMMIT;

-- Verification queries
SELECT id, name, full_name FROM universities ORDER BY name;

SELECT id, name, university, duration_type, duration_value
FROM courses ORDER BY name;

SELECT id, title, subject, type, university, course, semester, file
FROM materials ORDER BY created_at, title;

SELECT COUNT(*) AS total_users FROM users;
SELECT COUNT(*) AS total_universities FROM universities;
SELECT COUNT(*) AS total_courses FROM courses;
SELECT COUNT(*) AS total_materials FROM materials;

-- Expected from this seed when starting with empty tables:
--   universities: 1
--   courses:      1
--   materials:    6
-- The users table is created but no user account is inserted. Create users
-- through the application's registration/admin flow so password hashing is
-- handled by the application.
