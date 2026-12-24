(async () => {
  "use strict";
  const gate = document.getElementById("gate");
  const frame = document.getElementById("sim");
  let active = true;
  const reset = (message) => { active = false; frame.hidden = true; frame.removeAttribute("srcdoc"); gate.hidden = false; gate.textContent = message; };
  try {
    if (!window.AuthClient) throw new Error("auth unavailable");
    const user = await window.AuthClient.requireLogin();
    if (!user) return;
    window.AuthClient.sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") reset("กรุณาเข้าสู่ระบบอีกครั้ง"); });
    const { data, error } = await window.AuthClient.sb.auth.getSession();
    if (error || !data?.session?.access_token) throw new Error("session unavailable");
    if (!active) return;
    gate.textContent = "กำลังโหลดโมเดล CNC จากพื้นที่ส่วนตัว...";
    const response = await fetch("/api/admin/cnc-simulator/b47", {
      headers: { Authorization: "Bearer " + data.session.access_token },
      cache: "no-store", credentials: "same-origin"
    });
    if (response.status === 401) { reset("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่"); return; }
    if (response.status === 403) { reset("เครื่องมือนี้สำหรับ Admin เท่านั้น"); return; }
    if (!response.ok || !response.headers.get("Content-Type")?.includes("application/octet-stream")) throw new Error("model load failed");
    const markup = await response.text();
    if (!active) return;
    if (!markup.startsWith("<!doctype html>")) throw new Error("invalid model payload");
    // The sandboxed isolated document receives no account token or access to the parent.
    frame.addEventListener("load", () => { if (active && !frame.hidden && (document.activeElement === document.body || document.activeElement === frame)) frame.focus(); }, { once: true });
    frame.srcdoc = markup;
    frame.hidden = false;
    gate.hidden = true;
  } catch (_) {
    reset("เปิดเครื่องมือไม่ได้ กรุณารีเฟรชหน้าแล้วลองใหม่");
  }
})();
