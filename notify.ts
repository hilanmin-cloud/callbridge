Deno.serve(async (req) => {
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS" };
if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
try {
const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
const chatId = Deno.env.get("TELEGRAM_CHAT_ID");
if (!token || !chatId) return new Response(JSON.stringify({ ok: false, reason: "not configured" }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
const body = await req.json();

/* 가짜 알림 막기: 실제로 있는 조회 코드일 때만 보낸다. 식당명·인원도 화면이 보낸 값이 아니라 DB 값을 쓴다.
   DB 조회 자체가 실패하면(장애) 진짜 주문을 놓치지 않도록 '확인 못 함' 표시를 달아 보낸다. */
const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
const KINDS = ["new", "cancel", "change", "hold_accept", "inquiry"];
if (body.kind && !KINDS.includes(body.kind)) return json({ ok: false, reason: "bad kind" });
body.code = String(body.code || "").trim().toUpperCase().slice(0, 20);
body.lang = String(body.lang || "").replace(/[^A-Za-z-]/g, "").slice(0, 8);
if (!/^[A-Z0-9-]{4,20}$/.test(body.code)) return json({ ok: false, reason: "bad code" });
let unchecked = false;
try {
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const rest = Deno.env.get("SUPABASE_URL") + "/rest/v1/";
const auth = { apikey: key, Authorization: "Bearer " + key };
// inquiries 표는 service_role도 직접 읽을 수 없어 get_inquiry 함수로 확인한다.
const r = body.kind === "inquiry"
  ? await fetch(rest + "rpc/get_inquiry", { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ p_code: body.code }) })
  : await fetch(rest + "requests?select=venue_name_raw,party_size&lookup_code=ilike." + encodeURIComponent(body.code) + "&limit=1", { headers: auth });
if (!r.ok) throw new Error("db " + r.status);
const rows = await r.json();
if (!rows.length) return json({ ok: false, reason: "unknown code" });
if (body.kind !== "inquiry") {
body.venue = rows[0].venue_name_raw || "";
if (body.kind !== "change") body.party = rows[0].party_size;
}
} catch (_) { unchecked = true; body.venue = "(확인 못 함)"; }
body.party = parseInt(String(body.party), 10) || "-";

/* 개인정보 최소화: 예약자명은 텔레그램으로 보내지 않는다.
   이름이 필요하면 조회코드로 운영자 화면에서 연다. */
const parts = String(body.venue || "").split(" | ");
const venue = parts[0] || "(식당명 없음)";
const link = parts[1] || "";
const kind = body.kind || "new";

const head = kind === "cancel" ? "[취소 요청]"
  : kind === "change" ? "[변경 요청]"
  : kind === "hold_accept" ? "[보류 조건 수락]"
  : kind === "inquiry" ? "[새 문의]"
  : "[새 예약 요청]";

let text: string;
if (kind === "inquiry") {
text = head + "\n\n문의코드: " + (body.code || "-") + "\n언어: " + (body.lang || "-") + "\n\n문의함: https://tamocall.com/inbox.html";
} else {
text = head + "\n\n식당: " + venue + "\n인원: " + (body.party || "-") + "명\n언어: " + (body.lang || "-") + "\n조회코드: " + (body.code || "-");
if (link) text += "\n지도: " + link;
if (kind === "cancel") {
text += "\n환불: " + (body.refundable ? "대상" : "없음 (예약 당일 요청)");
text += "\n\n" + (body.before_call ? "통화 전 취소입니다. 식당에 연락할 필요 없습니다." : "식당에 취소를 전달하세요.");
} else if (kind === "change") {
text += "\n비용: " + (body.refundable ? "무료 변경 (1회차)" : "유료 ₩9,900");
text += "\n\n식당에 변경 가능 여부를 확인하세요.";
} else if (kind === "hold_accept") {
text += "\n\n고객이 보류 조건을 수락했습니다. 식당에 확정을 요청하세요.";
} else {
text += "\n\n운영자 화면에서 처리하세요.";
}
const code = String(body.code || "").replace(/[^A-Za-z0-9-]/g, "");
text += "\n\n※ 예약자명은 운영자 화면에서 확인하세요.";
if (code) text += "\n바로 열기: https://tamocall.com/console.html?open=" + code;
}

if (unchecked) text = "※ 조회 코드를 확인하지 못한 알림입니다. 운영자 화면에서 확인하세요.\n\n" + text;

await fetch("https://api.telegram.org/bot" + token + "/sendMessage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, text: text, disable_web_page_preview: true }) });
return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
} catch (e) {
return new Response(JSON.stringify({ ok: false, error: String(e) }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
}
});
