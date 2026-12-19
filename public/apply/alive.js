/* The apply form answers back.
   Every answer gets a small gold check, the section you are in gets a gold ring and its number turns to a check once its required answers are in,
   a thin gold line at the top and a quiet pill at the bottom show how much is left, and parts of the form
   rise in as they reach the screen. It only reads the form; what is sent is unchanged. Loaded by /apply only. */
(function () {
  const f = document.getElementById("aform"); if (!f) return;
  const root = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const shown = (el) => !el.closest("[hidden]");
  // Same test as the Send check (a non-empty answer), plus a real address for email.
  const filled = (el) => el.type === "checkbox" ? el.checked : el.value.trim() !== "" && (el.type !== "email" || el.checkValidity());
  const fields = [...f.querySelectorAll("input:not([type=hidden]):not(.hp),select,textarea")];
  const holder = (el) => el.type === "checkbox" ? el.closest("label") : el.closest("div:not(.cgrid)");

  const bar = document.createElement("div"); bar.className = "aprog"; bar.setAttribute("aria-hidden", "true"); bar.innerHTML = "<i></i>";
  const pill = document.createElement("button"); pill.type = "button"; pill.className = "aleft"; pill.setAttribute("aria-live", "polite");
  document.body.append(bar, pill);
  pill.onclick = () => {
    const next = fields.find((el) => el.required && shown(el) && !filled(el));
    const to = next || f.querySelector("[type=submit]");
    to.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
    setTimeout(() => to.focus({ preventScroll: true }), calm ? 0 : 450);
  };

  // Each section: its heading and what follows it, up to the next heading.
  const sections = [...f.querySelectorAll("h2")].map((h) => {
    const box = [], start = h.parentElement.id === "vidpart" ? h.parentElement : h;
    if (start !== h) box.push(...[...start.children].filter((x) => x !== h));
    let el = start.nextElementSibling;
    while (el && el.tagName !== "H2" && el.id !== "vidpart") { box.push(el); el = el.nextElementSibling; }
    return { h, box };
  });
  const inputsOf = (box) => box.flatMap((el) => el.matches("input,select,textarea") ? [el] : [...el.querySelectorAll("input,select,textarea")]);

  let last = "";
  function update() {
    fields.forEach((el) => { const w = holder(el); if (w && w !== f) w.classList.toggle("aok", filled(el) && !(el.type === "checkbox")); });
    const need = fields.filter((el) => el.required && shown(el)), done = need.filter(filled).length, left = need.length - done;
    bar.firstChild.style.transform = "scaleX(" + (need.length ? done / need.length : 0) + ")";
    pill.classList.toggle("ready", left === 0);
    const t = left === 0 ? "Ready to send" : left === 1 ? "1 answer left" : left + " answers left";
    if (t !== last) { pill.textContent = t; last = t; }
    sections.forEach(({ h, box }) => {
      const req = inputsOf(box).filter((el) => el.required && shown(el));
      // A section with no required questions (some raise types) counts once anything in it is answered.
      const done = req.length ? req.every(filled) : inputsOf(box).some((el) => shown(el) && el.type !== "checkbox" && filled(el));
      h.classList.toggle("adone", done);
    });
  }
  // The section you are in gets a gold ring.
  f.addEventListener("focusin", (e) => {
    const s = sections.find(({ h, box }) => h.contains(e.target) || box.some((el) => el.contains(e.target)));
    sections.forEach(({ h }) => h.classList.toggle("acur", !!s && s.h === h));
  });
  f.addEventListener("input", update); f.addEventListener("change", update);
  // The interviewer and the raise-type switch fill or hide fields from script, which fires no input event.
  new MutationObserver(update).observe(f, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
  setInterval(update, 1500);
  update();

  // The line shows while the form is on screen; the pill too, until the Send button itself is in view.
  if ("IntersectionObserver" in window) {
    let inForm = false, atSend = false;
    const show = () => { const on = inForm && !root.classList.contains("hideform"); bar.classList.toggle("on", on); pill.classList.toggle("on", on && !atSend); };
    new IntersectionObserver(([e]) => { inForm = e.isIntersecting; show(); }, { rootMargin: "-25% 0px -10% 0px" }).observe(f);
    new IntersectionObserver(([e]) => { atSend = e.isIntersecting; show(); }).observe(f.querySelector("[type=submit]"));
  }

  // Parts of the form rise in as they reach the screen.
  if (!calm && "IntersectionObserver" in window) {
    const items = [...f.children].filter((el) => !el.matches("input[type=hidden],input.hp,style,script"));
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("ain"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -6% 0px" });
    items.forEach((el) => { if (el.getBoundingClientRect().top > innerHeight) { el.classList.add("arv"); io.observe(el); } });
  }
})();
