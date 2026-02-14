/**
 * ============================================================
 * 🔥 StreamFire Web Panel v3.0
 * Base: server_final.txt (100% work logic)
 * Tambahan: Login/Register per-user, Video TTL 1 jam
 * Compatible: GitHub Codespace, localhost, VPS
 * ============================================================
 */
require('dotenv').config();
const express  = require('express');
const multer   = require('multer');
const fs       = require('fs');
const path     = require('path');
const crypto   = require('crypto');
const { spawn, execSync } = require('child_process');

const app  = express();
const PORT = process.env.PORT || 7575;

// ─── DIRS ─────────────────────────────────────────────────────
const DATA_DIR   = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const UD_DIR     = path.join(__dirname, 'userdata');
const PUB_DIR    = path.join(__dirname, 'public');

[DATA_DIR, UD_DIR, PUB_DIR].forEach(d => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

// Per-user dir helpers
function uDir(uid)     { return path.join(UD_DIR, uid); }
function uVidsDir(uid) { return path.join(UD_DIR, uid, 'videos'); }
function uStFile(uid)  { return path.join(UD_DIR, uid, 'streams.json'); }
function uKyFile(uid)  { return path.join(UD_DIR, uid, 'keys.json'); }

function mkUserDirs(uid) {
  const dirs = [uDir(uid), uVidsDir(uid)];
  dirs.forEach(d => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });
}

// ─── HELPERS ──────────────────────────────────────────────────
function loadJSON(f, def) {
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); }
  catch { return def; }
}
function saveJSON(f, d) { fs.writeFileSync(f, JSON.stringify(d, null, 2)); }

// Per-user streams & keys — sama persis seperti referensi txt tapi scope per user
function getStreams(uid) { return loadJSON(uStFile(uid), {}); }
function saveStreams(uid, d) { mkUserDirs(uid); saveJSON(uStFile(uid), d); }
function getKeys(uid)    { return loadJSON(uKyFile(uid), {}); }
function saveKeys(uid, d){ mkUserDirs(uid); saveJSON(uKyFile(uid), d); }
function getVideos(uid) {
  const d = uVidsDir(uid);
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter(f => /\.(mp4|mkv|avi|mov|flv|ts)$/i.test(f)).sort();
}

// ─── AUTH ─────────────────────────────────────────────────────
function hashPw(pw) {
  return crypto.createHash('sha256').update(pw + 'SFPANEL2025').digest('hex');
}
let users = loadJSON(USERS_FILE, {});
function saveUsers() { saveJSON(USERS_FILE, users); }

// Session token (in-memory, 7 hari)
const sessions = {};
function newSession(uid) {
  const tok = crypto.randomBytes(32).toString('hex');
  sessions[tok] = { uid, exp: Date.now() + 7 * 86400000 };
  return tok;
}
function checkSession(tok) {
  if (!tok || !sessions[tok]) return null;
  if (Date.now() > sessions[tok].exp) { delete sessions[tok]; return null; }
  return sessions[tok].uid;
}
function dropSession(tok) { delete sessions[tok]; }

// ─── PLATFORM RTMP ────────────────────────────────────────────
// SAMA PERSIS dengan referensi txt — tidak diubah
const PLATFORMS = {
  youtube:   { label: 'YouTube',    emoji: '▶️',  rtmp: 'rtmp://a.rtmp.youtube.com/live2/' },
  tiktok:    { label: 'TikTok',     emoji: '🎵',  rtmp: 'rtmp://push.tiktok.com/live/' },
  shopee:    { label: 'Shopee',     emoji: '🛒',  rtmp: 'rtmp://rtmp-push.shopee.co.id/live/' },
  facebook:  { label: 'Facebook',   emoji: '📘',  rtmp: 'rtmps://live-api-s.facebook.com:443/rtmp/' },
  instagram: { label: 'Instagram',  emoji: '📷',  rtmp: 'rtmps://edgetee-upload-sin1-1.xx.fbcdn.net:443/rtmp/' },
  twitch:    { label: 'Twitch',     emoji: '💜',  rtmp: 'rtmp://live.twitch.tv/app/' },
  custom:    { label: 'Custom RTMP',emoji: '🔗',  rtmp: '' },
};

