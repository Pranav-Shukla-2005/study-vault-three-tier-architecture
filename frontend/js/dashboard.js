// =======================================================
// STUDY VAULT — DASHBOARD CONTROLLER
// =======================================================

const content = document.getElementById("content");
const searchInput = document.getElementById("searchInput");

const sidebar = document.getElementById("sidebar");
const toggleBtn = document.getElementById("sidebarToggle");

const themeBtn = document.getElementById("themeToggle");

/* =======================================================
   SIDEBAR TOGGLE
======================================================= */

let closed =
  localStorage.getItem("sv-sidebar") === "closed";

function applySidebar() {

  if (!sidebar) return;

  if (closed) {
    sidebar.classList.add("closed");
  } else {
    sidebar.classList.remove("closed");
  }

  localStorage.setItem(
    "sv-sidebar",
    closed ? "closed" : "open"
  );
}

if (toggleBtn) {

  toggleBtn.addEventListener("click", () => {

    closed = !closed;

    applySidebar();

  });

}

applySidebar();

/* =======================================================
   THEME SYSTEM
======================================================= */

function applyTheme() {

  const dark =
    localStorage.getItem("sv-theme") === "dark";

  document.documentElement
    .classList.toggle("dark", dark);

  if (themeBtn) {

    themeBtn.innerHTML = dark
      ? "☀ <span>Light Mode</span>"
      : "🌙 <span>Dark Mode</span>";

  }

}

if (themeBtn) {

  themeBtn.addEventListener("click", () => {

    const dark =
      localStorage.getItem("sv-theme") === "dark";

    localStorage.setItem(
      "sv-theme",
      dark ? "light" : "dark"
    );

    applyTheme();

  });

}

applyTheme();

/* =======================================================
   USER LOAD
======================================================= */

async function loadUser() {

  try {

    const res = await fetch("/api/me");

    if (!res.ok) {

      window.location.replace("/login.html");

      return;
    }

    const data = await res.json();

    const user = data.user;

    const nameEl =
      document.querySelector(".user-name");

    const roleEl =
      document.querySelector(".user-role");

    const avatarEl =
      document.querySelector(".avatar");

    if (nameEl) {
      nameEl.innerText = user.name;
    }

    if (roleEl) {
      roleEl.innerText =
        user.role || "Student";
    }

    if (avatarEl) {
      avatarEl.innerText =
        user.name.charAt(0).toUpperCase();
    }

  } catch (err) {

    console.error(err);

    window.location.href = "/login.html";

  }

}

/* =======================================================
   VIEW SYSTEM
======================================================= */

function setView(view) {

  document.querySelectorAll(".nav-btn")
    .forEach(btn =>
      btn.classList.remove("active")
    );

  const activeBtn =
    document.querySelector(
      `.nav-btn[data-view="${view}"]`
    );

  if (activeBtn) {
    activeBtn.classList.add("active");
  }

  if (view === "home") {
    loadHomeView();
  }

  if (view === "universities") {
    loadUniversitiesView();
  }

  if (view === "courses") {
    loadCoursesView();
  }

  if (view === "materials") {
    loadMaterialsView();
  }

}

/* =======================================================
   HOME VIEW
======================================================= */

