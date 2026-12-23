const path = require("path");
const fs = require("fs");
const http = require("http");
const https = require("https");
const express = require("express");
const swaggerUi = require("swagger-ui-express");
const YAML = require("yamljs");

// โหลดค่าจาก .env (ถ้ามี) – PORT, KTB_API_TARGET, SCB_API_TARGET, SHOW_DATA
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) process.loadEnvFile(envPath);

// SHOW_DATA=true → เติมข้อมูลทดสอบจาก test-data.local.json ลงใน body
// อย่างอื่น (false / ไม่ตั้ง) → body ว่างทั้งหมด
// อ่าน .env ใหม่ทุก request เพื่อให้แก้แล้ว refresh เห็นทันที ไม่ต้อง restart
function showData() {
  let value = process.env.SHOW_DATA;
  if (fs.existsSync(envPath)) {
    const m = fs.readFileSync(envPath, "utf8").match(/^\s*SHOW_DATA\s*=\s*["']?([^"'\s#]*)/m);
    if (m) value = m[1];
  }
  return String(value).toLowerCase() === "true";
}

const app = express();
const PORT = process.env.PORT || 4000;
const specPath = path.join(__dirname, "openapi.yaml");

// ===== Proxy: /api/* → API server จริง (แยกตามธนาคาร) =====
// ให้ปุ่ม "ส่งคำขอ" ในหน้า docs เรียกผ่าน origin เดียวกัน (ไม่ติด CORS)
// เลือกปลายทางจาก path: /payment/ktb/* → KTB, /payment/scb/* → SCB (เปลี่ยนได้ด้วย env)
const API_TARGETS = {
  ktb: (process.env.KTB_API_TARGET || "http://203.172.89.145:3000").replace(/\/$/, ""),
  scb: (process.env.SCB_API_TARGET || "http://203.172.89.145:3000").replace(/\/$/, ""),
};
const DEFAULT_TARGET = API_TARGETS.ktb; // path อื่น เช่น health check
const targetFor = (url) => {
  const m = url.match(/\/payment\/(ktb|scb)\//);
  return m ? API_TARGETS[m[1]] : DEFAULT_TARGET;
};
const FORWARD_HEADERS = ["content-type", "authorization", "accept"]; // ไม่ส่งต่อ x-forwarded-for ฯลฯ

// การโอนเงิน SCB รอ OTP ได้ถึง ~5 นาที – ใช้ http.request (ไม่มี timeout 300 วิ แบบ fetch) และให้รอได้ 10 นาที
const PROXY_TIMEOUT_MS = 10 * 60 * 1000;

app.use("/api", express.raw({ type: "*/*", limit: "5mb" }), (req, res) => {
  const target = targetFor(req.originalUrl);
  const url = new URL(target + req.originalUrl);
  const headers = {};
  for (const h of FORWARD_HEADERS) if (req.headers[h]) headers[h] = req.headers[h];
  const body = ["GET", "HEAD"].includes(req.method) || !req.body?.length ? null : req.body;
  if (body) headers["content-length"] = body.length;

  const client = url.protocol === "https:" ? https : http;
  const upstream = client.request(url, { method: req.method, headers }, (up) => {
    res.status(up.statusCode);
    res.set("x-proxy-target", target); // ดูได้ใน DevTools ว่าส่งไป server ไหน
    if (up.headers["content-type"]) res.set("content-type", up.headers["content-type"]);
    up.pipe(res);
  });
  upstream.setTimeout(PROXY_TIMEOUT_MS, () => upstream.destroy(new Error("timeout หลังรอ 10 นาที")));
  upstream.on("error", (err) => {
    if (res.headersSent) return res.end();
    res.status(502).json({ error: "Proxy error: เชื่อมต่อ API server ไม่ได้", target, details: err.message });
  });
  if (body) upstream.write(body);
  upstream.end();
});

// ส่งรายชื่อ server ที่ proxy รองรับให้หน้า docs (ใช้ใน requestInterceptor)
app.get("/assets/proxy-targets.js", (req, res) => {
  res.type("application/javascript").send(
    "window.PROXY_TARGETS = " + JSON.stringify(Object.values(API_TARGETS)) + ";"
  );
});

// ใส่ Bearer token ให้อัตโนมัติ (เฉพาะ SHOW_DATA=true) จาก "token" ของแต่ละธนาคารใน test-data.local.json
// ktb.token → ktbAuth, scb.token → scbAuth
app.get("/assets/preauth.js", (req, res) => {
  const tokens = {};
  if (showData() && fs.existsSync(localExamplesPath)) {
    try {
      const local = JSON.parse(fs.readFileSync(localExamplesPath, "utf8"));
      for (const bank of ["ktb", "scb"]) {
        if (local[bank]?.token) tokens[`${bank}Auth`] = local[bank].token;
      }
    } catch (e) {}
  }
  res.set("Cache-Control", "no-store");
  res.type("application/javascript").send(`(function () {
  var tokens = ${JSON.stringify(tokens)};
  if (!Object.keys(tokens).length) return;
  var tries = 0;
  var timer = setInterval(function () {
    var ui = window.ui;
    if (ui && ui.preauthorizeApiKey && ui.specSelectors && ui.specSelectors.specJson().get("components")) {
      clearInterval(timer);
      Object.keys(tokens).forEach(function (k) { ui.preauthorizeApiKey(k, tokens[k]); });
    } else if (++tries > 150) {
      clearInterval(timer);
    }
  }, 200);
})();`);
});

// ไฟล์ JS ที่จัดกลุ่ม tag เป็นหัวข้อใหญ่ (KTB / SCB)
app.use("/assets", express.static(path.join(__dirname, "public")));

// ข้อมูลทดสอบเฉพาะเครื่อง (test-data.local.json) – ถ้ามีไฟล์นี้จะเติม account ลงใน example ของ body
// ไม่แก้ openapi.yaml เพื่อไม่ให้ข้อมูลจริงหลุดไปกับไฟล์ spec / หน้า docs ที่ให้ลูกค้า
const localExamplesPath = path.join(__dirname, "test-data.local.json");

function applyLocalExamples(spec) {
  if (!showData() || !fs.existsSync(localExamplesPath)) return spec;
  const local = JSON.parse(fs.readFileSync(localExamplesPath, "utf8"));
  for (const [bank, values] of Object.entries(local)) {
    if (bank.startsWith("_")) continue;
    for (const [p, item] of Object.entries(spec.paths || {})) {
      if (!p.startsWith(`/payment/${bank}/`)) continue;
      const ex = item.post?.requestBody?.content?.["application/json"]?.example;
      if (!ex) continue;
      // เติมเฉพาะ key ที่ endpoint นั้นใช้อยู่แล้ว (account / maker) – ไม่เติม data
      // ค่าเฉพาะ endpoint (<bank>.endpoints.<ชื่อ>) ทับค่ากลางของธนาคาร
      const name = p.split("/").pop();
      const own = values.endpoints?.[name] || {};
      for (const key of ["account", "maker"]) {
        const v = own[key] || values[key];
        if (ex[key] && v) ex[key] = v;
      }
      // data เติมได้เฉพาะค่าที่ระบุราย endpoint (รวม tranfer – กดส่งคือโอนจริง)
      if (own.data && ex.data) ex.data = own.data;
    }
  }
  return spec;
}

// โหลด spec ใหม่ทุก request เพื่อให้แก้ openapi.yaml แล้ว refresh เห็นทันที
app.get("/openapi.json", (req, res) => res.json(applyLocalExamples(YAML.load(specPath))));

app.use(
  "/docs",
  swaggerUi.serve,
  swaggerUi.setup(null, {
    customSiteTitle: "Payment API Docs",
    customJs: ["/assets/proxy-targets.js", "/assets/tag-groups.js", "/assets/i18n-th.js", "/assets/body-comments.js", "/assets/preauth.js"],
    customCss: `
      .swagger-ui .opblock-tag-section.tag-sub { margin-left: 24px; }
      .swagger-ui .opblock-tag-section.tag-group-first::before {
        content: attr(data-bank);
        display: block;
        margin: 32px 0 8px -24px;
        font-size: 28px;
        font-weight: 700;
        color: #3b4151;
        border-bottom: 2px solid #3b4151;
        padding-bottom: 4px;
      }
    `,
    swaggerOptions: {
      url: "/openapi.json",
      docExpansion: "none",
      persistAuthorization: true,
      tryItOutEnabled: true,
      deepLinking: true,
      // แสดง URL / cURL ของ server จริง แต่ส่ง request จริงผ่าน proxy ของหน้า docs (ไม่ติด CORS)
      showMutatedRequest: true,
      // 1) ลบ // comment ออกจาก body (ไม่แตะ // ที่อยู่ในข้อความ เช่น https://)
      // 2) ส่งผ่าน proxy ของหน้า docs (กัน CORS) ด้วย userFetch – URL / cURL ที่แสดงยังเป็น server จริง
      requestInterceptor: function (req) {
        try {
          if (typeof req.body === "string" && req.body.indexOf("//") !== -1) {
            var s = req.body, out = "", inStr = false, esc = false;
            for (var i = 0; i < s.length; i++) {
              var c = s[i];
              if (inStr) {
                out += c;
                if (esc) esc = false;
                else if (c === "\\") esc = true;
                else if (c === '"') inStr = false;
              } else if (c === '"') {
                inStr = true; out += c;
              } else if (c === "/" && s[i + 1] === "/") {
                while (i < s.length && s[i] !== "\n") i++;
                out = out.replace(/[ \t]+$/, "") + "\n";
              } else {
                out += c;
              }
            }
            req.body = out;
          }
        } catch (e) {}
        try {
          var u = new URL(req.url, window.location.href);
          var targets = window.PROXY_TARGETS || [];
          if (targets.indexOf(u.origin) !== -1 && u.pathname.indexOf("/api/") === 0) {
            var proxied = window.location.origin + u.pathname + u.search;
            req.userFetch = function (url, opts) { return fetch(proxied, opts); };
          }
        } catch (e) {}
        return req;
      },
    },
  })
);

app.get("/", (req, res) => res.redirect("/docs"));

const server = app.listen(PORT, () => {
  console.log(`📘 Payment API Docs: http://localhost:${PORT}/docs`);
  console.log(`🔀 Proxy KTB → ${API_TARGETS.ktb} | SCB → ${API_TARGETS.scb}`);
});
// ไม่ตัดการเชื่อมต่อระหว่างรอผลโอนเงิน
server.requestTimeout = 0;
server.timeout = 0;
