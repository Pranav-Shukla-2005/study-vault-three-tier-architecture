/* ======================================================
   STUDY VAULT — ADMIN DASHBOARD CONTROLLER
====================================================== */

const content = document.getElementById("content");

const sidebar = document.getElementById("sidebar");
const sidebarToggle = document.getElementById("sidebarToggle");

const themeToggle = document.getElementById("themeToggle");

/* ======================================================
   SIDEBAR TOGGLE
====================================================== */

let closed =
  localStorage.getItem("sv-admin-sidebar") === "closed";

function applySidebar() {

  if (!sidebar) return;

  if (closed) {
    sidebar.classList.add("closed");
  } else {
    sidebar.classList.remove("closed");
  }

  localStorage.setItem(
    "sv-admin-sidebar",
    closed ? "closed" : "open"
  );
}

if (sidebarToggle) {

  sidebarToggle.addEventListener("click", () => {

    closed = !closed;

    applySidebar();

  });

}

applySidebar();

/* ======================================================
   THEME TOGGLE
====================================================== */

function applyTheme() {

  const dark =
    localStorage.getItem("sv-theme") === "dark";

  document.body.classList.toggle("dark", dark);

  if (themeToggle) {

    themeToggle.innerHTML = dark
      ? "☀ Light Mode"
      : "🌙 Dark Mode";

  }

}

applyTheme();

if (themeToggle) {

  themeToggle.addEventListener("click", () => {

    const dark =
      localStorage.getItem("sv-theme") === "dark";

    localStorage.setItem(
      "sv-theme",
      dark ? "light" : "dark"
    );

    applyTheme();

  });

}

/* ======================================================
   SAFE JSON PARSER
====================================================== */

async function safeJson(res) {

  const text = await res.text();

  try {

    return JSON.parse(text);

  } catch {

    return { error: text };

  }

}

/* ======================================================
   CHECK ADMIN LOGIN
====================================================== */

async function checkAdmin() {

  try {

    const res = await fetch("/api/me", {
      credentials: "include"
    });

    if (!res.ok) {

      window.location.replace("/login.html");

      return;
    }

    const data = await res.json();

    if (
      !data.user ||
      data.user.role !== "admin"
    ) {

      window.location.replace("/dashboard.html");

      return;
    }

    const avatar =
      document.querySelector(".avatar");

    const userName =
      document.querySelector(".user-name");

    const userRole =
      document.querySelector(".user-role");

    if (avatar) {
      avatar.innerText =
        data.user.name.charAt(0).toUpperCase();
    }

    if (userName) {
      userName.innerText =
        data.user.name;
    }

    if (userRole) {
      userRole.innerText =
        "Administrator";
    }

  } catch (err) {

    console.error(
      "Admin check failed:",
      err
    );

    window.location.href =
      "/login.html";

  }

}

/* ======================================================
   NAVIGATION SYSTEM
====================================================== */

function setView(view) {

  document.querySelectorAll(".nav-btn")
    .forEach(btn =>
      btn.classList.remove("active")
    );

  const activeBtn =
    document.querySelector(
      `[data-view="${view}"]`
    );

  if (activeBtn) {
    activeBtn.classList.add("active");
  }

  switch (view) {

    case "dashboard":
      loadDashboard();
      break;

    case "universities":
      loadUniversities();
      break;

    case "courses":
      loadCourses();
      break;

    case "materials":
      loadMaterials();
      break;

    case "users":
      loadUsers();
      break;

    default:
      loadDashboard();

  }

}

/* ======================================================
   DASHBOARD
====================================================== */

async function loadDashboard() {

  try {

    const res = await fetch("/api/stats", {
      credentials: "include"
    });

    const stats = await res.json();

    content.innerHTML = `

      <div class="page-header">

        <h1>Admin Dashboard</h1>

        <p>
          Manage everything from one place
        </p>

      </div>

      <div class="stats-grid">

        <div class="stats-card">
          <h2>${stats.materials || 0}</h2>
          <p>Total Materials</p>
        </div>

        <div class="stats-card">
          <h2>${stats.courses || 0}</h2>
          <p>Total Courses</p>
        </div>

        <div class="stats-card">
          <h2>${stats.universities || 0}</h2>
          <p>Total Universities</p>
        </div>

        <div class="stats-card">
          <h2>${stats.users || 0}</h2>
          <p>Total Users</p>
        </div>

      </div>

    `;

  } catch (err) {

    console.error(err);

  }

}

