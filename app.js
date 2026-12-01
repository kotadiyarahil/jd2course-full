const $ = (s) => document.querySelector(s);
let COURSE = null;
let COURSE_ID = null;
let COMPLETED_MODULES = [];
let CURRENT_USER = null;
let isSignupMode = false;

const TAB_TITLES = {
  dashboard: ['Learning Dashboard', 'Track your AI-generated career paths, skills, and progress.'],
  create: ['Create New Course', 'Paste any job description to build a custom curriculum with AI agents.'],
  course: ['Active Course Syllabus', 'Study modules, complete hands-on labs, and pass knowledge quizzes.'],
  video: ['AI Video Lesson Studio', 'Watch narrated slide decks generated for every module.'],
  live: ['Live Classroom & AI Tutor', 'Collaborate via HD video and ask @ai questions in real time.'],
};

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

window.showTab = function(name) {
  document.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('active', x.dataset.tab === name));
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x.id === name));
  const [title, sub] = TAB_TITLES[name] || ['JD2Course', ''];
  $('#pageTitle').textContent = title;
  $('#pageSubtitle').textContent = sub;
  if (name === 'dashboard') loadDashboard();
};

document.querySelectorAll('#tabs button').forEach((b) =>
  b.addEventListener('click', () => showTab(b.dataset.tab))
);

async function init() {
  const me = await (await fetch('/api/me')).json();
  updateUserUI(me.user);
  loadDashboard();
}

function updateUserUI(user) {
  CURRENT_USER = user;
  if (user) {
    $('#userName').textContent = user.name;
    $('#userRole').textContent = user.orgName ? `${user.role} · ${user.orgName}` : user.role.toUpperCase();
    $('#userAvatar').textContent = user.name[0].toUpperCase();
    $('#name').value = user.name;
    $('#logoutSection').classList.remove('hidden');
  } else {
    $('#userName').textContent = 'Guest Learner';
    $('#userRole').textContent = 'Free Workspace';
    $('#userAvatar').textContent = 'G';
    $('#logoutSection').classList.add('hidden');
  }
}

$('#authToggleBtn').addEventListener('click', () => $('#authModal').classList.remove('hidden'));
$('#closeModal').addEventListener('click', () => $('#authModal').classList.add('hidden'));

$('#switchAuthMode').addEventListener('click', (e) => {
  e.preventDefault();
  isSignupMode = !isSignupMode;
  $('#authModalTitle').textContent = isSignupMode ? 'Create Account' : 'Sign In to JD2Course';
  $('#authSubmitBtn').textContent = isSignupMode ? 'Create Account' : 'Sign In';
  $('#switchAuthMode').textContent = isSignupMode ? 'Already have an account? Sign in' : 'Need an account? Sign up';
  $('#signupFields').classList.toggle('hidden', !isSignupMode);
});

$('#authRole').addEventListener('change', (e) => {
  $('#orgWrap').classList.toggle('hidden', e.target.value !== 'company');
});

$('#authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const endpoint = isSignupMode ? '/api/auth/signup' : '/api/auth/login';
  const payload = {
    email: $('#authEmail').value,
    password: $('#authPass').value,
    name: $('#authName').value,
    role: $('#authRole').value,
    orgName: $('#authOrg').value,
  };
  const r = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await r.json();
  if (!r.ok) return alert(data.error);
  updateUserUI(data.user);
  $('#authModal').classList.add('hidden');
  loadDashboard();
});

$('#logoutBtn').addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST' });
  updateUserUI(null);
  $('#authModal').classList.add('hidden');
  loadDashboard();
});

window.loadDashboard = async function() {
  const res = await fetch('/api/courses');
  const { courses } = await res.json();

  $('#kpiCourses').textContent = courses.length;
  const totalCompleted = courses.reduce((sum, c) => sum + (c.completedModules?.length || 0), 0);
  $('#kpiModules').textContent = totalCompleted;

  if (!courses.length) {
    $('#courseList').innerHTML = `<p class="muted">No courses yet. Click <b>+ Create Course from JD</b> to generate your first curriculum.</p>`;
    return;
  }

  $('#courseList').innerHTML = courses.map((c) => `
    <div class="course-item">
      <div>
        <h4>${esc(c.title)}</h4>
        <p>${esc(c.role)} · ${esc(c.level.toUpperCase())} · ${c.moduleCount} Modules</p>
      </div>
      <div>
        <span class="progress-pill">${c.completedModules.length}/${c.moduleCount} Done</span>
        <button class="primary" onclick="openCourse('${c.id}')">Open</button>
      </div>
    </div>
  `).join('');
};

