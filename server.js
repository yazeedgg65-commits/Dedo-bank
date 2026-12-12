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
    "يزيد": { balance: 1500, role: "مؤسس البنك" },
    "صاحبي": { balance: 1500, role: "مستخدم VIP" }
  },
  jobs: [
    { id: "job-1", title: "صراف ديدو", pay: 250, cooldownSec: 10 },
    { id: "job-2", title: "مبرمج ألعاب", pay: 500, cooldownSec: 15 },
    { id: "job-3", title: "مدير خزينة", pay: 900, cooldownSec: 25 }
  ],
  logs: [
    "تم تأسيس بنك ديدو الوهمي بنجاح."
  ]
};

function loadData() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultData, null, 2), "utf8");
    return structuredClone(defaultData);
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    return JSON.parse(raw);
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
  data.logs = data.logs.slice(0, 40);
}

app.get("/api/state", (req, res) => {
  const data = loadData();
  res.json(data);
});

app.post("/api/user", (req, res) => {
  const name = String(req.body.name || "").trim();
  if (!name) {
    return res.status(400).json({ error: "اكتب اسم المستخدم أولاً." });
  }
  const data = loadData();
  if (!data.users[name]) {
    data.users[name] = { balance: 1000, role: "مستخدم جديد" };
    addLog(data, `انضم المستخدم ${name} إلى بنك ديدو برصيد 1000.`);
    saveData(data);
  }
  res.json(data);
});

app.post("/api/jobs", (req, res) => {
  const title = String(req.body.title || "").trim();
  const pay = Number(req.body.pay);
  const cooldownSec = Number(req.body.cooldownSec) || 10;

  if (!title || !Number.isFinite(pay) || pay <= 0) {
    return res.status(400).json({ error: "أدخل اسم الوظيفة وراتباً صحيحاً أكبر من 0." });
  }

  const data = loadData();
  const newJob = {
    id: `job-${Date.now()}`,
    title,
    pay: Math.floor(pay),
    cooldownSec: Math.max(3, Math.min(300, Math.floor(cooldownSec)))
  };

  data.jobs.push(newJob);
  addLog(data, `تم فتح وظيفة جديدة: "${newJob.title}" براتب ${newJob.pay}.`);
  saveData(data);
  res.json(data);
});

app.post("/api/work", (req, res) => {
  const user = String(req.body.user || "").trim();
  const jobId = String(req.body.jobId || "").trim();
  const data = loadData();

  if (!data.users[user]) {
    return res.status(404).json({ error: "المستخدم غير موجود." });
  }
  const job = data.jobs.find((j) => j.id === jobId);
  if (!job) {
    return res.status(404).json({ error: "الوظيفة غير موجودة." });
  }

  data.users[user].balance += job.pay;
  addLog(data, `المستخدم ${user} اشتغل في "${job.title}" وطلع +${job.pay}.`);
  saveData(data);
  res.json(data);
});

app.post("/api/mint", (req, res) => {
  const user = String(req.body.user || "").trim();
  const amount = Number(req.body.amount);

  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
    return res.status(400).json({ error: "أدخل مبلغاً وهمياً صحيحاً." });
  }

  const data = loadData();
  if (!data.users[user]) {
    return res.status(404).json({ error: "المستخدم غير موجود." });
  }

  const cleanAmount = Math.floor(amount);
  data.users[user].balance += cleanAmount;
  addLog(data, `المستخدم ${user} طبع فلوس وهمية من داخل التطبيق: +${cleanAmount}.`);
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
    return res.status(400).json({ error: "الرصيد الوهمي لا يكفي للتحويل." });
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
  console.log(`Dedo Fake Bank running on http://localhost:${PORT}`);
});
