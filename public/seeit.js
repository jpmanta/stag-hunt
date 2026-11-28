/* "How a call works" on the homepage.
   The clip plays silently while it is on screen and pauses when it leaves.
   Each caption line is written in the page; this only shows the one that matches the moment.
   Reduced motion, Reading help's calm mode and Data Saver get the still picture with a play button. */
(function () {
  const box = document.querySelector(".seeit");
  if (!box) return;
  box.classList.add("live");
  const v = box.querySelector("video");
  const lines = [...box.querySelectorAll(".seeit-caps li")];
  const at = lines.map((li) => +li.dataset.t);

  const show = () => {
    let i = 0;
    while (i + 1 < at.length && v.currentTime >= at[i + 1]) i++;
    lines.forEach((li, j) => li.classList.toggle("on", j === i));
  };
  show();

  const src = matchMedia("(max-width: 920px)").matches ? v.dataset.small : v.dataset.src;
  v.src = src;
  v.addEventListener("timeupdate", show);
  v.addEventListener("seeked", show);

  const root = document.documentElement;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches || "a11yCalm" in root.dataset ||
    (navigator.connection && navigator.connection.saveData);
  if (still) { v.controls = true; return; }

  new IntersectionObserver(([e]) => {
    e.isIntersecting ? v.play().catch(() => {}) : v.pause();
  }, { threshold: 0.4 }).observe(v);
})();
