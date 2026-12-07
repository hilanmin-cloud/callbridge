/* TamoCall 가격 표시 보조 (price.js)
 * 1) 화면의 원화 금액(₩9,900 등)을 translate="no"로 감싸 브라우저 자동 번역이 숫자를 바꾸지 못하게 한다.
 * 2) 페이지 언어에 맞춰 원화 옆에 그 나라 통화의 참고 금액을 붙인다.
 *    ja → 円, zh-Hant → NT$, zh-Hans → 元, en → US$, ko → 표시 안 함
 *    환율은 하루 한 번 받아 브라우저에 12시간 저장한다. 못 받으면 참고 금액은 붙이지 않는다(원화만 표시).
 * <body data-fx="off"> 이면 번역 방지만 하고 참고 금액은 붙이지 않는다(약관 등).
 * 실제 청구는 항상 원화(나이스페이) 또는 US$ 고정가(PayPal)이며, 참고 금액은 안내용이다.
 */
(function () {
  "use strict";
  var KEY = "tc-fx", TTL = 12 * 3600 * 1000;
  var URLS = [
    "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/krw.min.json",
    "https://latest.currency-api.pages.dev/v1/currencies/krw.min.json"
  ];
  var CUR = {
    ja: { code: "jpy", fmt: function (n) { return "（約" + Math.round(n).toLocaleString("ja-JP") + "円）"; }, note: "円は参考金額です。実際のご請求は韓国ウォン（KRW）、PayPalの場合は米ドル固定額です。" },
    "zh-Hant": { code: "twd", fmt: function (n) { return "（約 NT$" + Math.round(n).toLocaleString("zh-TW") + "）"; }, note: "新台幣金額僅供參考，實際以韓元（KRW）計價；PayPal 為固定美元金額。" },
    "zh-Hans": { code: "cny", fmt: function (n) { return "（约 " + Math.round(n).toLocaleString("zh-CN") + " 元）"; }, note: "人民币金额仅供参考，实际以韩元（KRW）计价；PayPal 为固定美元金额。" },
    en: { code: "usd", fmt: function (n) { return " (≈ US$" + n.toFixed(2) + ")"; }, note: "Amounts in US$ are approximate. You are charged in Korean won (KRW), or a fixed US$ price with PayPal." }
  };
  var RE = /₩\s?\d{1,3}(?:,\d{3})*(?:\.\d+)?/g;
  var rates = null;

  function lang() {
    var l = (document.documentElement.lang || "").toLowerCase();
    if (l.indexOf("zh") === 0) return (l.indexOf("hans") > -1 || l === "zh-cn") ? "zh-Hans" : "zh-Hant";
    if (l.indexOf("ja") === 0) return "ja";
    if (l.indexOf("en") === 0) return "en";
    return "ko";
  }
  function fxOff() { return document.body && document.body.getAttribute("data-fx") === "off"; }

  function fxText(krwText) {
    if (fxOff() || !rates) return "";
    var c = CUR[lang()];
    if (!c || !rates[c.code]) return "";
    var krw = Number(krwText.replace(/[^\d.]/g, ""));
    if (!krw) return "";
    return c.fmt(krw * rates[c.code]);
  }

  function skip(node) {
    for (var p = node.parentNode; p && p !== document.body; p = p.parentNode) {
      var t = p.nodeName;
      if (t === "SCRIPT" || t === "STYLE" || t === "TEXTAREA" || t === "INPUT" || t === "OPTION" || t === "TITLE") return true;
      if (p.classList && (p.classList.contains("tc-krw") || p.classList.contains("tc-fx"))) return true;
    }
    return false;
  }

  function wrap(root) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), list = [], n;
    while ((n = walker.nextNode())) { RE.lastIndex = 0; if (RE.test(n.nodeValue) && !skip(n)) list.push(n); }
    list.forEach(function (node) {
      var text = node.nodeValue, frag = document.createDocumentFragment(), last = 0, m;
      RE.lastIndex = 0;
      while ((m = RE.exec(text))) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        var k = document.createElement("span");
        k.className = "tc-krw"; k.setAttribute("translate", "no"); k.textContent = m[0];
        frag.appendChild(k);
        last = m.index + m[0].length;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      var parent = node.parentNode;
      parent.replaceChild(frag, node);
      // 버튼처럼 flex 상자 안이면 글자 사이 띄어쓰기가 사라지고 줄이 어긋나므로 한 덩어리로 묶는다
      try {
        var d = getComputedStyle(parent).display;
        if (/flex|grid/.test(d) && !(parent.firstElementChild && parent.firstElementChild.classList.contains("tc-line"))) {
          var line = document.createElement("span");
          line.className = "tc-line";
          while (parent.firstChild) line.appendChild(parent.firstChild);
          parent.appendChild(line);
        }
      } catch (e) {}
    });
  }

  function fx() {
    Array.prototype.forEach.call(document.querySelectorAll(".tc-fx"), function (e) { e.remove(); });
    var c = CUR[lang()];
    Array.prototype.forEach.call(document.querySelectorAll(".tc-krw"), function (k) {
      // 결제 버튼 안처럼 이미 US$ 금액이 함께 적힌 곳은 참고 금액을 붙이지 않는다
      var host = k.parentNode && k.parentNode.textContent || "";
      if (/US\$/.test(host)) return;
      var t = fxText(k.textContent);
      if (!t) return;
      var s = document.createElement("span");
      s.className = "tc-fx"; s.setAttribute("translate", "no");
      if (c) s.title = c.note;
      s.textContent = t;
      k.parentNode.insertBefore(s, k.nextSibling);
    });
    var note = document.getElementById("tcFxNote");
    if (note) note.textContent = (c && document.querySelector(".tc-fx")) ? c.note : "";
  }

  var busy = false, timer = null;
  function run() {
    if (busy) return;
    busy = true;
    try { wrap(document.body); fx(); } catch (e) {}
    setTimeout(function () { busy = false; }, 0);
  }
  function later() { clearTimeout(timer); timer = setTimeout(run, 60); }

  function loadRates() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY) || "null");
      if (c && c.r && Date.now() - c.t < TTL) { rates = c.r; return Promise.resolve(); }
    } catch (e) {}
    var i = 0;
    function next() {
      if (i >= URLS.length) return Promise.resolve();
      return fetch(URLS[i++], { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          var r = j && j.krw;
          if (r && r.jpy && r.usd) {
            rates = { jpy: r.jpy, twd: r.twd, cny: r.cny, usd: r.usd };
            try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), r: rates })); } catch (e) {}
          } else return next();
        }).catch(next);
    }
    return next();
  }

  function start() {
    var st = document.createElement("style");
    st.textContent = ".tc-fx{font-size:.78em;font-weight:500;opacity:.72;white-space:nowrap;margin-left:.15em}.tc-krw{white-space:nowrap}.tc-line{display:inline;text-align:center}";
    document.head.appendChild(st);
    run();
    loadRates().then(later);
    new MutationObserver(function (muts) {
      if (busy) return;
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === "attributes" || m.type === "characterData" || m.addedNodes.length) { later(); return; }
      }
    }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["lang"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
