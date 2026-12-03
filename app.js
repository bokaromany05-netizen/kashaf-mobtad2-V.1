// =========================================================
// 1. إعدادات الربط مع Supabase والباسوردات
// =========================================================
const SUPABASE_URL = "https://aqjnziohauffabqwnlyl.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_7t_Ed8FIKYYVMtcg8WIqQQ_8XMMc7n3";

// الباسوردات اللي إنت بتحددها للقائد وللشخص العادي
const LEADER_PASSWORD = "950";
const SCOUT_PASSWORD = "456";

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const SESSION_STORAGE_KEY = "kashaf_mobtade_session_v1";

// عناصر الواجهة
const authScreen = document.getElementById("auth-screen");
const appScreen = document.getElementById("app-screen");
const loginTypeRadios = document.querySelectorAll('input[name="loginType"]');
const scoutPassBox = document.getElementById("scout-pass-box");
const leaderPassBox = document.getElementById("leader-pass-box");
const scoutPassInput = document.getElementById("scout-pass-input");
const leaderPassInput = document.getElementById("leader-pass-input");
const memberNameInput = document.getElementById("member-name-input");
const pinLoginForm = document.getElementById("pin-login-form");
const logoutBtn = document.getElementById("logout-btn");

const userNameEl = document.getElementById("user-name");
const userRoleBadge = document.getElementById("user-role-badge");
const userCodeBadge = document.getElementById("user-code-badge");
const leaderPanel = document.getElementById("leader-panel");

const addLessonForm = document.getElementById("add-lesson-form");
const lessonsGrid = document.getElementById("lessons-grid");
const searchInput = document.getElementById("search-input");
const filterCategory = document.getElementById("filter-category");

const CATEGORY_ICONS = {
  "روحي": "🙏",
  "ثقافي": "📚",
  "كشفي": "⚜️",
  "اجتماعي": "🤝",
  "فني ومهارات": "🎨"
};

let currentUser = null;
let allLessons = [];

// التبديل بين خانة الشخص العادي وخانة القائد
loginTypeRadios.forEach(radio => {
  radio.addEventListener("change", (e) => {
    if (e.target.value === "leader") {
      leaderPassBox.classList.remove("hidden");
      scoutPassBox.classList.add("hidden");
      leaderPassInput.required = true;
      scoutPassInput.required = false;
    } else {
      scoutPassBox.classList.remove("hidden");
      leaderPassBox.classList.add("hidden");
      scoutPassInput.required = true;
      leaderPassInput.required = false;
    }
  });
});