/* ======================================================
   UNIVERSITIES
====================================================== */

async function loadUniversities() {

  try {

    const res = await fetch(
      "/api/universities",
      {
        credentials: "include"
      }
    );

    const universities =
      await safeJson(res);

    content.innerHTML = `

      <div class="page-header">
        <h1>Universities</h1>
      </div>

      <form
        class="admin-form"
        onsubmit="addUniversity(event)"
      >

        <input
          id="uniName"
          placeholder="University Name"
          required
        />

        <input
          id="uniFull"
          placeholder="Full University Name"
          required
        />

        <button type="submit">
          Add University
        </button>

      </form>

      <table class="admin-table">

        <thead>
          <tr>
            <th>Name</th>
            <th>Full Name</th>
            <th>Actions</th>
          </tr>
        </thead>

        <tbody>

          ${(universities || []).map(u => `

            <tr>

              <td>${u.name}</td>

              <td>${u.full_name}</td>

              <td class="action-btns">

                <button
                  class="delete-btn"
                  onclick="deleteUniversity('${u.id}')"
                >
                  Delete
                </button>

              </td>

            </tr>

          `).join("")}

        </tbody>

      </table>

    `;

  } catch (err) {

    console.error(err);

  }

}

/* ======================================================
   COURSES
====================================================== */

async function loadCourses() {

  try {

    const res = await fetch(
      "/api/courses",
      {
        credentials: "include"
      }
    );

    const courses =
      await safeJson(res);

    content.innerHTML = `

      <div class="page-header">
        <h1>Courses</h1>
      </div>

   <form class="admin-form" onsubmit="addCourse(event)">

      <input id="courseName" placeholder="Course Name" required />

      <input id="courseUniversity" placeholder="University" required />

      <!-- NEW: Duration Type -->
      <select id="courseDurationType" onchange="updateCourseDurationOptions()" required>
      <option value="">Select Duration Type</option>
      <option value="semester">Semester</option>
      <option value="year">Year</option>
   </select>

   <!-- NEW: Duration Value -->
   <select id="courseDurationValue" required>
     <option value="">Select Value</option>
   </select>

   <button type="submit">Add Course</button>

</form>

      <table class="admin-table">

        <thead>
  <tr>
    <th>Course</th>
    <th>University</th>
    <th>Duration</th>
    <th>Actions</th>
  </tr>
</thead>

<tbody>
  ${(courses || []).map(c => `
    <tr>
      <td>${c.name}</td>
      <td>${c.university}</td>
      <td>
        ${c.duration_value || "-"}
        ${c.duration_type ? c.duration_type : ""}
      </td>
      <td class="action-btns">
        <button class="delete-btn" onclick="deleteCourse('${c.id}')">
          Delete
        </button>
      </td>
    </tr>
  `).join("")}
</tbody>

      </table>

    `;

  } catch (err) {

    console.error(err);

  }

}

async function addUniversity(e) {

  e.preventDefault();

  const body = {

    name:
      document.getElementById(
        "uniName"
      ).value.trim(),

    full_name:
      document.getElementById(
        "uniFull"
      ).value.trim()

  };

  const res = await fetch(
    "/api/admin/universities",
    {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type":
          "application/json"
      },
      body: JSON.stringify(body)
    }
  );

  if (res.ok) {

    loadUniversities();

  }

}

async function deleteUniversity(id) {

  if (
    !confirm("Delete university?")
  ) return;

  await fetch(
    `/api/admin/universities/${id}`,
    {
      method: "DELETE",
      credentials: "include"
    }
  );

  loadUniversities();

}