async function loadHomeView() {

  let userName = "User";
  let stats = { materials: 0, universities: 0, courses: 0 };

  try {
    const [userRes, statsRes] = await Promise.all([
      fetch("/api/me", { credentials: "include" }),
      fetch("/api/stats", { credentials: "include" })
    ]);

    if (!userRes.ok) {
      window.location.replace("/login.html");
      return;
    }

    const data = await userRes.json();
    if (data.user && data.user.name) {
      userName = data.user.name;
    }

    if (statsRes.ok) {
      const statsData = await statsRes.json();
      stats = {
        materials: Number(statsData.materials) || 0,
        universities: Number(statsData.universities) || 0,
        courses: Number(statsData.courses) || 0
      };
    }

  } catch (err) {
    console.error("Failed to load dashboard data", err);
  }

  const countLabel = (count, singular, plural) =>
    `${count} ${count === 1 ? singular : plural}`;

  content.innerHTML = `

    <div class="dashboard-header">

      <h1>Welcome ${userName} 👋</h1>

      <p>
        Access your study resources,
        universities and materials.
      </p>

    </div>

    <div class="stats-grid">

      <div class="stats-card">
        <h2>${stats.materials}</h2>
        <p>${countLabel(stats.materials, "Study Material", "Study Materials")}</p>
      </div>

      <div class="stats-card">
        <h2>${stats.universities}</h2>
        <p>${countLabel(stats.universities, "University", "Universities")}</p>
      </div>

      <div class="stats-card">
        <h2>${stats.courses}</h2>
        <p>${countLabel(stats.courses, "Course", "Courses")}</p>
      </div>

    </div>

    <div class="dashboard-grid">

      <div
        class="dashboard-card clickable"
        onclick="setView('materials')"
      >
        <h3>📚 Materials</h3>
        <p>Browse notes, PYQs and syllabus.</p>
      </div>

      <div
        class="dashboard-card clickable"
        onclick="setView('universities')"
      >
        <h3>🏫 Universities</h3>
        <p>Explore materials university wise.</p>
      </div>

      <div
        class="dashboard-card clickable"
        onclick="setView('courses')"
      >
        <h3>🎓 Courses</h3>
        <p>Find semester-wise study content.</p>
      </div>

      <div
        class="dashboard-card clickable"
        onclick="focusSearch()"
      >
        <h3>🚀 Fast Access</h3>
        <p>Quick search and organized dashboard.</p>
      </div>

    </div>

  `;
}

/* =======================================================
   UNIVERSITIES VIEW
======================================================= */

async function loadUniversitiesView() {

  try {

    const res =
      await fetch("/api/universities");

    const data = await res.json();

    content.innerHTML = `

      <div class="page-header">

        <h1>Universities</h1>

        <p>Select your university</p>

      </div>

      <div class="dashboard-grid">

        ${data.map(u => `

          <div class="dashboard-card clickable"
          onclick='openUniversity(${JSON.stringify(u.name)})'>

            <h3>${u.name}</h3>

            <p>${u.full_name}</p>

          </div>

        `).join("")}

      </div>

    `;

  } catch (err) {

    console.error(
      "University view error:",
      err
    );

  }

}


/* =======================================================
   COURSES VIEW
======================================================= */

async function loadCoursesView() {

  try {

    const res =
      await fetch("/api/courses");

    const data = await res.json();

    content.innerHTML = `

      <div class="page-header">

        <h1>Courses</h1>

        <p>Available study programs</p>

      </div>

      <div class="dashboard-grid">

        ${data.map(c => `

          <div class="dashboard-card clickable"
          onclick="openCourseSemester('${c.name}')">

            <h3>${c.name}</h3>

            <p class="course-info">

              ${c.university || "Unknown University"}

              •

              Course Duration -
              ${c.duration_value || "N/A"}
              ${c.duration_type || ""}

            </p>

          </div>

        `).join("")}

      </div>

    `;

  } catch (err) {

    console.error(
      "Course view error:",
      err
    );

  }

}

/* =======================================================
   MATERIALS VIEW
======================================================= */

async function loadMaterialsView() {

  try {

    const res =
      await fetch("/api/materials", { credentials: "include" });

    if (!res.ok) {
      throw new Error("Unable to load study materials");
    }

    const data = await res.json();

    content.innerHTML = `

      <div class="page-header">

        <h1>Study Materials</h1>

        <p>
          Browse all available materials
        </p>

      </div>

      <div class="material-list">

        ${data.map(m => `

          <div class="material-item">

            <div class="material-left">

              <div class="material-title">
                ${m.title}
              </div>

              <div class="material-meta">

                <span>${m.subject || "Unknown Subject"}</span>

                <span>${m.type}</span>

                <span>
                  Semester ${m.semester}
                </span>

              </div>

            </div>

            ${
              m.file
              ? `
                <a
                  href="${m.file}"
                  target="_blank"
                  class="download-btn"
                >
                  Open
                </a>
              `
              : `
                <button class="download-btn">
                  No File
                </button>
              `
            }

          </div>

        `).join("")}

      </div>

    `;

  } catch (err) {

    console.error(
      "Material view error:",
      err
    );

  }

}