function generateUniqueCode(role) {
  const prefix = role === "leader" ? "LDR" : "SCT";
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${randomNum}`;
}

// الدخول بالباسورد وحفظ الجلسة في المتصفح
pinLoginForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const selectedType = document.querySelector('input[name="loginType"]:checked').value;
  const fullName = memberNameInput.value.trim();

  if (!fullName) {
    alert("اكتب اسمك الأول يا بطل!");
    return;
  }

  if (selectedType === "leader") {
    if (leaderPassInput.value !== LEADER_PASSWORD) {
      alert("❌ باسورد القادة غير صحيح!");
      return;
    }
  } else {
    if (scoutPassInput.value !== SCOUT_PASSWORD) {
      alert("❌ باسورد الأشخاص العاديين غير صحيح!");
      return;
    }
  }

  const userSession = {
    name: fullName,
    role: selectedType,
    code: generateUniqueCode(selectedType)
  };

  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(userSession));
  await enterApp(userSession);
});

async function checkSavedSession() {
  const raw = localStorage.getItem(SESSION_STORAGE_KEY);
  if (!raw) {
    authScreen.classList.remove("hidden");
    appScreen.classList.add("hidden");
    return;
  }

  try {
    const savedUser = JSON.parse(raw);
    if (savedUser && savedUser.name && savedUser.role && savedUser.code) {
      await enterApp(savedUser);
    } else {
      authScreen.classList.remove("hidden");
      appScreen.classList.add("hidden");
    }
  } catch {
    authScreen.classList.remove("hidden");
    appScreen.classList.add("hidden");
  }
}

async function enterApp(user) {
  currentUser = user;
  userNameEl.textContent = user.name;
  userCodeBadge.textContent = user.code;

  if (user.role === "leader") {
    userRoleBadge.textContent = "🎖️ قائد";
    userRoleBadge.classList.add("leader");
    leaderPanel.classList.remove("hidden");
  } else {
    userRoleBadge.textContent = "🏕️ كشاف مبتدئ";
    userRoleBadge.classList.remove("leader");
    leaderPanel.classList.add("hidden");
  }

  authScreen.classList.add("hidden");
  appScreen.classList.remove("hidden");

  await fetchLessons();
  subscribeToRealtimeLessons();
}

logoutBtn.addEventListener("click", () => {
  localStorage.removeItem(SESSION_STORAGE_KEY);
  window.location.reload();
});

// =========================================================
// إضافة وعرض وحذف الدروس من قاعدة بيانات Supabase
// =========================================================
addLessonForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser || currentUser.role !== "leader") return;

  const title = document.getElementById("lesson-title").value.trim();
  const category = document.getElementById("lesson-category").value;
  const content = document.getElementById("lesson-content").value.trim();

  const { error } = await supabaseClient.from("lessons").insert([{
    title,
    category,
    content,
    author_name: currentUser.name,
    author_code: currentUser.code
  }]);

  if (error) {
    alert("حصل خطأ في النشر: " + error.message);
  } else {
    addLessonForm.reset();
    await fetchLessons();
  }
});

async function fetchLessons() {
  const { data, error } = await supabaseClient
    .from("lessons")
    .select("*")
    .order("created_at", { ascending: false });

  if (!error && data) {
    allLessons = data;
    renderLessons();
  }
}

function subscribeToRealtimeLessons() {
  supabaseClient
    .channel("public:lessons")
    .on("postgres_changes", { event: "*", schema: "public", table: "lessons" }, () => {
      fetchLessons();
    })
    .subscribe();
}

function renderLessons() {
  const query = searchInput.value.toLowerCase();
  const selectedCat = filterCategory.value;

  const filtered = allLessons.filter(lesson => {
    const matchesSearch = lesson.title.toLowerCase().includes(query) || lesson.content.toLowerCase().includes(query);
    const matchesCat = selectedCat === "all" || lesson.category === selectedCat;
    return matchesSearch && matchesCat;
  });

  if (filtered.length === 0) {
    lessonsGrid.innerHTML = `<p style="color: var(--text-muted); grid-column: 1/-1; text-align: center; padding: 40px;">لا توجد دروس مضافة في هذا المجال حالياً ⚜️</p>`;
    return;
  }

  lessonsGrid.innerHTML = filtered.map(lesson => {
    const icon = CATEGORY_ICONS[lesson.category] || "⚜️";
    return `
      <article class="lesson-card">
        <div>
          <div class="lesson-header">
            <span class="lesson-cat" data-cat="${lesson.category}">${icon} ${lesson.category}</span>
            ${currentUser?.role === "leader" ? `<button class="btn-delete" onclick="deleteLesson(${lesson.id})">حذف 🗑️</button>` : ""}
          </div>
          <h4>${lesson.title}</h4>
          <div class="lesson-body">${lesson.content}</div>
        </div>
        <div class="lesson-footer">
          <span>بواسطة: <strong>${lesson.author_name || "قائد"}</strong> (${lesson.author_code || ""})</span>
          <span>${new Date(lesson.created_at).toLocaleDateString("ar-EG")}</span>
        </div>
      </article>
    `;
  }).join("");
}

window.deleteLesson = async (id) => {
  if (!confirm("متأكد إنك عايز تمسح الدرس ده من الدليل؟")) return;
  await supabaseClient.from("lessons").delete().eq("id", id);
  await fetchLessons();
};

searchInput.addEventListener("input", renderLessons);
filterCategory.addEventListener("change", renderLessons);

checkSavedSession();