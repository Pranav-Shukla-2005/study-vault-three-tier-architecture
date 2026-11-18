// ======================================================
// STUDY VAULT — FRONTEND LOGIC
// ======================================================

const API = "";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ======================================================
   COUNTER ANIMATION
====================================================== */

function animateCount(el, to) {

  const dur = 1400;
  const start = performance.now();

  const tick = (t) => {

    const p = Math.min(1, (t - start) / dur);

    const eased = 1 - Math.pow(1 - p, 3);

    el.textContent =
      Math.round(to * eased).toLocaleString();

    if (p < 1) {
      requestAnimationFrame(tick);
    }

  };

  requestAnimationFrame(tick);
}

/* ======================================================
   LOAD STATS
====================================================== */

async function loadStats() {

  try {

    const r = await fetch(`${API}/api/stats`)
      .then(r => r.json());

    const els = $$("#stats .stat h3");

    const vals = [
      r.materials || 0,
      r.universities || 0,
      r.courses || 0,
      r.users || 0
    ];

    els.forEach((el, i) => animateCount(el, vals[i]));

  } catch (err) {

    console.error("Stats load error:", err);

  }

}

/* ======================================================
   UNIVERSITIES
====================================================== */

async function loadUniversities() {

  try {

    const data =
      await fetch(`${API}/api/universities`)
        .then(r => r.json());

    const grid = $("#universitiesGrid");

    if (!grid) return;

    grid.innerHTML = data.map(u => `

      <div
        class="uni-card fade-up"
        onclick="filterByUniversity('${u.name}')"
      >

        <div class="u-mark">
          ${u.name.slice(0, 2)}
        </div>

        <h3>${u.name}</h3>

        <p>${u.full_name}</p>

      </div>

    `).join("");

    const sel = $("#uniSelect");

    if (sel) {

      sel.innerHTML = data.map(u => `
        <option value="${u.id}">
          ${u.name}
        </option>
      `).join("");

    }

  } catch (err) {

    console.error("University load error:", err);

  }

}

/* ======================================================
   COURSES
====================================================== */

const ICONS = {
  cpu: "cpu",
  code: "code",
  briefcase: "briefcase",
  "trending-up": "trending-up",
  database: "database",
  award: "award"
};

async function loadCourses() {

  try {

    const data =
      await fetch(`${API}/api/courses`)
        .then(r => r.json());

    const grid = $("#coursesGrid");

    if (!grid) return;

    grid.innerHTML = data.map(c => `

      <div
        class="course-card fade-up"
        onclick="filterByCourse('${c.name}')"
      >

        <div class="c-icon">
          <i data-lucide="${ICONS[c.icon] || "book"}"></i>
        </div>

        <h3>${c.name}</h3>

      </div>

    `).join("");

    const sel = $("#courseSelect");

    if (sel) {

      sel.innerHTML = data.map(c => `
        <option value="${c.id}">
          ${c.name}
        </option>
      `).join("");

    }

    lucide.createIcons();

  } catch (err) {

    console.error("Course load error:", err);

  }

}

/* ======================================================
   MATERIAL FILTERS
====================================================== */

let activeFilters = {
  type: "",
  university: "",
  course: "",
  semester: "",
  q: ""
};

function tagClass(t) {
  return "tag-" + t;
}

/* ======================================================
   LOAD MATERIALS
====================================================== */

async function loadMaterials() {

  try {

    const params = new URLSearchParams();

    Object.entries(activeFilters)
      .forEach(([k, v]) => {
        if (v) params.append(k, v);
      });

    const data =
      await fetch(`${API}/api/materials?${params}`)
        .then(r => r.json());

    const grid = $("#materialsGrid");

    if (!grid) return;

    if (!data.length) {

      grid.innerHTML = `
        <p
          class="muted"
          style="
            text-align:center;
            grid-column:1/-1;
            padding:40px
          "
        >
          No materials found.
        </p>
      `;

      return;
    }

    grid.innerHTML = data.map(m => `

      <div class="mat-card fade-up">

        <div class="mat-head">

          <span class="mat-tag ${tagClass(m.type)}">
            ${m.type}
          </span>

          <span class="mat-semester">
            Semester ${m.semester || "-"}
          </span>

        </div>

        <h3>${m.title}</h3>

        <div class="mat-meta">

          <div class="meta-item">
            <i data-lucide="book-open"></i>
            <span>${m.subject || "General Subject"}</span>
          </div>

          <div class="meta-item">
            <i data-lucide="graduation-cap"></i>
            <span>${m.course || "Course Not Available"}</span>
          </div>

          <div class="meta-item">
            <i data-lucide="building-2"></i>
            <span>${m.university || "University Not Available"}</span>
          </div>

        </div>

      </div>

    `).join("");

    lucide.createIcons();

  } catch (err) {

    console.error("Material load error:", err);

  }

}

