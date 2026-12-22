/* TamoCall 방문 수 집계 (visit.js) — 2026-12-30부터
 * 방문 1회(브라우저 탭 하나)마다 '유입처 + 처음 본 페이지'의 하루 합계에 1을 더한다.
 * 보내는 값: 홍보 링크 꼬리표(utm_source·utm_campaign), 이전 사이트의 호스트 이름, 처음 본 페이지 경로.
 * 이름·이메일·기기 번호·방문자 번호는 만들지도 보내지도 않는다. 쿠키를 쓰지 않는다.
 * 세지 않는 것: 시행일 전, 운영자 화면을 연 브라우저, 테스트 모드(?test=1), 자동 프로그램, tamocall.com이 아닌 주소.
 */
(function () {
  "use strict";
  var START = Date.parse("2026-12-30T00:00:00+09:00");
  var URL_ = "https://knxggqpdsosmequgdawb.supabase.co/rest/v1/rpc/log_visit";
  var KEY = "sb_publishable_zL_2WbMVSpIFTpIuGMMEAA_53Cp38OW";
  try {
    if (Date.now() < START || location.hostname !== "tamocall.com") return;
    if (navigator.webdriver || /bot|crawl|spider|slurp|preview|lighthouse|headless/i.test(navigator.userAgent)) return;
    if (localStorage.getItem("tc-staff") === "1" || /[?&]test=1/.test(location.search)) return;

    var q = new URLSearchParams(location.search), ref = "";
    var us = (q.get("utm_source") || "").slice(0, 60), uc = (q.get("utm_campaign") || "").slice(0, 60);
    try { var r = document.referrer && new URL(document.referrer); if (r && r.hostname !== location.hostname) ref = r.hostname.slice(0, 100); } catch (e) {}
    var mark = us ? us + "/" + uc : "-", old = sessionStorage.getItem("tc-v");
    // 같은 탭에서는 한 번만. 다른 홍보 링크로 다시 들어온 경우만 새로 센다.
    if (old && (!us || old === mark)) return;
    sessionStorage.setItem("tc-v", mark);

    fetch(URL_, {
      method: "POST", keepalive: true,
      headers: { apikey: KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_source: us, p_campaign: uc, p_ref: ref, p_lp: location.pathname.slice(0, 100) })
    }).catch(function () {});
  } catch (e) {}
})();
