/* The film at the top of the homepage.
   Phones get the smaller file. Reduced motion, Reading help's calm mode and Data Saver get the still picture.
   Until the film exists (data-film="ready" on .hero) the section stays plain navy. */
(function () {
  const root = document.documentElement;
  const hero = document.querySelector(".hero");
  if (!hero || getComputedStyle(hero).display === "none") return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches || "a11yCalm" in root.dataset;

  // The arrow glides down to the homepage.
  const home = document.getElementById("home");
  hero.querySelector(".hero-down").addEventListener("click", (e) => {
    e.preventDefault();
    home.scrollIntoView({ behavior: still ? "auto" : "smooth" });
  });

  // The film, when there is one.
  const v = hero.querySelector("video");
  const d = hero.dataset;
  let film = false;
  if (d.film === "ready" && !still && !(navigator.connection && navigator.connection.saveData)) {
    const add = (src, type) => v.appendChild(Object.assign(document.createElement("source"), { src, type }));
    if (matchMedia("(max-width: 920px)").matches) add(d.small, "video/mp4");
    else { add(d.webm, "video/webm"); add(d.mp4, "video/mp4"); }
    v.addEventListener("playing", () => v.classList.add("on"), { once: true });
    film = true;
  }

  // While the film is on screen it plays, the browser bar is navy, and the header's hairline waits.
  const bar = document.querySelector('meta[name="theme-color"]');
  const light = bar.content;
  let was;
  const sync = () => {
    const bottom = hero.getBoundingClientRect().bottom;
    root.classList.toggle("in-film", bottom > -8);
    const on = bottom > 1;
    if (on === was) return;
    was = on;
    bar.content = on ? "#14244A" : light;
    // Dec 2: the film plays once and stays on the stag; scrolling back never restarts it.
    if (film && !v.ended) on ? v.play().catch(() => {}) : v.pause();
  };
  sync();
  addEventListener("scroll", sync, { passive: true });
  addEventListener("resize", sync);
})();
