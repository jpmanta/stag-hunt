/* Dec 14 (Jonathan: "fun names", "Yes, the moon names"): founder seasons are named for their full moons, with the
   homepage dial's own icons: Winter is the Wolf Moon, Spring the Flower Moon, Summer the Buck Moon (when stags grow
   their antlers) and Fall the Hunter's Moon. The stored season stays "Fall 2026"; only the label changes.
   Used by /apply/mine and the members' app. */
(function () {
  const ICON = {
    Winter: '<path d="M0-34V34M-29-17L29 17M-29 17L29-17"/><path d="M-8-26L0-18L8-26M-8 26L0 18L8 26M-26-6L-16-9L-19-19M26 6L16 9L19 19M-26 6L-16 9L-19 19M26-6L16-9L19-19"/>',
    Spring: '<path d="M0 30V-6M0 4C-4-14-18-22-30-20C-28-6-16 2 0 4M0-6C4-22 16-30 28-28C26-14 14-6 0-6"/>',
    Summer: '<circle r="14"/><path d="M0-24V-34M0 24V34M-24 0H-34M24 0H34M-17-17L-24-24M17 17L24 24M-17 17L-24 24M17-17L24-24"/>',
    Fall: '<path d="M0 32V-30M0-30C22-14 22 14 0 22C-22 14-22-14 0-30M0-10L10-18M0 4L12-4M0-10L-10-18M0 4L-12-4"/>',
  };
  const NAME = { Winter: "Wolf Moon", Spring: "Flower Moon", Summer: "Buck Moon", Fall: "Hunter's Moon" };
  const split = (s) => { const [n, y] = String(s || "").split(" "); return NAME[n] ? [n, y] : null; };
  window.shMoonName = (s) => { const p = split(s); return p ? `${NAME[p[0]]} ${p[1]}` : String(s || ""); };
  window.shMoon = (s) => {
    const p = split(s); if (!p) return "";
    return `<span class="moon" title="${p[0]} ${p[1]}"><svg viewBox="-38 -38 76 76" aria-hidden="true" focusable="false">${ICON[p[0]]}</svg>` +
      `<span class="moon-n">${NAME[p[0]]} ${p[1]}</span><span class="moon-s">${p[0]}</span></span>`;
  };
  const css = document.createElement("style");
  css.textContent = ".moon{display:inline-flex;align-items:center;gap:7px;vertical-align:middle}" +
    ".moon svg{width:15px;height:15px;flex:none;fill:none;stroke:var(--gold-ink,#8A6D2F);stroke-width:4;stroke-linecap:round}" +
    ".moon-n{font:600 11px/1 var(--sans,system-ui);letter-spacing:.14em;text-transform:uppercase;color:var(--gold-ink,#8A6D2F)}" +
    ".moon-s{font:400 11px/1 var(--sans,system-ui);letter-spacing:.06em;color:var(--faint,#6B6E79)}" +
    ".moon-s::before{content:'\\00B7';margin-right:7px}";
  document.head.appendChild(css);
})();