// ─── QUALITY ──────────────────────────────────────────────────
// SAMA PERSIS dengan referensi txt
const QUALITY = {
  '360p':    { w: 640,  h: 360,  vb: '800k',  ab: '96k',  fps: 30, bufsize: '1600k' },
  '480p':    { w: 854,  h: 480,  vb: '1500k', ab: '128k', fps: 30, bufsize: '3000k' },
  '720p30':  { w: 1280, h: 720,  vb: '2500k', ab: '128k', fps: 30, bufsize: '5000k' },
  '720p60':  { w: 1280, h: 720,  vb: '4000k', ab: '128k', fps: 60, bufsize: '8000k' },
  '1080p30': { w: 1920, h: 1080, vb: '4500k', ab: '192k', fps: 30, bufsize: '9000k' },
  '1080p60': { w: 1920, h: 1080, vb: '6000k', ab: '192k', fps: 60, bufsize: '12000k' },
};

// ─── VIDEO TTL (1 jam per user) ────────────────────────────────
const TTL_MS = 60 * 60 * 1000;
const videoTTL = {};  // key: "uid::filename"

function ttlSet(uid, filename) {
  videoTTL[`${uid}::${filename}`] = { uid, filename, deleteAt: Date.now() + TTL_MS, paused: false };
}
function ttlPause(uid, filename) {
  const e = videoTTL[`${uid}::${filename}`];
  if (e) e.paused = true;
}
function ttlResume(uid, filename) {
  const e = videoTTL[`${uid}::${filename}`];
  if (e) { e.paused = false; e.deleteAt = Date.now() + TTL_MS; }
}
function ttlRemove(uid, filename) {
  delete videoTTL[`${uid}::${filename}`];
}

// Background TTL checker setiap 60 detik
setInterval(() => {
  const now = Date.now();
  for (const [key, e] of Object.entries(videoTTL)) {
    if (e.paused || now < e.deleteAt) continue;
    // Hapus file
    const fp = path.join(uVidsDir(e.uid), e.filename);
    try { if (fs.existsSync(fp)) fs.unlinkSync(fp); } catch {}
    // Kosongkan referensi di streams user
    const st = getStreams(e.uid);
    let changed = false;
    for (const s of Object.values(st)) {
      if (s.file === e.filename && s.status !== 'live') { s.file = null; changed = true; }
    }
    if (changed) saveStreams(e.uid, st);
    delete videoTTL[key];
    console.log(`[TTL] Auto-deleted: ${e.uid}/${e.filename}`);
  }
}, 60000);

// ─── FFMPEG ───────────────────────────────────────────────────
// SAMA PERSIS logicnya dengan referensi txt — hanya ditambah uid scope
const activeFFmpeg = {}; // key: "uid::streamId"

function startFFmpeg(uid, streamId) {
  const streams = getStreams(uid);
  const s = streams[streamId];
  if (!s || !s.file || !s.rtmpUrl) return { ok: false, msg: 'Data stream tidak lengkap' };

  const videoPath = path.join(uVidsDir(uid), s.file);
  if (!fs.existsSync(videoPath)) return { ok: false, msg: `File tidak ditemukan: ${s.file}` };

  const fkey = `${uid}::${streamId}`;
  if (activeFFmpeg[fkey]) {
    try { activeFFmpeg[fkey].kill('SIGKILL'); } catch {}
    delete activeFFmpeg[fkey];
  }

  // Pause TTL saat video sedang live
  ttlPause(uid, s.file);

  const q = QUALITY[s.quality || '720p30'];
  const args = [
    '-re', '-stream_loop', '-1', '-i', videoPath,
    '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency',
    '-vf', `scale=${q.w}:${q.h}`,
    '-b:v', q.vb, '-maxrate', q.vb, '-bufsize', q.bufsize,
    '-r', String(q.fps), '-g', String(q.fps * 2),
    '-c:a', 'aac', '-ar', '44100', '-b:a', q.ab,
    '-f', 'flv', '-threads', '0', '-rtmp_buffer', '100',
    s.rtmpUrl,
  ];

  const proc = spawn('ffmpeg', args, {
    detached: false,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, MALLOC_ARENA_MAX: '0' },
  });

  // Update status
  const cur = getStreams(uid);
  cur[streamId].pid       = proc.pid;
  cur[streamId].status    = 'live';
  cur[streamId].startedAt = new Date().toISOString();
  cur[streamId].log       = [];
  saveStreams(uid, cur);
  activeFFmpeg[fkey] = proc;

  proc.stderr.on('data', data => {
    const line = data.toString().trim();
    const c = getStreams(uid);
    if (c[streamId]) {
      const logs = c[streamId].log || [];
      logs.push(line);
      if (logs.length > 50) logs.shift();
      c[streamId].log = logs;
      saveStreams(uid, c);
    }
  });

  proc.on('exit', () => {
    const c = getStreams(uid);
    if (c[streamId]) {
      // Resume TTL 1 jam setelah live berhenti
      if (c[streamId].file) ttlResume(uid, c[streamId].file);
      c[streamId].status    = 'stopped';
      c[streamId].pid       = null;
      c[streamId].stoppedAt = new Date().toISOString();
      saveStreams(uid, c);
    }
    delete activeFFmpeg[fkey];
  });

  return { ok: true, pid: proc.pid };
}

