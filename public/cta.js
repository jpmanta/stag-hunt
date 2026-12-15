/* cta.js: remembers where a press lands so the pigment spreads from there, and paints each button's underline in
   the first time it scrolls into view. */
(function () {
  var SEL = ".btn:not(.sm):not(.danger):not(.gbtn),.line-btn,.next,.signin,[data-signin]";
  document.addEventListener("pointerdown", function (e) {
    var b = e.target.closest && e.target.closest(SEL); if (!b) return;
    var r = b.getBoundingClientRect();
    b.style.setProperty("--px", (e.clientX - r.left) + "px"); b.style.setProperty("--py", (e.clientY - r.top) + "px");
    b.classList.remove("press"); void b.offsetWidth; b.classList.add("press");
    setTimeout(function () { b.classList.remove("press"); }, 700);
  });
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  function run() {
    var els = Array.prototype.filter.call(document.querySelectorAll(SEL), function (b) { var r = b.getBoundingClientRect(); return r.top > innerHeight * .9 && r.width > 0; });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e, i) { if (!e.isIntersecting) return; var b = e.target; io.unobserve(b);
        b.style.setProperty("--cta-d", (i * .08) + "s"); b.classList.add("cta-wait");
        setTimeout(function () { b.classList.remove("cta-wait"); }, 1100 + i * 80); });
    }, { threshold: .6 });
    els.forEach(function (b) { io.observe(b); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
})();
