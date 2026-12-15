// The phone menu on every page but the homepage, which has its own. It copies the links already in the header.
(function () {
  var bar = document.querySelector("body > header > div.in"), nav = bar && bar.querySelector("nav.toc");
  if (!nav || bar.querySelector(".menu")) return;
  var b = document.createElement("button"), m = document.createElement("nav");
  b.className = "menu"; b.type = "button"; b.setAttribute("aria-label", "Menu"); b.setAttribute("aria-expanded", "false"); b.setAttribute("aria-controls", "mnav");
  b.innerHTML = "<span></span><span></span>";
  m.className = "mnav"; m.id = "mnav"; m.hidden = true; m.setAttribute("aria-label", "Main");
  m.innerHTML = nav.innerHTML;
  bar.appendChild(b); bar.parentNode.appendChild(m);
  b.addEventListener("click", function () { var o = b.getAttribute("aria-expanded") !== "true"; b.setAttribute("aria-expanded", String(o)); m.hidden = !o; });
})();
