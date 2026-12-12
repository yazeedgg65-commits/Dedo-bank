const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data.json");
const ADMIN_CODE = "admin_dedo_super";

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const defaultData = {
  users: {
    "يزيد": { balance: 0, role: "مؤسس ديدو", completedJobs: 0 },
    "صاحبي": { balance: 0, role: "مستخدم ديدو", completedJobs: 0 }
  },
  jobs: [
    { id: "job-1", title: "صراف خزينة ديدو", pay: 300, durationSec: 8, qualityCheck: "مراجعة أرقام الخزينة" },
    { id: "job-2", title: "مطور أنظمة وألعاب", pay: 600, durationSec: 12, qualityCheck: "اختبار الكود بدون أخطاء" },
    { id: "job-3", title: "مدير عمليات أسطوري", pay: 1000, durationSec: 18, qualityCheck: "اعتماد التقرير النهائي" }
  ],
  secretCodes: {
    "DEDO500": 500,
    "DEDO1500": 1500,
    "SUPER5000": 5000
  },
  redeemedByUser: {},
  logs: [
    "تم تشغيل بنك ديدو الوهمي — الرصيد يبدأ من 0⃁ ولا يُصرف راتب إلا بعد إتمام الشغل."
  ]
};

function loadData() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultData, null, 2), "utf8");
    return structuredClone(defaultData);
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return {
      users: parsed.users || structuredClone(defaultData.users),
      jobs: Array.isArray(parsed.jobs) && parsed.jobs.length ? parsed.jobs : structuredClone(defaultData.jobs),
      secretCodes: parsed.secretCodes || structuredClone(defaultData.secretCodes),
      redeemedByUser: parsed.redeemedByUser || {},
      logs: Array.isArray(parsed.logs) ? parsed.logs : structuredClone(defaultData.logs)
    };
  } catch {
    return structuredClone(defaultData);
  }
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf8");
}

function addLog(data, message) {
  const time = new Date().toLocaleTimeString("en-GB", { hour12: false });
  data.logs.unshift(`[${time}] ${message}`);
  data.logs = data.logs.slice(0, 60);
}

app.get("/api/state", (req, res) => {
  const data = loadData();
  res.json({
    users: data.users,
    jobs: data.jobs,
    logs: data.logs,
    codesCount: Object.keys(data.secretCodes).length
  });
});

app.post("/api/user", (req, res) => {
  const name = String(req.body.name || "").trim();
  const role = String(req.body.role || "").trim() || "مستخدم جديد";
  if (!name) {
    return res.status(400).json({ error: "اكتب اسم المستخدم أولاً." });
  }

  const data = loadData();
  if (!data.users[name]) {
    data.users[name] = { balance: 0, role, completedJobs: 0 };
    addLog(data, `انضم المستخدم ${name} (${role}) برصيد 0⃁.`);
    saveData(data);
  }
  res.json({
    users: data.users,
    jobs: data.jobs,
    logs: data.logs,
    codesCount: Object.keys(data.secretCodes).length
  });
});

app.post("/api/jobs", (req, res) => {
  const title = String(req.body.title || "").trim();
  const pay = Number(req.body.pay);
  const durationSec = Number(req.body.durationSec) || 10;
  const qualityCheck = String(req.body.qualityCheck || "").trim() || "إتمام المهام المطلوبة";
  const createdBy = String(req.body.createdBy || "").trim() || "مستخدم";

  if (!title || !Number.isFinite(pay) || pay <= 0) {
    return res.status(400).json({ error: "أدخل اسم الوظيفة وراتباً صحيحاً أكبر من 0." });
  }

  const data = loadData();
  const newJob = {
    id: `job-${Date.now()}`,
    title,
    pay: Math.floor(pay),
    durationSec: Math.max(4, Math.min(180, Math.floor(durationSec))),
    qualityCheck,
    createdBy
  };

  data.jobs.unshift(newJob);
  addLog(data, `${createdBy} صنع وظيفة جديدة: "${newJob.title}" براتب ${newJob.pay}⃁.`);
  saveData(data);
  res.json({
    users: data.users,
    jobs: data.jobs,
    logs: data.logs,
    codesCount: Object.keys(data.secretCodes).length
  });
});