/* =======================================================
   UNIVERSITY -> COURSES
======================================================= */

async function openUniversity(universityName) {

  try {

    console.log("University Clicked:", universityName);

    const res = await fetch(
      `/api/university-courses?university=${encodeURIComponent(universityName)}`
    );

    const data = await res.json();

    console.log("Courses Data:", data);

    content.innerHTML = `

      <div class="page-header">

        <button
          class="back-btn"
          onclick="loadUniversitiesView()"
        >
          ← Back
        </button>

        <h1>${universityName}</h1>

        <p>Select a course</p>

      </div>

      <div class="dashboard-grid">

        ${
          data.length > 0

          ? data.map(c => `

            <div
              class="dashboard-card clickable"
              onclick="openCourseSemester('${c.name}')"
            >

              <h3>${c.name}</h3>

              <p>
                Open semester materials
              </p>

            </div>

          `).join("")

          : `

            <div class="dashboard-card">

              <h3>No Courses Found</h3>

              <p>
                This university has no linked courses.
              </p>

            </div>

          `
        }

      </div>

    `;

  } catch (err) {

    console.error(
      "University course error:",
      err
    );

  }

}

/* =======================================================
   UNIVERSITY -> COURSE -> SEMESTERS
======================================================= */

async function openUniversityCourseSemester(
  universityName,
  courseName
) {

  try {

    const res = await fetch(
      `/api/course/${encodeURIComponent(courseName)}/semesters`
    );

    const data = await res.json();

    content.innerHTML = `

      <div class="page-header">

        <button
          class="back-btn"
          onclick='openUniversity(${JSON.stringify(universityName)})'
        >
          ← Back
        </button>

        <h1>${courseName}</h1>

        <p>Select semester / year</p>

      </div>

      <div class="semester-grid">

        ${data.map(s => `

          <div
            class="semester-card clickable"
            onclick='openUniversityFilteredMaterials(
              ${JSON.stringify(universityName)},
              ${JSON.stringify(courseName)},
              ${JSON.stringify(s.semester)}
            )'
          >

            <h3>
              Semester ${s.semester}
            </h3>

          </div>

        `).join("")}

      </div>

    `;

  } catch (err) {

    console.error(err);

  }

}

/* =======================================================
   UNIVERSITY -> COURSE -> SEMESTER -> MATERIALS
======================================================= */

async function openUniversityFilteredMaterials(
  universityName,
  courseName,
  semester
) {

  try {

    const res = await fetch(

      `/api/materials/filter?university=${encodeURIComponent(universityName)}&course=${encodeURIComponent(courseName)}&semester=${encodeURIComponent(semester)}`

    );

    const data = await res.json();

    content.innerHTML = `

      <div class="page-header">

        <button
          class="back-btn"
          onclick='openUniversityCourseSemester(
            ${JSON.stringify(universityName)},
            ${JSON.stringify(courseName)}
          )'
        >
          ← Back
        </button>

        <h1>${courseName}</h1>

        <p>
          Semester ${semester} Materials
        </p>

      </div>

      <div class="material-list">

        ${data.map(m => `

          <div class="material-item">

            <div class="material-left">

              <div class="material-title">
                ${m.title}
              </div>

              <div class="material-meta">

                <span>
                  ${m.subject || "Unknown Subject"}
                </span>

                <span>${m.type}</span>

                <span>
                  Semester ${m.semester}
                </span>

              </div>

            </div>

            ${
              m.file
              ? `
              <a
                href="${m.file}"
                target="_blank"
                class="download-btn"
              >
                Open
              </a>
              `
              : ""
            }

          </div>

        `).join("")}

      </div>

    `;

  } catch (err) {

    console.error(err);

  }

}

