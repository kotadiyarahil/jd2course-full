import 'dotenv/config';
import express from 'express';
import http from 'http';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { runPipeline, tutorReply } from './agents.js';
import { users } from './db.js';
import {
  hashPassword, checkPassword, setSession, clearSession, publicUser,
  attachUser, loginLimiter, userFromCookieHeader,
} from './auth.js';
import { CURRENCIES, createCheckout, confirmSession, handleWebhook } from './payments.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set('trust proxy', 1);

app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  try {
    handleWebhook(req.body, req.headers['stripe-signature']);
    res.json({ received: true });
  } catch (e) {
    res.status(400).send('Webhook error: ' + e.message);
  }
});

app.use(express.json({ limit: '1mb' }));
app.use(attachUser);
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Auth Endpoints
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES = ['student', 'intern', 'company'];

app.post('/api/auth/signup', loginLimiter, (req, res) => {
  const { email, password, name, role, orgName } = req.body || {};
  if (!EMAIL_RE.test(email || '')) return res.status(400).json({ error: 'Enter a valid email.' });
  if (!password || password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  if (!name?.trim()) return res.status(400).json({ error: 'Enter your name.' });
  if (!ROLES.includes(role)) return res.status(400).json({ error: 'Choose student, intern or company.' });
  if (role === 'company' && !orgName?.trim()) return res.status(400).json({ error: 'Enter your company name.' });
  if (users.byEmail(email)) return res.status(409).json({ error: 'This email is already registered.' });

  const user = users.create({
    email,
    name: name.trim().slice(0, 80),
    role,
    orgName: role === 'company' ? orgName.trim().slice(0, 120) : null,
    passwordHash: hashPassword(password),
  });
  setSession(res, user.id);
  res.json({ user: publicUser(user) });
});

app.post('/api/auth/login', loginLimiter, (req, res) => {
  const { email, password } = req.body || {};
  const user = users.byEmail(email || '');
  if (!user || !checkPassword(password || '', user.passwordHash)) {
    return res.status(401).json({ error: 'Wrong email or password.' });
  }
  setSession(res, user.id);
  res.json({ user: publicUser(user) });
});

app.post('/api/auth/logout', (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => res.json({ user: publicUser(req.user) }));

// ---------- Pricing + Payments
app.get('/api/pricing', (_req, res) => res.json({ currencies: CURRENCIES }));

app.post('/api/checkout', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
  try {
    res.json({ url: await createCheckout(req.user, req.body?.currency) });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

app.post('/api/checkout/confirm', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
  try {
    const user = await confirmSession(req.user, String(req.body?.sessionId || ''));
    res.json({ user: publicUser(user || users.byId(req.user.id)) });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// ---------- Courses & Dashboard API
const courses = new Map();

app.get('/api/courses', (req, res) => {
  const ownerId = req.user?.id || 'guest';
  const list = Array.from(courses.values())
    .filter((c) => c.ownerId === ownerId)
    .map((c) => ({
      id: c.id,
      status: c.status,
      createdAt: c.createdAt,
      title: c.course?.courseTitle || 'Generating Course...',
      role: c.course?.analysis?.title || 'Target Role',
      level: c.course?.analysis?.level || 'mid',
      moduleCount: c.course?.modules?.length || 0,
      completedModules: c.completedModules || [],
      quizScore: c.quizScore || 0,
    }))
    .reverse();
  res.json({ courses: list });
});

app.post('/api/courses', (req, res) => {
  const jd = (req.body?.jobDescription || '').trim();
  if (jd.length < 40) return res.status(400).json({ error: 'Paste a longer job description (at least 40 chars).' });
  const hasKey = Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.ANTHROPIC_API_KEY);
  if (!hasKey) return res.status(500).json({ error: 'Set GEMINI_API_KEY in .env' });

  const id = crypto.randomBytes(4).toString('hex');
  const ownerId = req.user?.id || 'guest';
  const job = {
    id,
    ownerId,
    createdAt: new Date().toISOString(),
    status: 'running',
    steps: [],
    course: null,
    error: null,
    completedModules: [],
    quizScore: 0,
  };
  courses.set(id, job);

  runPipeline(jd, (m) => job.steps.push(m))
    .then((course) => {
      job.course = course;
      job.status = 'done';
    })
    .catch((e) => {
      job.error = e.message;
      job.status = 'error';
    });

  res.json({ id });
});

app.get('/api/courses/:id', (req, res) => {
  const job = courses.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Course not found' });
  res.json(job);
});

app.post('/api/courses/:id/progress', (req, res) => {
  const job = courses.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Course not found' });
  const { moduleIndex, quizScore } = req.body || {};
  if (typeof moduleIndex === 'number' && !job.completedModules.includes(moduleIndex)) {
    job.completedModules.push(moduleIndex);
  }
  if (typeof quizScore === 'number') {
    job.quizScore = Math.max(job.quizScore, quizScore);
  }
  res.json({ ok: true, completedModules: job.completedModules, quizScore: job.quizScore });
});

// ---------- Live Room WebSocket
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const rooms = new Map();

wss.on('connection', (ws, req) => {
  const me = userFromCookieHeader(req.headers.cookie);
  const url = new URL(req.url, 'http://x');
  const room = url.searchParams.get('room') || 'lobby';
  const courseId = url.searchParams.get('course');
  const displayName = me?.name || url.searchParams.get('name') || 'Student';

  if (!rooms.has(room)) rooms.set(room, new Set());
  rooms.get(room).add(ws);

  const broadcast = (obj) =>
    rooms.get(room).forEach((c) => c.readyState === 1 && c.send(JSON.stringify(obj)));

  broadcast({ type: 'system', text: `${displayName} joined (${rooms.get(room).size} online)` });

  ws.on('message', async (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const text = String(msg.text || '').slice(0, 1000);
    if (!text) return;
    const sender = me?.name || String(msg.name || displayName).slice(0, 30);
    broadcast({ type: 'chat', name: sender, text });

    if (/^@ai\b/i.test(text)) {
      try {
        const answer = await tutorReply(courses.get(courseId)?.course, text.replace(/^@ai\s*/i, ''));
        broadcast({ type: 'chat', name: 'AI Tutor', text: answer });
      } catch (e) {
        broadcast({ type: 'system', text: 'AI tutor error: ' + e.message });
      }
    }
  });

  ws.on('close', () => {
    rooms.get(room)?.delete(ws);
    broadcast({ type: 'system', text: `${displayName} left` });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`JD2Course Dashboard running on http://localhost:${PORT}`));
