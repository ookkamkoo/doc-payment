// ใส่ // คำอธิบายฟิลด์ ลงในช่อง body ของแต่ละ endpoint
// คำอธิบายมาจาก x-body-comments ใน openapi.yaml
// comment ถูกลบออกใน requestInterceptor (index.js) ก่อนส่งคำขอจริง
(function () {
  function getComments() {
    try {
      var c = window.ui && window.ui.specSelectors.specJson().get("x-body-comments");
      return c && c.toJS ? c.toJS() : null;
    } catch (e) {
      return null;
    }
  }

  function commentFor(comments, endpoint, keyPath, key) {
    var o = comments.overrides || {};
    var bank = endpoint.split("/")[0];
    var pick = function (m) { return m && Object.prototype.hasOwnProperty.call(m, keyPath) ? m[keyPath] : undefined; };
    var v = pick(o[endpoint]);
    if (v === undefined) v = pick(o[bank + "/*"]);
    if (v === undefined && comments.fields) v = comments.fields[key];
    return v;
  }

  function isPrimitive(v) { return v === null || typeof v !== "object"; }
  function pad(n) { return new Array(n + 1).join("  "); }

  function renderCommented(value, comments, endpoint) {
    var lines = []; // [code, comment]
    function walk(v, depth, keyPath, key, isLast) {
      var prefix = pad(depth) + (key !== undefined ? JSON.stringify(key) + ": " : "");
      var comma = isLast ? "" : ",";
      var note = key !== undefined ? commentFor(comments, endpoint, keyPath, key) : undefined;
      if (isPrimitive(v) || (Array.isArray(v) && v.every(isPrimitive))) {
        lines.push([prefix + JSON.stringify(v) + comma, note]);
        return;
      }
      var entries = Array.isArray(v)
        ? v.map(function (x) { return [undefined, x]; })
        : Object.keys(v).map(function (k) { return [k, v[k]]; });
      lines.push([prefix + (Array.isArray(v) ? "[" : "{"), note]);
      entries.forEach(function (e, i) {
        var childPath = e[0] === undefined ? keyPath : keyPath ? keyPath + "." + e[0] : e[0];
        walk(e[1], depth + 1, childPath, e[0], i === entries.length - 1);
      });
      lines.push([pad(depth) + (Array.isArray(v) ? "]" : "}") + comma, undefined]);
    }
    walk(value, 0, "", undefined, true);
    var width = 0;
    lines.forEach(function (l) { if (l[1] && l[0].length > width) width = l[0].length; });
    width = Math.min(width, 48);
    return lines
      .map(function (l) {
        if (!l[1]) return l[0];
        var code = l[0];
        while (code.length < width) code += " ";
        return code + "  // " + l[1];
      })
      .join("\n");
  }

  var setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;

  function apply() {
    var comments = getComments();
    if (!comments) return;
    var areas = document.querySelectorAll(".opblock textarea.body-param__text");
    for (var i = 0; i < areas.length; i++) {
      var ta = areas[i];
      if (document.activeElement === ta) continue; // ไม่แตะระหว่างที่ผู้ใช้กำลังพิมพ์
      var el = ta.closest(".opblock").querySelector(".opblock-summary-path");
      var m = el && (el.getAttribute("data-path") || "").match(/^\/payment\/([^/]+)\/([^/]+)$/);
      if (!m) continue;
      var parsed;
      try { parsed = JSON.parse(ta.value); } catch (e) { continue; } // มี comment แล้ว หรือ JSON ไม่ถูก
      if (!parsed || typeof parsed !== "object") continue;
      setValue.call(ta, renderCommented(parsed, comments, m[1] + "/" + m[2]));
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  var timer;
  new MutationObserver(function () {
    clearTimeout(timer);
    timer = setTimeout(apply, 150);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
