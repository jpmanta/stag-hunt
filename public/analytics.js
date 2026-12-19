// PostHog product analytics, on public pages only. Cookieless: nothing is stored in the visitor's
// browser and PostHog counts unique visitors with a daily hash it can't reverse. Input values are never sent.
// Open any page with ?analytics=off once to leave your own visits out (?analytics=on undoes it).
(function () {
  window.shTrack = function (name, props) {
    if (window.posthog && window.posthog.capture) window.posthog.capture(name, props);
  };
  var KEY = "phc_CybKd3be2Q3goQA6gp4z3RmHXrSRNNvDe824oMhveMQP";
  var HOST = location.origin + "/hearth";
  try {
    var flag = new URLSearchParams(location.search).get("analytics");
    if (flag === "off") localStorage.setItem("sh-analytics-off", "1");
    if (flag === "on") localStorage.removeItem("sh-analytics-off");
    if (localStorage.getItem("sh-analytics-off")) return;
  } catch (e) {}

  // PostHog's loader snippet (posthog.com/docs/libraries/js), unchanged.
  !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],Object.defineProperty(u,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e}}),Object.defineProperty(u.people,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(){return u.toString(1)+".people (stub)"}}),o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagResult isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted markUserActivity captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);

  window.posthog.init(KEY, {
    api_host: HOST,
    ui_host: "https://us.posthog.com",
    defaults: "2026-08-30",
    cookieless_mode: "always",
    person_profiles: "never",
    disable_session_recording: true,
    disable_surveys: true,
  });

  // Named events for the moments that matter, so funnels don't depend on autocapture selectors.
  var page = location.pathname;
  var CLICKS = [
    [/^\/apply\/?$/, "apply_click"],
    [/^\/login/, "join_click"],
    [/^\/pricing\/?/, "pricing_click"],
    [/^\/contact\/?/, "contact_click"],
  ];
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || a.origin !== location.origin) return;
    for (var i = 0; i < CLICKS.length; i++) {
      if (CLICKS[i][0].test(a.pathname)) {
        window.shTrack(CLICKS[i][1], { from: page, to: a.pathname + a.hash, label: (a.textContent || "").trim().slice(0, 60) });
        return;
      }
    }
  }, true);

  // Media events don't bubble, so listen in the capture phase.
  var seen = {};
  function videoName(v) {
    var src = v.currentSrc || (v.querySelector("source") || {}).src || "";
    return src.split("/").pop().split("?")[0] || "unknown";
  }
  function once(v, step) {
    var name = videoName(v), key = name + ":" + step;
    if (seen[key]) return;
    seen[key] = 1;
    var props = { video: name, from: page };
    window.shTrack("video_" + step, props);
  }
  document.addEventListener("play", function (e) {
    if (e.target.tagName === "VIDEO") once(e.target, "play");
  }, true);
  document.addEventListener("timeupdate", function (e) {
    var v = e.target;
    if (v.tagName === "VIDEO" && v.duration && v.currentTime / v.duration >= 0.5) once(v, "half");
  }, true);
  document.addEventListener("ended", function (e) {
    if (e.target.tagName === "VIDEO") once(e.target, "finish");
  }, true);

  // First touch on the application form. Only the field's name is sent, never what was typed.
  document.addEventListener("focusin", function (e) {
    var form = e.target.form;
    if (!form || form.id !== "aform" || seen.applyStart) return;
    seen.applyStart = 1;
    window.shTrack("application_started", { field: e.target.name || e.target.id || "" });
  });
})();
