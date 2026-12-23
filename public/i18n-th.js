// แปลข้อความบนหน้า Swagger UI (ปุ่ม / หัวข้อ) เป็นภาษาไทย
// แปลเฉพาะ text ที่ตรงกับคำในตารางเป๊ะ ๆ และไม่แตะคำอธิบายจาก openapi.yaml, code, ช่องกรอกข้อมูล
(function () {
  var TH = {
    "Try it out": "ทดลองเรียก",
    "Cancel": "ยกเลิก",
    "Execute": "ส่งคำขอ",
    "Clear": "ล้างผลลัพธ์",
    "Parameters": "พารามิเตอร์",
    "No parameters": "ไม่มีพารามิเตอร์",
    "Request body": "ข้อมูลที่ส่ง (Request body)",
    "required": "จำเป็น",
    "Responses": "ผลลัพธ์ที่เป็นไปได้",
    "Code": "รหัส",
    "Description": "คำอธิบาย",
    "Links": "ลิงก์",
    "No links": "ไม่มีลิงก์",
    "Example Value": "ตัวอย่าง",
    "Edit Value": "แก้ไขค่า",
    "Schema": "โครงสร้างข้อมูล",
    "Schemas": "โครงสร้างข้อมูลทั้งหมด",
    "Media type": "ประเภทข้อมูล",
    "Controls Accept header.": "กำหนด Accept header",
    "Servers": "เซิร์ฟเวอร์",
    "Server variables": "ตัวแปรเซิร์ฟเวอร์",
    "Computed URL:": "URL ที่ใช้เรียก:",
    "Authorize": "ใส่ Token",
    "Available authorizations": "การยืนยันตัวตน",
    "Logout": "ลบ Token",
    "Close": "ปิด",
    "Value:": "ค่า:",
    "Authorized": "ใส่ Token แล้ว",
    "Name:": "ชื่อ:",
    "In:": "อยู่ใน:",
    "Server response": "ผลลัพธ์จากเซิร์ฟเวอร์",
    "Response body": "ข้อมูลที่ได้รับ",
    "Response headers": "Header ที่ได้รับ",
    "Request URL": "URL ที่เรียก",
    "Details": "รายละเอียด",
    "Download": "ดาวน์โหลด",
    "Undocumented": "ไม่ได้ระบุในเอกสาร",
    "Loading...": "กำลังโหลด...",
    "Skip to operations": "ข้ามไปที่รายการ API",
    "Failed to fetch.": "เรียก API ไม่สำเร็จ (ตรวจสอบ URL เซิร์ฟเวอร์ / CORS / การเชื่อมต่อ)",
    "Possible Reasons:": "สาเหตุที่เป็นไปได้:",
    "Network Failure": "เชื่อมต่อเครือข่ายไม่ได้",
    "URL scheme must be \"http\" or \"https\" for CORS request.": "URL ต้องขึ้นต้นด้วย http หรือ https",
    "Example Domain": "ตัวอย่างโดเมน",
    "Expand all": "ขยายทั้งหมด",
    "Collapse all": "ย่อทั้งหมด",
    "Deprecated": "เลิกใช้แล้ว",
  };
  // ข้อความที่ Swagger แยกเป็นหลาย node / เป็น markdown – ไม่แก้ DOM ตรง ๆ (กัน React พัง)
  // ใส่ data-th แล้วให้ CSS ซ่อนข้อความเดิมและแสดงคำแปลแทน
  var ELEMENT_RULES = [
    { sel: ".operation-servers h4.message", test: /These\s*path\s*-level options/, th: "endpoint นี้มีรายการเซิร์ฟเวอร์ของตัวเอง (ใช้แทนค่าด้านบนของหน้า)" },
    { sel: ".response-control-media-type__accept-message", test: /Controls/, th: "กำหนด Accept header" },
    { sel: ".curl-command > h4", test: /^\s*Curl\s*$/, th: "คำสั่ง cURL" },
    { sel: ".response-control-examples__title", test: /^\s*Examples\s*$/, th: "ตัวอย่าง" },
    { sel: ".responses-inner .renderedMarkdown", test: /Failed to fetch\./,
      th: "เรียก API ไม่สำเร็จ\nสาเหตุที่เป็นไปได้:\n• CORS – server ไม่อนุญาตให้หน้านี้เรียก\n• เชื่อมต่อเครือข่ายไม่ได้ / server ไม่ตอบ\n• URL ของเซิร์ฟเวอร์ต้องขึ้นต้นด้วย http หรือ https" },
  ];

  function applyElementRules() {
    ELEMENT_RULES.forEach(function (r) {
      document.querySelectorAll("#swagger-ui " + r.sel).forEach(function (el) {
        if (el.getAttribute("data-th") === r.th) return;
        if (!r.test.test(el.textContent)) return;
        el.style.setProperty("--th-size", getComputedStyle(el).fontSize);
        el.setAttribute("data-th", r.th);
        el.classList.add("th-replace");
      });
    });
    // หัวข้อในหน้าต่างใส่ Token: "ktbAuth  (http, Bearer)" → แปลเฉพาะส่วนในวงเล็บ
    document.querySelectorAll("#swagger-ui .auth-container h4 code + *, #swagger-ui .auth-container h4").forEach(function (h4) {
      h4.childNodes.forEach(function (n) {
        if (n.nodeType === 3 && /\(http, Bearer\)/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace("(http, Bearer)", "(Bearer token)");
      });
    });
  }

  var style = document.createElement("style");
  style.textContent =
    ".swagger-ui .th-replace{font-size:0 !important}" +
    ".swagger-ui .th-replace > *{display:none !important}" +
    ".swagger-ui .th-replace::before{content:attr(data-th);font-size:var(--th-size,14px);white-space:pre-line}" +
    // ป้าย "required" ของ Swagger วาดด้วย CSS ::after
    ".swagger-ui .parameter__name.required:after{content:\"จำเป็น\" !important}";
  document.head.appendChild(style);

  var SKIP = "code, pre, textarea, input, select, .markdown, .renderedMarkdown, .opblock-summary-path, .opblock-summary-description, .opblock-tag, .model-title, .prop-name";

  function translate(root) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode())) {
      var key = node.nodeValue.trim();
      if (!key || !TH.hasOwnProperty(key)) continue;
      var el = node.parentElement;
      if (!el || el.closest(SKIP)) continue;
      node.nodeValue = node.nodeValue.replace(key, TH[key]);
    }
    // ปุ่ม Authorize ด้านบนใช้ aria-label / title
    document.querySelectorAll('#swagger-ui [aria-label="authorization button unlocked"], #swagger-ui [aria-label="authorization button locked"]').forEach(function (b) {
      b.title = "ใส่ Token";
    });
  }

  var root = document.getElementById("swagger-ui");
  var timer;
  new MutationObserver(function () {
    clearTimeout(timer);
    timer = setTimeout(function () { translate(root); applyElementRules(); }, 30);
  }).observe(root, { childList: true, subtree: true, characterData: true });
})();
