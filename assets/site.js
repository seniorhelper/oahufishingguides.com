(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var b = document.querySelector(".burger"), n = $("nav");
  if (b && n) {
    var shut = function () { n.classList.remove("on"); b.setAttribute("aria-expanded", "false"); };
    b.addEventListener("click", function () { b.setAttribute("aria-expanded", String(n.classList.toggle("on"))); });
    n.addEventListener("click", function (e) { if (e.target.closest("a")) { shut(); } });
    document.addEventListener("click", function (e) { if (!n.contains(e.target) && !b.contains(e.target)) { shut(); } });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && n.classList.contains("on")) { shut(); b.focus(); } });
  }
  /* email addresses are put together here, never written in the page */
  document.querySelectorAll("a.eml").forEach(function (a) { var s = a.getAttribute("data-s"); a.href = "mailto:" + atob(a.getAttribute("data-a")) + String.fromCharCode(64) + atob(a.getAttribute("data-b")) + (s ? "?subject=" + encodeURIComponent(s) : ""); });
  /* copy buttons */
  document.querySelectorAll("[data-copy]").forEach(function (c) {
    var word = c.textContent; c.addEventListener("click", function () {
      var t = $(c.getAttribute("data-copy")), say = function (m) { c.textContent = m; setTimeout(function () { c.textContent = word; }, 2200); };
      var pick = function () { var r = document.createRange(); r.selectNodeContents(t); var s = getSelection(); s.removeAllRanges(); s.addRange(r); say("Selected. Now copy it"); };
      if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(t.innerText).then(function () { say("Copied"); }, pick); } else { pick(); }
    });
  });
  document.querySelectorAll("form[data-lead]").forEach(function (f) {
    var btn = f.querySelector("[type=submit]"), word = btn.textContent;
    f.addEventListener("submit", function () { setTimeout(function () { if (btn.disabled) { btn.textContent = "Sending..."; } }, 0); });
    new MutationObserver(function () { if (!btn.disabled) { btn.textContent = word; } }).observe(btn, { attributes: true, attributeFilter: ["disabled"] });
  });

  /* Season table. 2 = better odds, 1 = around, 0 = hit or miss. Sources are listed on the seasons page. */
  var M = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var F = {
    marlin: ["Blue marlin", "111112222111"], ahi: ["Ahi (yellowfin)", "111112222111"], mahi: ["Mahimahi", "112221112221"],
    ono: ["Ono (wahoo)", "000122222200"], aku: ["Aku (skipjack)", "111112222111"], winter: ["Striped marlin, spearfish, bigeye", "222000000012"]
  };
  function good(m) { return Object.keys(F).filter(function (k) { return F[k][1][m] === "2"; }).map(function (k) { return F[k][0]; }); }
  function list(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join("; ") + "; and " + a[a.length - 1]; }
  function el(tag, text) { var e = document.createElement(tag); e.textContent = text; return e; }

  /* Find your trip */
  var tf = $("trip-form");
  if (tf) {
    var sel = tf.elements, now = new Date().getMonth(); sel.month.value = String(now);
    var go = function () {
      var m = +sel.month.value, who = sel.who.value, want = sel.want.value, stay = sel.stay.value, sea = sel.sea.value;
      var kids = who === "kids", big = want === "marlin", priv = kids || who === "five" || big || sea === "rough";
      var len = big ? "a three-quarter or full day" : "a half day (about 4 hours)";
      if (sea === "rough" || kids) { len = "a half day (about 4 hours), leaving early"; }
      var harbor = { waikiki: "Kewalo Basin", north: m >= 4 && m <= 8 ? "Haleiwa" : "Haleiwa if the swell allows, otherwise Kewalo Basin or the west side", west: "Ko Olina or Waianae", other: "Kewalo Basin, the easiest one to reach from town" }[stay];
      $("t-head").textContent = (priv ? "Private boat" : "Shared boat") + ", " + (len.indexOf("half") > 0 ? "half day" : "longer day");
      var why = kids ? "With kids aboard you want to be able to turn back early, and only a private boat can do that." : who === "five" ? "With five or six people, a private boat can cost less per person than shared seats. Check with the calculator." : big ? "On a private boat you choose to hunt marlin and hold out for it. A shared boat usually fishes for whatever is biting." : sea === "rough" ? "If someone gets sick, a private boat can go home. A shared boat has other people to think about." : "You pay by the seat and take turns on the rods. It is the cheapest way to try it.";
      var ul = $("t-list"), bits = [["Why", why], ["Ask for", len], ["Start with", harbor], ["In season", list(good(m)) + "."]];
      if (big && m !== 5 && m !== 6 && m !== 7 && m !== 8) { bits.push(["Worth knowing", "Blue marlin odds are usually best from June to September. They are caught in other months too."]); }
      if (sea === "rough") { bits.push(["Seasick?", "Ask a pharmacist before the trip. Most remedies need to be taken before you leave the dock."]); }
      ul.textContent = ""; bits.forEach(function (x) { var li = el("li", ""), st = el("strong", x[0] + ": "); li.appendChild(st); li.appendChild(document.createTextNode(x[1])); ul.appendChild(li); });
      var party = { one: "one or two people", four: "three or four people", five: "five or six people", kids: "a family with young kids" }[who];
      $("t-msg").textContent = "Aloha, we are " + party + " looking for " + (priv ? "a private charter" : "seats on a shared charter") + " in " + M[m] + ", " + len.replace(", leaving early", "") + ".\n\n1. What is the total, with taxes and fees?\n2. What do we need to bring, and do we each need a fishing license?\n3. How much of the catch do we take home?\n4. What happens if you or the weather cancel?\n\nMahalo.";
    };
    tf.addEventListener("change", go); tf.addEventListener("submit", function (e) { e.preventDefault(); }); go();
  }

  /* What it costs */
  var cf = $("cost-form");
  if (cf) {
    var usd = function (x) { return "$" + Math.round(x).toLocaleString("en-US"); }, num = function (k, lo, hi) { var v = parseFloat(cf.elements[k].value); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo; };
    var calc = function () {
      var p = Math.round(num("people", 1, 6)), v = Math.min(p, Math.round(num("visitors", 0, 6))), lic = +cf.elements.license.value * v, tip = num("tip", 0, 50) / 100, seat = num("seat", 0, 9999), boat = num("boat", 0, 99999);
      var a = seat * p, c = boat; [["s", a], ["p", c]].forEach(function (r) { var t = r[1] * (1 + tip) + lic; $(r[0] + "-fare").textContent = usd(r[1]); $(r[0] + "-tip").textContent = usd(r[1] * tip); $(r[0] + "-lic").textContent = usd(lic); $(r[0] + "-tot").textContent = usd(t); $(r[0] + "-each").textContent = usd(t / p); });
      var even = seat > 0 ? Math.ceil(boat / seat) : 0, d = Math.abs(a - c) * (1 + tip);
      $("verdict").textContent = a === c ? "They cost the same." : (a < c ? "Shared seats save " : "The private boat saves ") + usd(d) + " in total.";
      $("even").textContent = even && even <= 6 ? "At these prices, a private boat becomes the cheaper choice at " + even + (even === 1 ? " person." : " people.") : "At these prices, shared seats stay cheaper for any group of up to six.";
    };
    cf.addEventListener("input", calc); cf.addEventListener("submit", function (e) { e.preventDefault(); }); calc();
  }

  /* Month planner */
  var pm = $("plan-month");
  if (pm) {
    pm.value = String(new Date().getMonth());
    var show = function () {
      var m = +pm.value, g = [[], [], []]; Object.keys(F).forEach(function (k) { g[+F[k][1][m]].push(F[k][0]); });
      $("p-head").textContent = M[m]; $("p-best").textContent = g[2].length ? list(g[2]) : "No clear favorite this month"; $("p-around").textContent = g[1].length ? list(g[1]) : "None listed"; $("p-miss").textContent = g[0].length ? list(g[0]) : "None listed";
      var sea = m >= 10 || m <= 2 ? "Winter swell hits the north and west shores. Ask which coast looks calmer that week." : m >= 5 && m <= 8 ? "Trade winds are common. Mornings are often the smoother half of the day." : "In-between months. Check the marine forecast the day before."; $("p-sea").textContent = sea;
      document.querySelectorAll(".cal [data-m]").forEach(function (c) { c.classList.toggle("now", +c.getAttribute("data-m") === m); });
    };
    pm.addEventListener("change", show); show();
  }
})();
