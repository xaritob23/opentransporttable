export default {
  async fetch(req, env) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "POST, OPTIONS"
    };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

    try {
      if (!env.GH_TOKEN) return json({ error: "Секрет GH_TOKEN не задан" }, 500, cors);
      if (!env.GH_REPO) return json({ error: "GH_REPO не задан в wrangler.toml" }, 500, cors);

      // 1. Проверяем, что пользователь вошёл на сайт (JWT от Supabase)
      const auth = req.headers.get("Authorization") || "";
      const u = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
        headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: auth }
      });
      if (!u.ok) return json({ error: "Требуется вход" }, 401, cors);

      // 2. Принимаем два файла: основное фото и превью
      const form = await req.formData();
      const main = form.get("main");
      const thumb = form.get("thumb");
      if (!main || !thumb || typeof main === "string" || typeof thumb === "string")
        return json({ error: "Нет файлов" }, 400, cors);
      if (main.size > 1500000 || thumb.size > 250000)
        return json({ error: "Файл слишком большой" }, 413, cors);
      const ok = t => ["image/jpeg", "image/webp"].includes(t);
      if (!ok(main.type) || !ok(thumb.type))
        return json({ error: "Только JPEG/WEBP" }, 415, cors);

      // 3. Коммитим оба файла в GitHub-репозиторий с фото.
      //    sha берём ПОСЛЕ второго коммита — в нём уже оба файла.
      const id = crypto.randomUUID();
      await ghPut(env, `p/${id}_m.jpg`, main);
      const sha = await ghPut(env, `p/${id}_s.jpg`, thumb);

      // 4. Возвращаем URL через бесплатный CDN jsDelivr (закреплён за коммитом → кэш навсегда)
      const base = `https://cdn.jsdelivr.net/gh/${env.GH_REPO}@${sha}/p/${id}`;
      return json({ url_main: `${base}_m.jpg`, url_thumb: `${base}_s.jpg` }, 200, cors);

    } catch (e) {
      return json({ error: String((e && e.message) || e) }, 500, cors);
    }
  }
};

async function ghPut(env, path, blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000)
    bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));

  const r = await fetch(`https://api.github.com/repos/${env.GH_REPO}/contents/${path}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${env.GH_TOKEN}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "ott-upload",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      message: `photo ${path}`,
      content: btoa(bin),
      branch: env.GH_BRANCH || "main"
    })
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.message || `GitHub error ${r.status}`);
  return j.commit.sha;
}

function json(o, status, cors) {
  return new Response(JSON.stringify(o), {
    status,
    headers: { ...cors, "Content-Type": "application/json" }
  });
}