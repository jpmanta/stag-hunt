/* Dec 14: the founder email door, shared by /apply and /apply/mine. Loaded right after the #gate card (no defer),
   so the page is gated before it paints. Pages listen for the "sh-pass" event to use the confirmed email. */
/* Dec 14 (Jonathan: "you have to be a member to even use Y Combinator, right?"): the interview and the form open only
   after the founder confirms their email with a 6-digit code. The signed pass lives on this device for 30 days and is
   sent as X-Founder-Pass; the server checks it (src/founder-pass.js). */
(function () {
  const KEY = "sh_fpass", root = document.documentElement, msg = document.getElementById("g-msg");
  let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
  const open = (p) => {
    window.shPass = p.pass; window.shPassEmail = p.email; root.classList.remove("gated");
    document.dispatchEvent(new CustomEvent("sh-pass", { detail: p }));
  };
  window.shNeedEmail = () => { try { localStorage.removeItem(KEY); } catch (e) {} window.shPass = null; root.classList.add("gated"); document.getElementById("gate").scrollIntoView({ block: "center" }); };
  if (saved && saved.pass) (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", () => open(saved)) : open(saved)); else root.classList.add("gated");
  let id = null;
  const post = async (url, body) => { const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.message || "Something went wrong. Please try again."); return d; };
  const say = (t, err) => { msg.textContent = t; msg.className = "ahint" + (err ? " err" : ""); };
  document.getElementById("g-a").addEventListener("submit", async (e) => {
    e.preventDefault(); const btn = e.target.querySelector("button"), email = document.getElementById("g-email").value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return say("Add a valid email.", true);
    btn.disabled = true; say("Sending…");
    const fs = new URLSearchParams(location.search).get("firm");
    try { id = (await post("/api/founder/code", { email, back: location.pathname === "/apply/mine/" ? "/apply/mine/" : "/apply/" + (fs && /^[a-z0-9-]{1,40}$/.test(fs) ? "?firm=" + fs : "") })).id; document.getElementById("g-b").hidden = false; say("Check your inbox for the code. It works for 30 minutes."); document.getElementById("g-code").focus(); }
    catch (err) { say(err.message, true); } finally { btn.disabled = false; }
  });
  // Dec 14: the email's button lands here with #fc=<id>.<code>; it is checked at once and wiped from the address bar.
  addEventListener("hashchange", () => { if (/^#fc=/.test(location.hash)) location.reload(); });
  const fc = /^#fc=([0-9a-f-]{36})\.(\d{6})$/.exec(location.hash);
  if (fc) {
    history.replaceState(null, "", location.pathname + location.search);
    post("/api/founder/verify", { id: fc[1], code: fc[2] }).then((d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (x) {} open(d); })
      .catch((err) => { if (!window.shPass) say(err.message + " You can also type your email again below.", true); });
  }
  // Dec 14 (Jonathan: "like iMessage, it can auto fill"): the box asks for a one-time code (autocomplete), so iPhones
  // and Macs offer the code from Mail above the keyboard; once six digits are in, it continues by itself.
  const codeBox = document.getElementById("g-code");
  codeBox.addEventListener("input", () => { codeBox.value = codeBox.value.replace(/\D/g, "").slice(0, 6); if (codeBox.value.length === 6) document.getElementById("g-b").requestSubmit(); });
  document.getElementById("g-b").addEventListener("submit", async (e) => {
    e.preventDefault(); const btn = e.target.querySelector("button");
    btn.disabled = true; say("Checking…");
    try { const d = await post("/api/founder/verify", { id, code: document.getElementById("g-code").value });
      try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (x) {} say(""); open(d); }
    catch (err) { if (!fromOtherTab()) say(err.message, true); } finally { btn.disabled = false; }
  });
  // Dec 14 (Jonathan's test: "That code has expired" right after a fresh code): the email's button opens a new tab,
  // which uses the code up and signs in there. This tab then follows: the pass is shared on the device.
  function fromOtherTab() { let p = null; try { p = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (x) {} if (!p || !p.pass) return false; say(""); open(p); return true; }
  addEventListener("storage", (e) => { if (e.key === KEY && e.newValue && root.classList.contains("gated")) fromOtherTab(); });
})();
