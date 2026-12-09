import restify from 'restify';
import { randomUUID } from 'node:crypto';
import { mkdir, appendFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------- Налаштування ----------
const HOST = '0.0.0.0'; // приймати з'єднання з усіх мережевих інтерфейсів (доступ із локальної мережі)
const PORT = 3000;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public'); // абсолютний шлях до статичних файлів
const DATA_DIR = path.join(__dirname, 'data'); // поза public/ — файл недоступний з браузера
const DATA_FILE = path.join(DATA_DIR, 'feedback.jsonl');

// Варіант 14: обов'язкове поле topic з трьох дозволених значень (як у <select>)
const ALLOWED_TOPICS = ['job', 'collaboration', 'question'];

const server = restify.createServer({ name: 'lab6-server' });

// ---------- Читання JSON з тіла запиту (ліміт ~10 КБ) ----------
server.use(
  restify.plugins.bodyParser({
    maxBodySize: 10 * 1024,
    mapParams: false, // не змішувати тіло запиту з req.params
  })
);

// ---------- Валідація ----------
function validate(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return 'Request body must be a JSON object.';
  }

  const { name, email, subject, message, topic } = body;

  for (const [key, value] of Object.entries({ name, email, subject, message, topic })) {
    if (typeof value !== 'string') return `Field "${key}" must be a string.`;
  }

  const clean = {
    name: name.trim(),
    email: email.trim(),
    subject: subject.trim(),
    message: message.trim(),
    topic: topic.trim(),
  };

  if (!clean.name) return 'Name is required.';
  if (!clean.email) return 'Email is required.';
  if (!clean.subject) return 'Subject is required.';
  if (!clean.message) return 'Message is required.';
  if (!clean.topic) return 'Topic is required.';

  if (clean.name.length > 100) return 'Name is too long (max 100 characters).';
  if (clean.email.length > 254) return 'Email is too long (max 254 characters).';
  if (clean.subject.length > 150) return 'Subject is too long (max 150 characters).';
  if (clean.message.length > 2000) return 'Message is too long (max 2000 characters).';

  // Простий базовий формат e-mail: щось@щось.щось без пробілів
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) {
    return 'A valid email address is required.';
  }

  if (!ALLOWED_TOPICS.includes(clean.topic)) {
    return `Topic must be one of: ${ALLOWED_TOPICS.join(', ')}.`;
  }

  return clean; // успіх: повертаємо очищені дані (об'єкт)
}

// ---------- POST /api/contact ----------
server.post('/api/contact', async (req, res) => {
  const result = validate(req.body);

  if (typeof result === 'string') {
    res.send(400, { ok: false, error: result });
    return;
  }

  // id та createdAt створює ТІЛЬКИ сервер — значенням із браузера не довіряємо
  const record = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    name: result.name,
    email: result.email,
    subject: result.subject,
    message: result.message,
    topic: result.topic,
  };

  try {
    await mkdir(DATA_DIR, { recursive: true });
    await appendFile(DATA_FILE, JSON.stringify(record) + '\n', 'utf8');
    res.send(201, { ok: true, message: 'Feedback saved locally.', id: record.id });
  } catch (err) {
    console.error('Failed to save feedback:', err); // технічні деталі — лише в журнал сервера
    res.send(500, { ok: false, error: 'Internal server error.' });
  }
});

// ---------- Статичний сайт із public/ ----------
// Має бути ОСТАННІМ, щоб не перекривати /api/*
server.get(
  '/*',
  restify.plugins.serveStaticFiles(PUBLIC_DIR, { index: 'index.html' })
);

server.listen(PORT, HOST, () => {
  console.log(`Server running at http://localhost:${PORT} (listening on ${HOST}:${PORT})`);
});