function stopFFmpeg(uid, streamId) {
  const fkey = `${uid}::${streamId}`;
  if (activeFFmpeg[fkey]) {
    try { activeFFmpeg[fkey].kill('SIGKILL'); } catch {}
    delete activeFFmpeg[fkey];
  }
  const streams = getStreams(uid);
  if (streams[streamId]) {
    // Resume TTL setelah stop
    if (streams[streamId].file) ttlResume(uid, streams[streamId].file);
    streams[streamId].status    = 'stopped';
    streams[streamId].pid       = null;
    streams[streamId].stoppedAt = new Date().toISOString();
    saveStreams(uid, streams);
  }
  return { ok: true };
}

// ─── MULTER (upload video per-user) ───────────────────────────
// Sama dengan referensi txt — hanya destination per-user folder
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // uid sudah di-set oleh auth middleware sebelum multer dipanggil
    const uid = req._uid;
    if (!uid) return cb(new Error('Tidak terautentikasi'));
    mkUserDirs(uid);
    cb(null, uVidsDir(uid));
  },
  filename: (req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._\-]/g, '_');
    cb(null, safe);
  },
});
const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (/\.(mp4|mkv|avi|mov|flv|ts)$/i.test(file.originalname)) cb(null, true);
    else cb(new Error('Format tidak didukung. Gunakan MP4/MKV/AVI/MOV.'));
  },
});

// ─── MIDDLEWARE ────────────────────────────────────────────────
// CORS — wajib untuk GitHub Codespace
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,x-auth-token');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Auth injector — inject req._uid dari token SEBELUM semua routes
// (termasuk sebelum multer sehingga destination bisa baca req._uid)
app.use((req, res, next) => {
  const tok = (req.headers['x-auth-token'] || '').trim();
  if (tok) {
    const uid = checkSession(tok);
    if (uid) { req._uid = uid; req._tok = tok; }
  }
  next();
});

app.use(express.static(PUB_DIR));

// Auth guard untuk routes yang butuh login
function requireAuth(req, res, next) {
  if (!req._uid) return res.status(401).json({ ok: false, msg: 'Silakan login dulu' });
  next();
}

// ─── AUTH ROUTES ──────────────────────────────────────────────

// Daftar
app.post('/api/auth/register', (req, res) => {
  const { userId, password } = req.body || {};
  if (!userId || !password)
    return res.json({ ok: false, msg: 'ID dan password wajib diisi' });
  if (userId.length < 3)
    return res.json({ ok: false, msg: 'ID minimal 3 karakter' });
  if (password.length < 4)
    return res.json({ ok: false, msg: 'Password minimal 4 karakter' });
  if (!/^[a-zA-Z0-9_\-]+$/.test(userId))
    return res.json({ ok: false, msg: 'ID hanya boleh huruf, angka, _ dan -' });
  if (users[userId])
    return res.json({ ok: false, msg: 'ID sudah dipakai, pilih yang lain' });

  users[userId] = { id: userId, pw: hashPw(password), createdAt: new Date().toISOString() };
  saveUsers();
  mkUserDirs(userId);
  const token = newSession(userId);
  console.log(`[REGISTER] ${userId}`);
  res.json({ ok: true, token, userId });
});

// Masuk
app.post('/api/auth/login', (req, res) => {
  const { userId, password } = req.body || {};
  if (!userId || !password)
    return res.json({ ok: false, msg: 'ID dan password wajib diisi' });
  const u = users[userId];
  if (!u)
    return res.json({ ok: false, msg: 'ID tidak ditemukan' });
  if (u.pw !== hashPw(password))
    return res.json({ ok: false, msg: 'Password salah' });
  const token = newSession(userId);
  console.log(`[LOGIN] ${userId}`);
  res.json({ ok: true, token, userId });
});

