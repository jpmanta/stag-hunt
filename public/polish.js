/* Polish: mark the page once it has scrolled, so the header's hairline can fade in. */
(function(){var r=document.documentElement,f=function(){r.classList.toggle("scrolled",scrollY>8)};f();addEventListener("scroll",f,{passive:true});})();

/* Native dropdown menus open in the browser's own
   grey and blue and can't be styled, so each <select> on the public pages gets a cream, navy and gold menu.
   The real <select> stays in the form (hidden) and remains the source of truth: forms, validation and change
   events work as before. Keyboard: arrows, Home/End, Enter/Space, Escape, Tab and type-to-find. */
(function () {
  if (!document.querySelector || document.getElementById("view")) return;   // the members' app has its own
  var n = 0;
  function closeAll(except) { document.querySelectorAll(".cs.open").forEach(function (w) { if (w !== except && w._close) w._close(); }); }
  function labelText(sel) {
    if (sel.getAttribute("aria-label")) return sel.getAttribute("aria-label");
    var l = sel.id && document.querySelector('label[for="' + sel.id + '"]');
    if (!l) { l = sel.closest("label"); if (l) { var sp = l.querySelector("span"); return (sp || l).textContent.trim(); } }
    return l ? l.textContent.trim() : "";
  }
  function build(sel) {
    if (sel.dataset.cs || sel.multiple || sel.size > 1) return;
    sel.dataset.cs = "1"; n++;
    var wrap = document.createElement("span"); wrap.className = "cs pubcs";
    sel.parentNode.insertBefore(wrap, sel); wrap.appendChild(sel);
    sel.classList.add("cs-native"); sel.tabIndex = -1; sel.setAttribute("aria-hidden", "true");
    var btn = document.createElement("button"), menu = document.createElement("div"), mid = "csm" + n;
    btn.type = "button"; btn.className = "cs-btn";
    btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", mid);
    var name = labelText(sel); if (name) btn.setAttribute("aria-label", name);
    menu.className = "cs-menu"; menu.id = mid; menu.setAttribute("role", "listbox"); menu.tabIndex = -1; menu.hidden = true;
    if (name) menu.setAttribute("aria-label", name);
    wrap.appendChild(btn); wrap.appendChild(menu);
    var idx = 0, typed = "", typedAt = 0;
    function sync() {
      var o = sel.options[sel.selectedIndex];
      btn.textContent = o ? o.text : "";
      btn.classList.toggle("ph", !o || o.value === ""); if (o && o.value !== "") btn.classList.remove("bad");
      btn.disabled = sel.disabled; wrap.hidden = sel.hidden;
      if (name) btn.setAttribute("aria-label", name + ": " + (o ? o.text : ""));
    }
    function paint() {
      var els = menu.querySelectorAll(".cs-opt");
      els.forEach(function (el, i) { el.classList.toggle("kb", i === idx); });
      if (els[idx]) { btn.setAttribute("aria-activedescendant", els[idx].id); els[idx].scrollIntoView({ block: "nearest" }); }
    }
    function choose(i) {
      var changed = i !== sel.selectedIndex;
      sel.selectedIndex = i; sync(); close(); btn.focus();
      if (changed) { sel.dispatchEvent(new Event("input", { bubbles: true })); sel.dispatchEvent(new Event("change", { bubbles: true })); }
    }
    function open() {
      closeAll(wrap); menu.textContent = "";
      Array.prototype.forEach.call(sel.options, function (o, i) {
        var d = document.createElement("div");
        d.className = "cs-opt" + (i === sel.selectedIndex ? " on" : "") + (o.disabled ? " off" : "");
        d.id = mid + "-" + i; d.setAttribute("role", "option"); d.setAttribute("aria-selected", i === sel.selectedIndex ? "true" : "false");
        d.textContent = o.text;
        d.addEventListener("mousedown", function (e) { e.preventDefault(); });
        d.addEventListener("click", function () { if (!o.disabled) choose(i); });
        d.addEventListener("mouseenter", function () { idx = i; paint(); });
        menu.appendChild(d);
      });
      idx = Math.max(0, sel.selectedIndex);
      menu.hidden = false; wrap.classList.add("open"); btn.setAttribute("aria-expanded", "true"); paint();
    }
    function close() { menu.hidden = true; wrap.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); btn.removeAttribute("aria-activedescendant"); }
    function step(d) { var c = sel.options.length, i = idx; for (var k = 0; k < c; k++) { i = Math.min(c - 1, Math.max(0, i + d)); if (!sel.options[i].disabled) break; } idx = i; paint(); }
    btn.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); menu.hidden ? open() : close(); });
    btn.addEventListener("keydown", function (e) {
      var c = sel.options.length, k = e.key;
      if (k === "ArrowDown" || k === "ArrowUp") { e.preventDefault(); if (menu.hidden) open(); else step(k === "ArrowDown" ? 1 : -1); }
      else if ((k === "Home" || k === "End") && !menu.hidden) { e.preventDefault(); idx = k === "Home" ? 0 : c - 1; paint(); }
      else if ((k === "Enter" || k === " ") && !menu.hidden) { e.preventDefault(); if (!sel.options[idx].disabled) choose(idx); }
      else if (k === "Escape" && !menu.hidden) { e.preventDefault(); close(); }
      else if (k === "Tab") close();
      else if (k.length === 1 && /\S/.test(k) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        var now = Date.now(); typed = (now - typedAt > 700 ? "" : typed) + k.toLowerCase(); typedAt = now;
        for (var j = 0; j < c; j++) { var t = (idx + (typed.length === 1 ? 1 : 0) + j) % c; if (sel.options[t].text.toLowerCase().indexOf(typed) === 0) { if (menu.hidden) { sel.selectedIndex = t; sync(); sel.dispatchEvent(new Event("change", { bubbles: true })); } else { idx = t; paint(); } break; } }
      }
    });
    // Anything that focuses the hidden <select> (a label click, form validation) lands on the button.
    sel.addEventListener("focus", function () { btn.focus(); });
    sel.focus = function () { btn.focus(); };
    sel.addEventListener("mousedown", function (e) { e.preventDefault(); btn.focus(); open(); });
    // A click on the field's label opens the themed menu, never the browser's own.
    var lab = sel.id && document.querySelector('label[for="' + sel.id + '"]');
    if (lab) lab.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); if (!btn.disabled) { btn.focus(); if (menu.hidden) open(); } });
    sel.addEventListener("change", sync);
    sel.addEventListener("invalid", function () { btn.classList.add("bad"); });
    // Page scripts set .value or .selectedIndex without a change event; keep the button in step.
    ["value", "selectedIndex"].forEach(function (p) {
      var d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, p);
      Object.defineProperty(sel, p, { configurable: true, get: function () { return d.get.call(this); }, set: function (v) { d.set.call(this, v); sync(); } });
    });
    new MutationObserver(sync).observe(sel, { attributes: true, attributeFilter: ["disabled", "hidden"], childList: true, subtree: true });
    wrap._close = close;
    sync();
  }
  function all() { document.querySelectorAll("select").forEach(build); }
  document.addEventListener("click", function (e) { if (!e.target.closest || !e.target.closest(".cs")) closeAll(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", all); else all();
  var t; new MutationObserver(function () { clearTimeout(t); t = setTimeout(all, 40); }).observe(document.body, { childList: true, subtree: true });
})();

/* Sliders fill gold up to the handle (style.css draws them). Keeps --p in step with the value;
   pages that set it themselves (Pricing) still win, since they set it after each change. */
(function () {
  function fill(r) { var lo = +r.min || 0, hi = r.max === "" ? 100 : +r.max, v = +r.value; r.style.setProperty("--p", ((v - lo) / ((hi - lo) || 1)) * 100 + "%"); }
  function all() { document.querySelectorAll('input[type="range"]').forEach(fill); }
  document.addEventListener("input", function (e) { if (e.target && e.target.type === "range") fill(e.target); }, true);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", all); else all();
  addEventListener("load", all);
})();
