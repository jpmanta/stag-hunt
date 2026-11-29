/* "How a call works" on the homepage: a silent film that plays while on screen and pauses when it leaves.
   No controls. The line under it follows the moment. Reduced motion, Reading help's calm mode and Data Saver get the still picture only. */
(function () {
  const box = document.querySelector(".seeit");
  if (!box) return;
  const v = box.querySelector("video");
  const root = document.documentElement;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches || "a11yCalm" in root.dataset ||
    (navigator.connection && navigator.connection.saveData);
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