// Keluar
app.post('/api/auth/logout', (req, res) => {
  if (req._tok) dropSession(req._tok);
  res.json({ ok: true });
});

// Cek sesi
app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ ok: true, userId: req._uid });
});

// ─── API ROUTES ───────────────────────────────────────────────
// Semua sama persis dengan referensi txt, hanya scope per-user

// GET semua data — SAMA dengan txt, tambah videoInfo untuk TTL countdown
app.get('/api/data', requireAuth, (req, res) => {
  const uid     = req._uid;
  const streams = getStreams(uid);
  const keys    = getKeys(uid);
  const videos  = getVideos(uid);

  // Hitung sisa waktu TTL tiap video untuk ditampilkan di UI
  const videoInfo = {};
  videos.forEach(v => {
    const e = videoTTL[`${uid}::${v}`];
    if (e) {
      videoInfo[v] = {
        paused:    e.paused,
        deleteAt:  e.deleteAt,
        remaining: Math.max(0, e.deleteAt - Date.now()),
      };
    } else {
      videoInfo[v] = { paused: false, deleteAt: null, remaining: null };
    }
  });

  // System stats — SAMA PERSIS dengan referensi txt
  let cpu = 0, ram = { used: 0, total: 0, pct: 0 }, disk = { used: 0, total: 0, pct: 0 };
  try {
    const cpuOut = execSync("top -bn1 | grep 'Cpu(s)' | awk '{print $2}'").toString().trim();
    cpu = parseFloat(cpuOut) || 0;
    const memOut = execSync("free -m | awk 'NR==2{print $2,$3}'").toString().trim().split(' ');
    ram = { total: parseInt(memOut[0]) || 0, used: parseInt(memOut[1]) || 0 };
    ram.pct = ram.total ? Math.round(ram.used / ram.total * 100) : 0;
    const diskOut = execSync("df -m / | awk 'NR==2{print $2,$3}'").toString().trim().split(' ');
    disk = { total: parseInt(diskOut[0]) || 0, used: parseInt(diskOut[1]) || 0 };
    disk.pct = disk.total ? Math.round(disk.used / disk.total * 100) : 0;
  } catch {}

  res.json({ ok: true, streams, videos, videoInfo, keys, platforms: PLATFORMS, quality: QUALITY, cpu, ram, disk });
});

// CREATE stream — SAMA dengan txt
app.post('/api/stream', requireAuth, (req, res) => {
  const uid      = req._uid;
  const { name } = req.body;
  if (!name) return res.json({ ok: false, msg: 'Nama stream wajib diisi' });
  const id      = `s_${Date.now()}`;
  const streams  = getStreams(uid);
  streams[id] = {
    id, name, file: null, platform: null, rtmpUrl: null,
    pid: null, status: 'stopped', quality: '720p30',
    createdAt: new Date().toISOString(), log: [],
  };
  saveStreams(uid, streams);
  res.json({ ok: true, id, stream: streams[id] });
});

// UPDATE stream config — SAMA dengan txt
app.put('/api/stream/:id', requireAuth, (req, res) => {
  const uid      = req._uid;
  const { id }   = req.params;
  const streams  = getStreams(uid);
  if (!streams[id]) return res.json({ ok: false, msg: 'Stream tidak ditemukan' });
  const { file, platform, quality, rtmpUrl, name } = req.body;
  if (name)     streams[id].name     = name;
  if (file)     streams[id].file     = file;
  if (platform) streams[id].platform = platform;
  if (quality)  streams[id].quality  = quality;

  // Build rtmpUrl — SAMA PERSIS dengan referensi txt
  if (platform && platform !== 'custom') {
    const keys   = getKeys(uid);
    const keyObj = keys[platform];
    const base   = PLATFORMS[platform] && PLATFORMS[platform].rtmp || '';
    streams[id].rtmpUrl = base + (keyObj ? keyObj.key : '');
  }
  if (rtmpUrl) streams[id].rtmpUrl = rtmpUrl;

  saveStreams(uid, streams);
  res.json({ ok: true, stream: streams[id] });
});

