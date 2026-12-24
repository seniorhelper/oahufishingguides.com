/* Google Analytics 4, plus phone taps and sent forms as events. */
window.dataLayer = window.dataLayer || [];
function gtag() { dataLayer.push(arguments); }
gtag("js", new Date()); gtag("config", "G-N5E8WK0XYX");
(function () {
  function s(n, p) { try { gtag("event", n, p); } catch (e) { /* ignore */ } }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="tel:"]');
    if (a) { s("phone_click", { phone_number: a.getAttribute("href").slice(4), link_text: (a.textContent || "").trim().slice(0, 60) }); }
  }, true);
  document.addEventListener("submit", function (e) { var f = e.target; if (f && f.matches && f.matches("form[data-lead]")) { s("generate_lead", { form_id: f.id || "form" }); } }, true);
})();
