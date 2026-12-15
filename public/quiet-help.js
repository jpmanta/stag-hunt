/* quiet-help.js: puts a Reading help button in the page's top menu; it opens the same panel as the corner button. */
(function () {
  function run() {
    var nav = document.querySelector("header nav.toc") || document.querySelector("header nav[aria-label=Main]") || document.querySelector(".home header .in");
    if (!nav || document.querySelector(".nav-help")) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "nav-help"; b.setAttribute("aria-label", "Reading help");
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="4.5" r="1.8"/><path d="M5 8.5c2.3.7 4.6 1 7 1s4.7-.3 7-1M12 9.5V14m0 0-3 6.5M12 14l3 6.5"/></svg><span class="t">Reading help</span>';
    b.addEventListener("click", function (e) { e.stopPropagation(); var t = document.getElementById("a11y-toggle"); if (t) t.click(); });
    var signin = nav.querySelector("[data-signin], .signin");
    if (signin && signin.parentNode === nav) nav.insertBefore(b, signin); else nav.appendChild(b);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else setTimeout(run, 0);
})();
