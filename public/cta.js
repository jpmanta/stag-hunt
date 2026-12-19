/* cta.js: remembers where a press lands so the pigment spreads from there. */
(function () {
  var SEL = ".btn:not(.sm):not(.danger):not(.gbtn),.line-btn,.next,.signin,[data-signin]";
  document.addEventListener("pointerdown", function (e) {
    var b = e.target.closest && e.target.closest(SEL); if (!b) return;
    var r = b.getBoundingClientRect();
    b.style.setProperty("--px", (e.clientX - r.left) + "px"); b.style.setProperty("--py", (e.clientY - r.top) + "px");
    b.classList.remove("press"); void b.offsetWidth; b.classList.add("press");
    setTimeout(function () { b.classList.remove("press"); }, 700);
  });
})();
