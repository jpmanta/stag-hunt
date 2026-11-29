/* "How a call works" on the homepage: a silent film that plays while on screen and pauses when it leaves.
   No controls. The line under it follows the moment. Reduced motion, Reading help's calm mode and Data Saver get the still picture only. */
(function () {
  const box = document.querySelector(".seeit");
  if (!box) return;
  const v = box.querySelector("video");
  const root = document.documentElement;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches || "a11yCalm" in root.dataset ||
    (navigator.connection && navigator.connection.saveData);
  // Fit (Nov 29): the whole section, from "See it work" to the link, fits one screen at any window size, text size
  // or zoom. If it runs taller than the screen, the film shrinks by exactly the overflow.
  const frame = box.querySelector(".seeit-frame");
  const fit = () => {
    frame.style.maxWidth = ""; frame.style.minWidth = "";
    const over = box.getBoundingClientRect().height - innerHeight;
    if (over <= 0) return;
    const f = frame.getBoundingClientRect();
    const scale = f.width / frame.offsetWidth || 1;        // screen pixels per CSS pixel (page zoom)
    const w = (f.height - over - 2) * (1280 / 910) / scale;
    frame.style.minWidth = "0";
    frame.style.maxWidth = Math.max(220, Math.floor(w)) + "px";
  };
  let t; const refit = () => { clearTimeout(t); t = setTimeout(fit, 60); };
  fit(); addEventListener("resize", refit); addEventListener("load", fit);
  if (document.fonts) document.fonts.ready.then(fit);
  new MutationObserver(refit).observe(document.documentElement, { attributes: true });   // Reading help changes
  if (still) return;
  box.classList.add("live");
  const lines = [...box.querySelectorAll(".seeit-caps li")];
  const at = lines.map((li) => +li.dataset.t);
  const show = () => {
    let i = 0;
    while (i + 1 < at.length && v.currentTime >= at[i + 1]) i++;
    lines.forEach((li, j) => li.classList.toggle("on", j === i));
  };
  show();
  v.addEventListener("timeupdate", show);
  v.addEventListener("seeked", show);
  v.src = matchMedia("(max-width: 920px)").matches ? v.dataset.small : v.dataset.src;
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { box.classList.add("in"); v.play().catch(() => {}); } else v.pause();
  }, { threshold: 0.35 }).observe(v);
})();