window.openCourse = async function(id) {
  const job = await (await fetch('/api/courses/' + id)).json();
  if (!job.course) return alert('Course is still generating or encountered an error.');
  COURSE_ID = job.id;
  COURSE = job.course;
  COMPLETED_MODULES = job.completedModules || [];
  updateSkillMatrix();
  renderCourse();
  renderVideos();
  showTab('course');
};

function updateSkillMatrix() {
  if (!COURSE?.analysis) return;
  const a = COURSE.analysis;
  const must = a.mustHaveSkills || [];
  const nice = a.niceToHaveSkills || [];
  $('#kpiSkills').textContent = must.length + nice.length;
  $('#dashboardSkills').innerHTML = `
    ${must.map((s) => `<span class="tag">${esc(s)}</span>`).join('')}
    ${nice.map((s) => `<span class="tag nice">${esc(s)}</span>`).join('')}
  `;
}

$('#sampleJd').addEventListener('click', () => {
  $('#jd').value = `Senior Full-Stack Engineer (Node.js & React)
We are looking for a Senior Full-Stack Engineer to build scalable AI-powered web applications.
Requirements:
- 4+ years experience with JavaScript/TypeScript, Node.js, Express, and React
- Strong knowledge of REST APIs, WebSockets, and relational databases (PostgreSQL)
- Experience integrating LLM APIs (Gemini / OpenAI) and prompt engineering
- Familiarity with Docker, CI/CD pipelines, and cloud deployment (Render/AWS)
- Strong communication skills and ability to mentor junior developers.`;
});

$('#go').addEventListener('click', async () => {
  const jobDescription = $('#jd').value;
  $('#go').disabled = true;
  $('#log').innerHTML = '';
  const r = await fetch('/api/courses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobDescription }),
  });
  const data = await r.json();
  if (!r.ok) {
    alert(data.error);
    $('#go').disabled = false;
    return;
  }
  COURSE_ID = data.id;
  poll();
});

async function poll() {
  const job = await (await fetch('/api/courses/' + COURSE_ID)).json();
  $('#log').innerHTML = job.steps.map((s) => `<li>✔ ${esc(s)}</li>`).join('');
  if (job.status === 'running') return setTimeout(poll, 1500);
  $('#go').disabled = false;
  if (job.status === 'error') return alert('Error: ' + job.error);
  COURSE = job.course;
  COMPLETED_MODULES = job.completedModules || [];
  updateSkillMatrix();
  renderCourse();
  renderVideos();
  showTab('course');
}

