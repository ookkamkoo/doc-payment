// จัดกลุ่ม tag ของ Swagger UI เป็น 2 ชั้น
// tag ที่ชื่อ "KTB / Gmail", "KTB / Request" จะอยู่ใต้หัวข้อใหญ่ "KTB"
// ไม่แทรก element ใหม่ (กัน React render ทับ) – แค่ใส่ class / data-bank ให้ section แล้วให้ CSS วาดหัวข้อ
(function () {
  function apply() {
    var seen = {};
    document.querySelectorAll("#swagger-ui .opblock-tag-section").forEach(function (section) {
      var h3 = section.querySelector("h3.opblock-tag");
      var tag = h3 && h3.getAttribute("data-tag");
      if (!tag || tag.indexOf(" / ") === -1) return;
      var bank = tag.split(" / ")[0];
      section.classList.add("tag-sub");
      section.setAttribute("data-bank", bank);
      section.classList.toggle("tag-group-first", !seen[bank]);
      seen[bank] = true;
    });
  }
  var timer;
  new MutationObserver(function () {
    clearTimeout(timer);
    timer = setTimeout(apply, 50);
  }).observe(document.getElementById("swagger-ui"), { childList: true, subtree: true });
})();