/* ======================================================
   FILTER HELPERS
====================================================== */

window.filterByUniversity = (id) => {

  activeFilters.university = id;

  scrollAndLoad();
};

window.filterByCourse = (id) => {

  activeFilters.course = id;

  scrollAndLoad();
};

function scrollAndLoad() {

  loadMaterials();

  const section = document.getElementById("materials");

  if (section) {

    section.scrollIntoView({
      behavior: "smooth"
    });

  }

}

/* ======================================================
   CHIP FILTERS
====================================================== */

$$(".chip").forEach(c => {

  c.addEventListener("click", () => {

    $$(".chip")
      .forEach(x => x.classList.remove("active"));

    c.classList.add("active");

    activeFilters.type = c.dataset.type;

    loadMaterials();

  });

});

/* ======================================================
   SEMESTER FILTER
====================================================== */

$$(".sem-pill").forEach(p => {

  p.addEventListener("click", () => {

    $$(".sem-pill")
      .forEach(x => x.classList.remove("active"));

    p.classList.add("active");

    activeFilters.semester = p.dataset.sem;

    scrollAndLoad();

  });

});

/* ======================================================
   SEARCH
====================================================== */

window.searchMaterials = () => {

  activeFilters.q =
    $("#searchInput").value.trim();

  scrollAndLoad();
};

/* ======================================================
   LOAD USER
====================================================== */

async function loadUser() {

  try {

    const res = await fetch("/api/me");

    if (!res.ok) {

      if (
        window.location.pathname.includes("dashboard")
      ) {
        window.location.href = "/login.html";
      }

      return;
    }

    const data = await res.json();

    const name = data.user.name;

    const role =
      data.user.role || "Student";

    const nameEl =
      document.querySelector(".user-name");

    const roleEl =
      document.querySelector(".user-role");

    const avatarEl =
      document.querySelector(".avatar");

    if (nameEl) {
      nameEl.innerText = name;
    }

    if (roleEl) {
      roleEl.innerText = role;
    }

    if (avatarEl) {
      avatarEl.innerText =
        name.charAt(0).toUpperCase();
    }

  } catch (err) {

    console.error("User load failed", err);

  }

}

/* ======================================================
   SIDEBAR TOGGLE
====================================================== */

const sidebar =
  document.getElementById("sidebar");

const collapseBtn =
  document.getElementById("collapseSidebar");

if (collapseBtn && sidebar) {

  collapseBtn.addEventListener("click", () => {

    sidebar.classList.toggle("collapsed");

    collapseBtn.textContent =
      sidebar.classList.contains("collapsed")
        ? "→"
        : "←";

  });

}

/* ======================================================
   DARK MODE
====================================================== */

const themeBtn =
  document.getElementById("themeToggleDash");

if (themeBtn) {

  themeBtn.addEventListener("click", () => {

    document.documentElement
      .classList.toggle("dark");

    const isDark =
      document.documentElement
        .classList.contains("dark");

    localStorage.setItem(
      "sv-theme",
      isDark ? "dark" : "light"
    );

    themeBtn.textContent =
      isDark
        ? "☀ Light Mode"
        : "🌙 Dark Mode";

  });

}

if (
  localStorage.getItem("sv-theme") === "dark"
) {
  document.documentElement
    .classList.add("dark");
}

/* ======================================================
   INIT
====================================================== */

const year = $("#yr");

if (year) {
  year.textContent =
    new Date().getFullYear();
}

lucide.createIcons();

loadStats();
loadUniversities();
loadCourses();
loadMaterials();
loadUser();
