# Study Vault

Centralized study-material platform — Python (Flask) backend + HTML/CSS/JS frontend.

## Features
- Modern, responsive landing page (glassmorphic UI, dark mode)
- Browse by University → Course → Semester
- Material categories: Notes, PYQs, Syllabus, Assignments
- Search + filter API
- Upload materials (multipart form)
- Download tracking
- Animated counters & stats
- JSON file storage (no DB setup needed)

## Project Structure
```
study-vault/
├── backend/
│   ├── app.py              # Flask server + REST API
│   ├── requirements.txt
│   ├── data.json           # auto-created seed data
│   └── uploads/            # uploaded files
└── frontend/
    ├── index.html
    ├── css/styles.css
    ├── js/app.js
    └── assets/
```

## Run Locally
```bash
cd backend
pip install -r requirements.txt
python app.py
```
Open http://localhost:5000

## API Endpoints
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET  | /api/universities          | List universities |
| GET  | /api/courses               | List courses |
| GET  | /api/materials?university=&course=&semester=&type=&q= | Filter materials |
| GET  | /api/stats                 | Platform stats |
| POST | /api/upload                | Upload material (multipart) |
| GET  | /api/download/:id          | Download a material |

## Tech
- Backend: Flask, Flask-CORS
- Frontend: Vanilla HTML/CSS/JS, Lucide icons, Inter & Poppins fonts
- Storage: JSON file (swap to SQLite/Postgres easily)