/* =======================================================
   COURSE -> SEMESTERS
======================================================= */

async function openCourseSemester(courseName) {

  try {

    const res = await fetch(
      `/api/course/${encodeURIComponent(courseName)}/semesters`
    );

    const data = await res.json();

    content.innerHTML = `

      <div class="page-header">

        <button class="back-btn"
          onclick="loadCoursesView()">
          ← Back
        </button>

        <h1>${courseName}</h1>

        <p>Select semester / year</p>

      </div>

      <div class="semester-grid">

        ${data.map(s => `

          <div
            class="semester-card clickable"
            onclick="openFilteredMaterials('${courseName}','${s.semester}')"
          >

            <h3>
              Semester ${s.semester}
            </h3>

          </div>

        `).join("")}

      </div>

    `;

  } catch (err) {

    console.error(err);

  }

}

/* =======================================================
   FILTERED MATERIALS
======================================================= */

async function openFilteredMaterials(
  courseName,
  semester
) {

  try {

    const res = await fetch(

      `/api/materials/filter?course=${encodeURIComponent(courseName)}&semester=${encodeURIComponent(semester)}`

    );

    const data = await res.json();

    content.innerHTML = `

      <div class="page-header">

        <button class="back-btn"
          onclick="openCourseSemester('${courseName}')">
          ← Back
        </button>

        <h1>${courseName}</h1>

        <p>
          Semester ${semester} Materials
        </p>

      </div>

      <div class="material-list">

        ${data.map(m => `

          <div class="material-item">

            <div class="material-left">

              <div class="material-title">
                ${m.title}
              </div>

              <div class="material-meta">

                <span>${m.subject || "Unknown Subject"}</span>

                <span>${m.type}</span>

                <span>
                  Semester ${m.semester}
                </span>

              </div>

            </div>

            ${
              m.file
              ? `
              <a
                href="${m.file}"
                target="_blank"
                class="download-btn"
              >
                Open
              </a>
              `
              : ""
            }

          </div>

        `).join("")}

      </div>

    `;

  } catch (err) {

    console.error(err);

  }

}

/* =======================================================
   SEARCH
======================================================= */

function search() {

  const q = searchInput.value;

  fetch("/api/materials?q=" + q)

    .then(r => r.json())

    .then(data => {

      content.innerHTML = `

        <div class="page-header">

          <h1>Search Results</h1>

        </div>

        <div class="material-list">

          ${data.map(m => `

            <div class="material-item">

              <div class="material-left">

                <div class="material-title">
                  ${m.title}
                </div>

                <div class="material-meta">

                  <span>${m.subject}</span>

                  <span>${m.type}</span>

                  <span>
                    Semester ${m.semester}
                  </span>

                </div>

              </div>

            </div>

          `).join("")}

        </div>

      `;

    })

    .catch(err => {

      console.error("Search error:", err);

    });

}

function focusSearch() {

  const searchInput =
    document.getElementById("searchInput");

  if (!searchInput) return;

  // scroll into view (optional but smooth UX)
  searchInput.scrollIntoView({
    behavior: "smooth",
    block: "center"
  });

  // focus + blink cursor
  setTimeout(() => {
    searchInput.focus();
  }, 300);
}

/* =======================================================
   LOGOUT
======================================================= */

function logout() {

  fetch("/api/logout", { method: "POST", credentials: "include" })

    .then(() => {

      // Replace the dashboard entry so browser Back cannot restore the
      // previous user's authenticated dashboard from history/bfcache.
      window.location.replace("/index.html");

    })
    .catch(() => {
      window.location.replace("/index.html");
    });

}

/* =======================================================
   INIT
======================================================= */

loadUser();

// If this page is restored from the browser back/forward cache after logout,
// immediately re-check the session instead of showing the previous user's DOM.
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    window.location.reload();
  }
});

setView("home");