// DELETE stream — SAMA dengan txt
app.delete('/api/stream/:id', requireAuth, (req, res) => {
  const uid    = req._uid;
  const { id } = req.params;
  stopFFmpeg(uid, id);
  const streams = getStreams(uid);
  delete streams[id];
  saveStreams(uid, streams);
  res.json({ ok: true });
});

// START stream — SAMA dengan txt
app.post('/api/stream/:id/start', requireAuth, (req, res) => {
  const uid    = req._uid;
  const { id } = req.params;
  const streams = getStreams(uid);
  if (!streams[id]) return res.json({ ok: false, msg: 'Stream tidak ditemukan' });
  const result = startFFmpeg(uid, id);
  res.json(result);
});

// STOP stream — SAMA dengan txt
app.post('/api/stream/:id/stop', requireAuth, (req, res) => {
  const uid    = req._uid;
  const { id } = req.params;
  stopFFmpeg(uid, id);
  res.json({ ok: true });
});

// GET log stream — SAMA dengan txt
app.get('/api/stream/:id/log', requireAuth, (req, res) => {
  const uid     = req._uid;
  const streams = getStreams(uid);
  const s       = streams[req.params.id];
  res.json({ log: s ? (s.log || []) : [] });
});

// SET stream key — SAMA PERSIS dengan referensi txt
app.post('/api/key', requireAuth, (req, res) => {
  const uid              = req._uid;
  const { platform, key } = req.body;
  if (!platform || !key) return res.json({ ok: false, msg: 'Platform dan key wajib diisi' });
  const keys = getKeys(uid);
  keys[platform] = { key, rtmpBase: (PLATFORMS[platform] || {}).rtmp || '' };
  saveKeys(uid, keys);
  // Update rtmpUrl semua stream yang pakai platform ini — SAMA dengan txt
  const streams = getStreams(uid);
  Object.values(streams).forEach(s => {
    if (s.platform === platform && s.status !== 'live') {
      s.rtmpUrl = (PLATFORMS[platform].rtmp || '') + key;
    }
  });
  saveStreams(uid, streams);
  res.json({ ok: true });
});

// DELETE stream key — SAMA dengan txt
app.delete('/api/key/:platform', requireAuth, (req, res) => {
  const uid  = req._uid;
  const keys = getKeys(uid);
  delete keys[req.params.platform];
  saveKeys(uid, keys);
  res.json({ ok: true });
});

// UPLOAD video — SAMA dengan txt, tambah TTL set
app.post('/api/upload', requireAuth, upload.single('video'), (req, res) => {
  if (!req.file) return res.json({ ok: false, msg: 'Tidak ada file yang diupload' });
  const uid = req._uid;
  // Set TTL 1 jam mulai sekarang
  ttlSet(uid, req.file.filename);
  res.json({ ok: true, filename: req.file.filename });
});

// DELETE video — SAMA dengan txt
app.delete('/api/video/:filename', requireAuth, (req, res) => {
  const uid   = req._uid;
  const fname = req.params.filename;
  const fpath = path.join(uVidsDir(uid), fname);
  if (!fs.existsSync(fpath)) return res.json({ ok: false, msg: 'File tidak ditemukan' });
  const streams = getStreams(uid);
  const using   = Object.values(streams).find(s => s.file === fname && s.status === 'live');
  if (using) return res.json({ ok: false, msg: `Video sedang dipakai oleh stream "${using.name}"` });
  try {
    fs.unlinkSync(fpath);
    ttlRemove(uid, fname);
    res.json({ ok: true });
  } catch (e) {
    res.json({ ok: false, msg: e.message });
  }
});

// ─── SERVE FRONTEND ───────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(PUB_DIR, 'index.html'));
});

// ─── START ────────────────────────────────────────────────────
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🔥 StreamFire Panel v3.0 berjalan!`);
  console.log(`🌐 Local   : http://localhost:${PORT}`);
  console.log(`🌐 Network : http://0.0.0.0:${PORT}`);
  console.log(`📁 Userdata: ${UD_DIR}`);
  console.log(`\n✅ GitHub Codespace: tab PORTS → forward ${PORT} → set Public`);
  console.log(`✅ VPS: http://IP_VPS:${PORT}\n`);
});

// Graceful shutdown — SAMA dengan txt
['SIGTERM', 'SIGINT'].forEach(sig => {
  process.on(sig, () => {
    Object.keys(activeFFmpeg).forEach(id => {
      try { activeFFmpeg[id].kill('SIGKILL'); } catch {}
    });
    process.exit(0);
  });
});