function renderCourse() {
  const c = COURSE;
  const a = c.analysis || {};
  $('#course').innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2>${esc(c.courseTitle)}</h2>
          <p class="muted">${esc(c.summary)}</p>
        </div>
        <span class="badge">${c.weeks || 6} Weeks Track</span>
      </div>
      <div>
        <b>Target Role:</b> ${esc(a.title)} (${esc(a.level)})<br><br>
        ${(a.mustHaveSkills || []).map((s) => `<span class="tag">${esc(s)}</span>`).join('')}
        ${(a.niceToHaveSkills || []).map((s) => `<span class="tag nice">${esc(s)}</span>`).join('')}
      </div>
    </div>

    ${c.modules.map((m, i) => {
      const done = COMPLETED_MODULES.includes(i);
      return `
      <div class="card">
        <div class="card-header">
          <h3>Module ${i + 1}: ${esc(m.title)}</h3>
          <button class="${done ? 'btn-sm' : 'primary'}" onclick="markModuleDone(${i})">
            ${done ? '✔ Completed' : 'Mark Complete'}
          </button>
        </div>
        <p>${esc(m.goal)}</p>
        <ul>${m.topics.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        <p><b>🛠 Hands-on Lab:</b> ${esc(m.handsOn)}</p>
        <p><b>📖 Free Resources:</b><br>
          ${(m.resources || []).map((r) => `
            <a target="_blank" rel="noopener" href="${r.youtube}">▶ ${esc(r.label)} (YouTube)</a> ·
            <a target="_blank" rel="noopener" href="${r.docs}">📄 Docs & Guides</a>
          `).join('<br>')}
        </p>
        <div class="quiz">
          ${(m.quiz || []).map((q, qi) => `
            <p><b>Quiz: ${esc(q.q)}</b></p>
            ${q.options.map((o, oi) => `<button data-m="${i}" data-q="${qi}" data-o="${oi}">${esc(o)}</button>`).join('')}
          `).join('')}
        </div>
      </div>`;
    }).join('')}

    <div class="card">
      <h3>🏁 Capstone Project: ${esc(c.capstone?.title)}</h3>
      <p>${esc(c.capstone?.description)}</p>
      <ul>${(c.capstone?.deliverables || []).map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
    </div>

    <div class="card">
      <h3>💼 Interview Preparation</h3>
      <ul>${(c.interviewPrep || []).map((q) => `<li>${esc(q)}</li>`).join('')}</ul>
    </div>
  `;
}

window.markModuleDone = async function(moduleIndex) {
  if (!COURSE_ID) return;
  const r = await fetch(`/api/courses/${COURSE_ID}/progress`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ moduleIndex }),
  });
  const data = await r.json();
  if (data.ok) {
    COMPLETED_MODULES = data.completedModules;
    renderCourse();
  }
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('.quiz button');
  if (!b) return;
  const q = COURSE.modules[b.dataset.m].quiz[b.dataset.q];
  const ok = Number(b.dataset.o) === q.answerIndex;
  b.classList.add(ok ? 'right' : 'wrong');
});

let playing = false;
function renderVideos() {
  $('#video').innerHTML = `
    <div id="stage" class="card" style="display:none">
      <div class="player" id="screen"></div>
      <div class="bar"><div id="prog"></div></div>
      <button class="primary" id="stop">■ Stop Presentation</button>
    </div>
    ${COURSE.modules.map((m, i) => `
      <div class="card card-header">
        <div>
          <h3>Module ${i + 1}: ${esc(m.title)}</h3>
          <p class="muted">${(m.video || []).length} Narrated AI Slides</p>
        </div>
        <button class="primary" data-play="${i}">▶ Play AI Video Lesson</button>
      </div>
    `).join('')}
  `;
}

document.addEventListener('click', (e) => {
  if (e.target.dataset?.play !== undefined) playVideo(Number(e.target.dataset.play));
  if (e.target.id === 'stop') {
    playing = false;
    speechSynthesis.cancel();
  }
});

async function playVideo(i) {
  const slides = COURSE.modules[i].video || [];
  $('#stage').style.display = 'block';
  $('#stage').scrollIntoView({ behavior: 'smooth' });
  playing = true;
  for (let s = 0; s < slides.length && playing; s++) {
    const sl = slides[s];
    $('#screen').innerHTML = `
      <h2>${esc(sl.title)}</h2>
      <ul>${(sl.bullets || []).map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
    `;
    $('#prog').style.width = (((s + 1) / slides.length) * 100) + '%';
    await speak(sl.narration);
  }
  playing = false;
}

function speak(text) {
  return new Promise((res) => {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.onend = u.onerror = res;
    speechSynthesis.speak(u);
  });
}

let ws;
$('#joinVideo').addEventListener('click', () => {
  const room = 'jd2course-' + (COURSE_ID || 'lobby');
  $('#jitsi').innerHTML = `<iframe src="https://meet.jit.si/${room}" allow="camera; microphone; fullscreen; display-capture" style="width:100%;height:100%;border:0"></iframe>`;
  if (!ws || ws.readyState > 1) {
    const userName = encodeURIComponent($('#name').value || 'Student');
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?room=${room}&course=${COURSE_ID || ''}&name=${userName}`);
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      const p = document.createElement('p');
      if (m.type === 'system') {
        p.className = 'sys';
        p.textContent = m.text;
      } else {
        if (m.name === 'AI Tutor') p.className = 'ai';
        p.innerHTML = `<b>${esc(m.name)}:</b> ${esc(m.text)}`;
      }
      $('#chat').appendChild(p);
      $('#chat').scrollTop = 1e9;
    };
  }
});

$('#chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!ws || ws.readyState !== 1) return alert('Click "Join Video Room" first to connect chat.');
  const msg = $('#msg').value.trim();
  if (!msg) return;
  ws.send(JSON.stringify({ name: $('#name').value, text: msg }));
  $('#msg').value = '';
});

init();