app.post("/api/payout-work", (req, res) => {
  const user = String(req.body.user || "").trim();
  const jobId = String(req.body.jobId || "").trim();
  const workCompleted = Boolean(req.body.workCompleted);
  const elapsedSec = Number(req.body.elapsedSec) || 0;

  if (!workCompleted) {
    return res.status(400).json({ error: "لن يتم صرف أي مبلغ لأن الشغل لم يكتمل بشكل صحيح." });
  }

  const data = loadData();
  if (!data.users[user]) {
    return res.status(404).json({ error: "المستخدم غير موجود." });
  }

  const job = data.jobs.find((j) => j.id === jobId);
  if (!job) {
    return res.status(404).json({ error: "الوظيفة غير موجودة." });
  }

  if (elapsedSec + 1 < job.durationSec) {
    return res.status(400).json({ error: "الشغل لسه ما خلص وقته، كمل شغلك أولاً." });
  }

  data.users[user].balance += job.pay;
  data.users[user].completedJobs = (data.users[user].completedJobs || 0) + 1;
  addLog(data, `المستخدم ${user} أتم شغل "${job.title}" بنجاح واستلم +${job.pay}⃁.`);
  saveData(data);
  res.json({
    users: data.users,
    jobs: data.jobs,
    logs: data.logs,
    codesCount: Object.keys(data.secretCodes).length
  });
});

// جهاز الدفع (POS) — يتطلب إدخال رمز الدفع DEDO-POS أو رمز جهاز الدفع لتأكيد الدفع
app.post("/api/pos-pay", (req, res) => {
  const from = String(req.body.from || "").trim();
  const to = String(req.body.to || "").trim();
  const amount = Number(req.body.amount);
  const terminalPin = String(req.body.terminalPin || "").trim();
  const note = String(req.body.note || "").trim() || "دفع عبر جهاز الدفع";

  if (terminalPin !== "DEDO-POS" && terminalPin !== "1111") {
    return res.status(400).json({ error: "رمز جهاز الدفع غير صحيح! اكتب DEDO-POS أو 1111 لإتمام الدفع." });
  }

  if (!from || !to || from === to) {
    return res.status(400).json({ error: "اختر دافعاً ومستقبلاً مختلفين." });
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "أدخل مبلغ دفع صحيح أكبر من 0." });
  }

  const data = loadData();
  if (!data.users[from] || !data.users[to]) {
    return res.status(404).json({ error: "أحد الحسابات غير موجود." });
  }

  const cleanAmount = Math.floor(amount);
  if (data.users[from].balance < cleanAmount) {
    return res.status(400).json({ error: "الرصيد غير كافٍ لإتمام عملية الدفع." });
  }

  data.users[from].balance -= cleanAmount;
  data.users[to].balance += cleanAmount;
  addLog(data, `[جهاز الدفع] ${from} دفع ${cleanAmount}⃁ إلى ${to} (${note}).`);
  saveData(data);

  res.json({
    users: data.users,
    jobs: data.jobs,
    logs: data.logs,
    codesCount: Object.keys(data.secretCodes).length
  });
});

// استخدام كود سري لزيادة الفلوس
app.post("/api/redeem-code", (req, res) => {
  const user = String(req.body.user || "").trim();
  const code = String(req.body.code || "").trim().toUpperCase();

  if (!user || !code) {
    return res.status(400).json({ error: "اختر المستخدم واكتب الكود السري." });
  }

  const data = loadData();
  if (!data.users[user]) {
    return res.status(404).json({ error: "المستخدم غير موجود." });
  }

  const bonus = Number(data.secretCodes[code]);
  if (!Number.isFinite(bonus) || bonus <= 0) {
    return res.status(400).json({ error: "الكود السري غير صحيح أو غير موجود." });
  }

  data.redeemedByUser[user] = data.redeemedByUser[user] || [];
  if (data.redeemedByUser[user].includes(code)) {
    return res.status(400).json({ error: "هذا المستخدم استخدم هذا الكود السري مسبقاً." });
  }

  data.redeemedByUser[user].push(code);
  data.users[user].balance += bonus;
  addLog(data, `[كود سري] ${user} فعّل الكود (${code}) وزاد رصيده +${bonus}⃁.`);
  saveData(data);

  res.json({
    earned: bonus,
    users: data.users,
    jobs: data.jobs,
    logs: data.logs,
    codesCount: Object.keys(data.secretCodes).length
  });
});

// دخول والتحكم الكامل عبر كود الأدمن admin_dedo_super
app.post("/api/admin/login", (req, res) => {
  const adminCode = String(req.body.adminCode || "").trim();
  if (adminCode !== ADMIN_CODE) {
    return res.status(403).json({ error: "كود الأدمن غير صحيح." });
  }
  const data = loadData();
  res.json({
    ok: true,
    users: data.users,
    jobs: data.jobs,
    secretCodes: data.secretCodes,
    logs: data.logs
  });
});