async function addCourse(e) {

  e.preventDefault();

  const body = {

    name: document.getElementById("courseName").value.trim(),
    university: document.getElementById("courseUniversity").value.trim(),

    duration_type: document.getElementById("courseDurationType").value,
    duration_value: document.getElementById("courseDurationValue").value

  };

  const res = await fetch("/api/admin/courses", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  if (res.ok) {
    loadCourses();
  }
}

async function deleteCourse(id) {

  if (
    !confirm("Delete course?")
  ) return;

  await fetch(
    `/api/admin/courses/${id}`,
    {
      method: "DELETE",
      credentials: "include"
    }
  );

  loadCourses();

}

function updateMaterialOptions() {

  const system =
    document.getElementById(
      "matSystem"
    ).value;

  const select =
    document.getElementById(
      "matPeriod"
    );

  let options = `
    <option value="">
      Choose Option
    </option>

    <option value="All">
      All
    </option>
  `;

  if (system === "semester") {

    for (let i = 1; i <= 12; i++) {

      options += `
        <option value="Semester ${i}">
          Semester ${i}
        </option>
      `;

    }

  }

  if (system === "year") {

    for (let i = 1; i <= 6; i++) {

      options += `
        <option value="Year ${i}">
          Year ${i}
        </option>
      `;

    }

  }

  select.innerHTML = options;

}

function updateCourseDurationOptions() {

  const type = document.getElementById("courseDurationType").value;
  const select = document.getElementById("courseDurationValue");

  let options = `<option value="">Select Value</option>`;

  if (type === "semester") {
    for (let i = 1; i <= 12; i++) {
      options += `<option value="${i}">${i} Semester</option>`;
    }
  }

  if (type === "year") {
    for (let i = 1; i <= 6; i++) {
      options += `<option value="${i}">${i} Year</option>`;
    }
  }

  select.innerHTML = options;
}

function handleCustomCourse() {

  const courseSelect =
    document.getElementById("matCourse");

  const customInput =
    document.getElementById("customCourse");

  if (
    courseSelect.value === "custom"
  ) {

    customInput.style.display = "block";

  } else {

    customInput.style.display = "none";
    customInput.value = "";

  }

}

function handleCustomSubject() {

  const subjectSelect =
    document.getElementById("matSubject");

  const customInput =
    document.getElementById("customSubject");

  if (
    subjectSelect.value === "custom"
  ) {

    customInput.style.display = "block";

  } else {

    customInput.style.display = "none";
    customInput.value = "";

  }

}

/* ======================================================
   MATERIALS
====================================================== */

async function loadMaterials() {

  try {

    const res = await fetch(
      "/api/materials",
      {
        credentials: "include"
      }
    );

    const materials =
      await safeJson(res);

    content.innerHTML = `

      <div class="page-header">
        <h1>Materials</h1>
      </div>

      <form
        class="admin-form"
        onsubmit="addMaterial(event)"
        enctype="multipart/form-data"
      >

        <input
          id="matTitle"
          placeholder="Title"
          required
        />

        <div class="subject-field">

          <select
            id="matSubject"
            onchange="handleCustomSubject()"
          >

            <option value="">
              Choose Subject
            </option>

            <option value="All">
              All Subjects
            </option>

            <option value="custom">
              Custom Subject
            </option>

          </select>

          <input
            type="text"
            id="customSubject"
            placeholder="Write Custom Subject"
            style="display:none;"
          />

        </div>

        <input
          id="matUniversity"
          placeholder="University (Optional)"
        />

        <div class="course-field">

          <select
            id="matCourse"
            onchange="handleCustomCourse()"
          >

            <option value="">
              Choose Course
            </option>

            <option value="All">
              All Courses
            </option>

            <option value="custom">
              Custom Course
            </option>

          </select>

          <input
            type="text"
            id="customCourse"
            placeholder="Write Custom Course"
            style="display:none;"
          />

        </div>

        <select
          id="matSystem"
          onchange="updateMaterialOptions()"
        >

          <option value="">
            Choose Semester / Year
          </option>

          <option value="semester">
            Semester
          </option>

          <option value="year">
            Year
          </option>

        </select>

        <select id="matPeriod">

          <option value="">
            Choose Option
          </option>

        </select>

        <select id="matType">

          <option value="notes">
            Notes
          </option>

          <option value="question-paper">
            Question Paper
          </option>

          <option value="syllabus">
            Syllabus
          </option>

        </select>

        <input
          type="file"
          id="matFile"
          required
        />

        <button type="submit">
          Upload
        </button>

      </form>

      <table class="admin-table">

        <thead>

          <tr>
            <th>Title</th>
            <th>Subject</th>
            <th>Year / Semester</th>
            <th>Type</th>
            <th>Actions</th>
          </tr>

        </thead>

        <tbody>

          ${(materials || []).map(m => `

            <tr>

              <td>${m.title}</td>
              <td>${m.subject}</td>
              <td>${m.semester || "-"}</td>
              <td>${m.type}</td>

              <td class="action-btns">

                <button
                  class="delete-btn"
                  onclick="deleteMaterial('${m.id}')"
                >
                  Delete
                </button>

              </td>

            </tr>

          `).join("")}

        </tbody>

      </table>

    `;

  } catch (err) {

    console.error(err);

  }

}

async function addMaterial(e) {

  e.preventDefault();

  const formData = new FormData();

  formData.append(
    "title",
    document.getElementById(
      "matTitle"
    ).value.trim()
  );

  let selectedSubject =
    document.getElementById(
      "matSubject"
    ).value;

  if (selectedSubject === "custom") {

    selectedSubject =
      document.getElementById(
        "customSubject"
      ).value.trim();

  }

  formData.append(
    "subject",
    selectedSubject
  );

  formData.append(
    "university",
    document.getElementById(
      "matUniversity"
    ).value.trim()
  );

  let selectedCourse =
    document.getElementById(
      "matCourse"
    ).value;

  if (selectedCourse === "custom") {

    selectedCourse =
      document.getElementById(
        "customCourse"
      ).value.trim();

  }

  formData.append(
    "course",
    selectedCourse
  );

  const period =
    document.getElementById(
      "matPeriod"
    ).value;

  formData.append(
    "semester",
    period || "All"
  );

  formData.append(
    "type",
    document.getElementById(
      "matType"
    ).value
  );

  const file =
    document.getElementById(
      "matFile"
    ).files[0];

  if (file) {

    formData.append(
      "file",
      file
    );

  }

  const res = await fetch(
    "/api/admin/materials",
    {
      method: "POST",
      credentials: "include",
      body: formData
    }
  );

  const data = await safeJson(res);

  if (!res.ok) {

    return alert(
      data.error || "Upload failed"
    );

  }

  alert("Study material uploaded successfully!");
  e.target.reset();

  await loadMaterials();

}

async function deleteMaterial(id) {

  if (
    !confirm("Delete material?")
  ) return;

  const res = await fetch(
    `/api/admin/materials/${id}`,
    {
      method: "DELETE",
      credentials: "include"
    }
  );

  const data = await safeJson(res);
  if (!res.ok) {
    return alert(data.error || "Unable to delete material");
  }

  await loadMaterials();

}

/* ======================================================
   USERS
====================================================== */

async function loadUsers() {

  try {

    const res = await fetch(
      "/api/users",
      {
        credentials: "include"
      }
    );

    const users =
      await safeJson(res);

    content.innerHTML = `

      <div class="page-header">
        <h1>Users</h1>
      </div>

      <table class="admin-table">

        <thead>

          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
          </tr>

        </thead>

        <tbody>

          ${(users || []).map(u => `

            <tr>

              <td>${u.name}</td>
              <td>${u.email}</td>
              <td>${u.role}</td>

            </tr>

          `).join("")}

        </tbody>

      </table>

    `;

  } catch (err) {

    console.error(err);

  }

}

/* ======================================================
   LOGOUT
====================================================== */

function logout() {

  fetch("/api/logout", {
    method: "POST",
    credentials: "include"
  })

    .then(() => {

      window.location.replace("/index.html");

    });

}

/* ======================================================
   INIT
====================================================== */

checkAdmin();

window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    window.location.reload();
  }
});

setView("dashboard");