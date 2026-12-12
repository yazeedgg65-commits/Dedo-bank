const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data.json");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const defaultData = {
  users: {
    "يزيد": { balance: 1500, role: "مؤسس ديدو", completedJobs: 0 },
    "صاحبي": { balance: 1500, role: "مستخدم VIP", completedJobs: 0 }
  },
  jobs: [
    { id: "job-1", title: "صراف خزينة ديدو", pay: 300, durationSec: 8, qualityCheck: "مراجعة أرقام الخزينة" },
    { id: "job-2", title: "مطور أنظمة وألعاب", pay: 600, durationSec: 12, qualityCheck: "اختبار الكود بدون أخطاء" },
    { id: "job-3", title: "مدير عمليات أسطوري", pay: 1000, durationSec: 18, qualityCheck: "اعتماد التقرير النهائي" }
  ],
  logs: [
    "تم تشغيل بنك ديدو الوهمي — الدخل يتم فقط بعد إتمام الشغل بنجاح."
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
  data.logs = data.logs.slice(0, 50);
}

app.get("/api/state", (req, res) => {
  res.json(loadData());
});

app.post("/api/user", (req, res) => {
  const name = String(req.body.name || "").trim();
  const role = String(req.body.role || "").trim() || "مستخدم جديد";
  if (!name) {
    return res.status(400).json({ error: "اكتب اسم المستخدم أولاً." });
  }

  const data = loadData();
  if (!data.users[name]) {
    data.users[name] = { balance: 1000, role, completedJobs: 0 };
    addLog(data, `انضم المستخدم ${name} (${role}) برصيد ابتدائي 1000.`);
    saveData(data);
  }
  res.json(data);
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
  addLog(data, `${createdBy} صنع وظيفة جديدة: "${newJob.title}" براتب ${newJob.pay}.`);
  saveData(data);
  res.json(data);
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
  addLog(data, `المستخدم ${user} أتم شغل "${job.title}" بنجاح واستلم +${job.pay}.`);
  saveData(data);
  res.json(data);
});

app.post("/api/transfer", (req, res) => {
  const from = String(req.body.from || "").trim();
  const to = String(req.body.to || "").trim();
  const amount = Number(req.body.amount);

  if (!from || !to || from === to) {
    return res.status(400).json({ error: "اختر مستخدماً مرسلاً ومستقبلاً مختلفين." });
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "أدخل مبلغ تحويل صحيح." });
  }

  const data = loadData();
  if (!data.users[from] || !data.users[to]) {
    return res.status(404).json({ error: "أحد حسابات المستخدمين غير موجود." });
  }

  const cleanAmount = Math.floor(amount);
  if (data.users[from].balance < cleanAmount) {
    return res.status(400).json({ error: "الرصيد غير كافٍ لإتمام التحويل." });
  }

  data.users[from].balance -= cleanAmount;
  data.users[to].balance += cleanAmount;
  addLog(data, `المستخدم ${from} حول ${cleanAmount} إلى المستخدم ${to}.`);
  saveData(data);
  res.json(data);
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Dedo Fake Bank v3 running on http://localhost:${PORT}`);
});
