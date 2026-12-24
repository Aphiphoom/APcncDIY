(async () => {
 "use strict";
 const gate = document.getElementById("gate");
 const frame = document.getElementById("sim");
 const reset = message => { frame.hidden = true; frame.removeAttribute("srcdoc"); gate.hidden = false; gate.textContent = message; };
 try {
   gate.textContent = "กำลังโหลดโมเดล CNC...";
   // Public demo only; no login, token, or account cookies are passed to the model endpoint.
   const response=await fetch("/api/cnc-simulator/public?v=2",{cache:"default",credentials:"omit"});
   if(!response.ok || !response.headers.get("Content-Type")?.includes("application/octet-stream"))throw Error("model load failed");
   const markup=await response.text();
   if(!markup.startsWith("<!doctype html>"))throw Error("invalid model payload");
   frame.addEventListener("load", () => { if (!frame.hidden && (document.activeElement === document.body || document.activeElement === frame)) frame.focus(); }, { once: true });
   frame.srcdoc=markup;
   frame.hidden=false;
   gate.hidden=true;
 } catch (_) { reset("เปิดเครื่องมือไม่ได้ กรุณารีเฟรชหน้าแล้วลองใหม่"); }
})();
