export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS, POST, PUT",
        "Access-Control-Allow-Headers": "*"
      }
    });
  }

  const reqUrl = new URL(request.url);
  const referer = request.headers.get("referer") || "";
  const type =
    reqUrl.searchParams.get("type") ||
    (referer.includes("/akashgo") ? "akashgo" : referer.includes("/ayna") ? "ayna" : "default");

  const jsonHeaders = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Cache-Control": "no-cache, no-store, must-revalidate"
  };

  if (type === "akashgo") {
    return new Response(
      JSON.stringify({
        site_name: "AKASH GO",
        logo_url: "/akashgo/icon.png",
        watermark_url: "",
        telegram_url: "https://t.me/biostartvworld24"
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  if (type === "ayna") {
    return new Response(
      JSON.stringify({
        site_name: "Ayna",
        logo_url: "/public/images/ayna_logo.svg",
        watermark_url: "/public/images/ayna_logo.svg",
        telegram_url: "https://t.me/biostartvworld24"
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  try {
    if (env?.ASSETS && typeof env.ASSETS.fetch === "function") {
      const assetRes = await env.ASSETS.fetch(new URL("/public/data/settings.json", reqUrl.origin));
      if (assetRes && assetRes.ok) {
        const text = await assetRes.text();
        return new Response(text, { status: 200, headers: jsonHeaders });
      }
    }
  } catch (e) {}

  return new Response(
    JSON.stringify({
      site_name: "Biostar TV World",
      logo_url: "/public/images/logo.png",
      watermark_url: "/public/images/logo.png",
      telegram_url: "https://t.me/biostartvworld24",
      notice_title: "Welcome to Biostar TV World!",
      notice_text: "For the best experience, latest updates, and support, please join our official Telegram channel.",
      notice_enabled: true
    }),
    { status: 200, headers: jsonHeaders }
  );
}