app.post("/api/admin/set-balance", (req, res) => {
  const adminCode = String(req.body.adminCode || "").trim();
  const targetUser = String(req.body.targetUser || "").trim();
  const newBalance = Number(req.body.newBalance);

  if (adminCode !== ADMIN_CODE) return res.status(403).json({ error: "صلاحية الأدمن مطلوبة." });
  const data = loadData();
  if (!data.users[targetUser]) return res.status(404).json({ error: "المستخدم غير موجود." });
  if (!Number.isFinite(newBalance) || newBalance < 0) {
    return res.status(400).json({ error: "أدخل رصيداً صحيحاً (0 أو أكثر)." });
  }

  data.users[targetUser].balance = Math.floor(newBalance);
  addLog(data, `[أدمن] تم ضبط رصيد ${targetUser} إلى ${data.users[targetUser].balance}⃁.`);
  saveData(data);
  res.json({ users: data.users, jobs: data.jobs, secretCodes: data.secretCodes, logs: data.logs });
});

app.post("/api/admin/delete-user", (req, res) => {
  const adminCode = String(req.body.adminCode || "").trim();
  const targetUser = String(req.body.targetUser || "").trim();

  if (adminCode !== ADMIN_CODE) return res.status(403).json({ error: "صلاحية الأدمن مطلوبة." });
  const data = loadData();
  if (!data.users[targetUser]) return res.status(404).json({ error: "المستخدم غير موجود." });
  if (Object.keys(data.users).length <= 1) {
    return res.status(400).json({ error: "لا يمكن حذف آخر مستخدم في النظام." });
  }

  delete data.users[targetUser];
  addLog(data, `[أدمن] تم حذف المستخدم ${targetUser}.`);
  saveData(data);
  res.json({ users: data.users, jobs: data.jobs, secretCodes: data.secretCodes, logs: data.logs });
});

app.post("/api/admin/delete-job", (req, res) => {
  const adminCode = String(req.body.adminCode || "").trim();
  const jobId = String(req.body.jobId || "").trim();

  if (adminCode !== ADMIN_CODE) return res.status(403).json({ error: "صلاحية الأدمن مطلوبة." });
  const data = loadData();
  const idx = data.jobs.findIndex((j) => j.id === jobId);
  if (idx === -1) return res.status(404).json({ error: "الوظيفة غير موجودة." });

  const removed = data.jobs.splice(idx, 1)[0];
  addLog(data, `[أدمن] تم حذف الوظيفة "${removed.title}".`);
  saveData(data);
  res.json({ users: data.users, jobs: data.jobs, secretCodes: data.secretCodes, logs: data.logs });
});

app.post("/api/admin/add-code", (req, res) => {
  const adminCode = String(req.body.adminCode || "").trim();
  const code = String(req.body.code || "").trim().toUpperCase();
  const amount = Number(req.body.amount);

  if (adminCode !== ADMIN_CODE) return res.status(403).json({ error: "صلاحية الأدمن مطلوبة." });
  if (!code || !Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "أدخل كوداً ومبلغاً صحيحاً أكبر من 0." });
  }

  const data = loadData();
  data.secretCodes[code] = Math.floor(amount);
  addLog(data, `[أدمن] أضاف كوداً سرياً جديداً (${code}) بقيمة +${Math.floor(amount)}⃁.`);
  saveData(data);
  res.json({ users: data.users, jobs: data.jobs, secretCodes: data.secretCodes, logs: data.logs });
});

app.post("/api/admin/delete-code", (req, res) => {
  const adminCode = String(req.body.adminCode || "").trim();
  const code = String(req.body.code || "").trim().toUpperCase();

  if (adminCode !== ADMIN_CODE) return res.status(403).json({ error: "صلاحية الأدمن مطلوبة." });
  const data = loadData();
  delete data.secretCodes[code];
  addLog(data, `[أدمن] حذف الكود السري (${code}).`);
  saveData(data);
  res.json({ users: data.users, jobs: data.jobs, secretCodes: data.secretCodes, logs: data.logs });
});

app.post("/api/admin/clear-logs", (req, res) => {
  const adminCode = String(req.body.adminCode || "").trim();
  if (adminCode !== ADMIN_CODE) return res.status(403).json({ error: "صلاحية الأدمن مطلوبة." });

  const data = loadData();
  data.logs = ["[أدمن] تم تنظيف سجل العمليات."];
  saveData(data);
  res.json({ users: data.users, jobs: data.jobs, secretCodes: data.secretCodes, logs: data.logs });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Dedo Fake Bank v4 running on http://localhost:${PORT}`);
});
