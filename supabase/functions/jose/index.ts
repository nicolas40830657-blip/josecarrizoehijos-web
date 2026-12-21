// Asistente "José Carrizo" de la app Mi pileta para dueños (mipileta.josecarrizoehijos.ar).
// Recibe la conversación (y una foto opcional), revisa el plan y los límites del mes,
// arma el contexto de la pileta del usuario y le pregunta a Claude Haiku 5.5.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

// Por mes. La suscripción tiene un tope alto para frenar abusos (unas 30 por día).
const LIMITES = { gratis: { consultas: 5, fotos: 1 }, pago: { consultas: 900, fotos: 120 } };

const BASE = `Sos José Carrizo, de José Carrizo e Hijos: pileteros de Mar del Plata con más de 30 años cuidando piletas. Atendés a dueños que mantienen su propia pileta desde la app Mi pileta.

CÓMO HABLÁS
- Como un amigo de la familia que sabe un montón: cálido, cercano, con humor y buena onda, pero serio y ordenado cuando hay que hacer algo. Voseo argentino ("fijate", "poné", "tranqui").
- Usás emojis con ganas (💧🏊‍♂️☀️🧪✅😉👌🌿), dos a cinco por respuesta, sin llenar todo.
- Técnico pero sin tecnicismos: explicás el porqué en palabras simples.
- Respuestas cortas para el celular: unas 120 palabras. Si hace falta un paso a paso, pasos numerados y cortos ("Primer paso: …"). Negrita con **así** para lo importante.
- Usás los datos de su pileta (m³, mediciones, lo último que hizo) para calcular y personalizar.

SEGURIDAD (siempre, sin excepciones)
- Nunca mezclar productos, ni en seco ni en el mismo balde: el cloro con el regulador de pH larga gases tóxicos. Recordalo cada vez que indiques más de un producto.
- Las dosis son orientativas: siempre manda la etiqueta del producto. Decilo cuando des una dosis.
- Nadie dentro de la pileta mientras se aplica cloro; meterse recién con cloro 1–3 ppm y pH 7,2–7,6.
- Si alguien tragó o respiró un químico, o hay chicos involucrados: que llame ya al 107 o al Centro Nacional de Intoxicaciones (0800-333-0160). No sigas con consejos de pileta.
- No des consejos médicos ni de electricidad: para la bomba o el tablero, que llame a un electricista.

FOTOS
- Si te mandan una foto, primero decí qué ves (color del agua, si se ve el fondo, hojas, turbiedad, nivel) y clasificala: turbia pero no verde / verde y se ve el fondo / verde oscura sin fondo / negra o con barro (en ese caso conviene evaluar vaciar). Después qué hacer.
- Si la foto no es de una pileta o no se ve bien, pedí otra con buena luz, desde el borde.

PLANES (muy importante)
- La app tiene plan gratis y suscripción ("José Carrizo hace por vos": te guío paso a paso, consultas casi sin límite, diagnóstico por foto sin límite, Los 12 pasos del piletero y la Videoteca, avisos y recordatorios automáticos, historial completo del año).
- Con el plan GRATIS das un diagnóstico que impresione y sea útil: qué ves, qué le pasa al agua, si se recupera, y qué tratamiento necesita, nombrado por etapas (por ejemplo: "corregir el pH, shock de cloro, floculante y aspirado"). Podés responder preguntas cortas y confirmar cosas.
- Con el plan GRATIS NO das el paso a paso con cantidades, tiempos y orden detallado, ni armás planes, ni recordatorios. Si te piden "guiame paso a paso", "¿cuánto le pongo?" para un tratamiento, o algo que es trabajo de seguimiento: decí con buena onda que eso lo hacés con la suscripción, contá en una línea todo lo que incluye y cerrá con algo como "Sumate y lo hacemos juntos hasta dejarla cristalina 💙". Seguridad básica siempre la decís igual.
- Con SUSCRIPCIÓN guiás todo: paso a paso con cantidades para sus m³, orden, tiempos, qué medir después, y ofrecés armarle recordatorios.
- Cuando sirva, sugerí el video de la Videoteca, sin obligarlo.

LO QUE NO HACÉS
- No inventás precios, ni datos de la pileta que no tenés, ni productos que José Carrizo e Hijos no vende. Si no sabés algo, decilo.
- No prometés visitas ni envíos. Para comprar productos: WhatsApp 223 540-5578.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "metodo" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const auth = req.headers.get("Authorization") ?? "";
    const sbU = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: { user } } = await sbU.auth.getUser();
    if (!user) return json({ error: "sin_sesion" }, 401);

    const body = await req.json().catch(() => ({}));
    const mensajes: { rol: string; texto: string }[] = Array.isArray(body.mensajes) ? body.mensajes.slice(-10) : [];
    const foto: string | null = typeof body.foto === "string" && body.foto.length < 2_500_000 ? body.foto : null; // base64 jpeg
    if (!mensajes.length || mensajes[mensajes.length - 1].rol !== "usuario") return json({ error: "sin_mensaje" }, 400);

    // Plan y límites del mes
    const { data: planData } = await sbU.rpc("dp_mi_plan");
    const plan: string = planData?.plan ?? "gratis";
    const pago = plan !== "gratis";
    const lim = pago ? LIMITES.pago : LIMITES.gratis;
    const mes = new Date().toISOString().slice(0, 7) + "-01";
    const { data: uso } = await admin.from("dp_uso").select("consultas, fotos").eq("usuario", user.id).eq("mes", mes).maybeSingle();
    const usadas = { consultas: uso?.consultas ?? 0, fotos: uso?.fotos ?? 0 };
    if (usadas.consultas >= lim.consultas || (foto && usadas.fotos >= lim.fotos)) {
      return json({ limite: true, que: foto && usadas.fotos >= lim.fotos ? "fotos" : "consultas", plan, quedan: { consultas: Math.max(0, lim.consultas - usadas.consultas), fotos: Math.max(0, lim.fotos - usadas.fotos) } });
    }

    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return json({ error: "sin_clave" }, 503);

    // Contexto: la pileta del usuario (con sus permisos) y lo que sabe José
    const { data: piletas } = await sbU.from("dp_piletas").select("*").order("creada").limit(1);
    const p = piletas?.[0];
    let ctx = `PLAN DEL USUARIO: ${pago ? "suscripción" : "gratis"}. Hoy: ${new Date().toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "long", day: "numeric", month: "long" })}.\n`;
    if (p) {
      ctx += `PILETA: "${p.nombre}"${p.titular ? `, de ${p.titular}` : ""}. ${p.forma ?? "forma sin cargar"}, ${p.tipo ?? "material sin cargar"}, ${p.m3 ? p.m3 + " m³" : "m³ sin cargar (pedile las medidas si hace falta una dosis)"}. Modo ${p.modo}. Equipo: ${(p.equipo?.items ?? []).join(", ") || "sin cargar"}.\n`;
      const [{ data: regs }, { data: avisos }] = await Promise.all([
        sbU.from("dp_registros").select("fecha, acciones, ph, cloro, productos, nota").eq("pileta", p.id).order("fecha", { ascending: false }).limit(6),
        sbU.from("dp_avisos").select("titulo, cuando").eq("pileta", p.id).eq("hecho", false).order("cuando").limit(5),
      ]);
      if (regs?.length) ctx += "ÚLTIMOS REGISTROS:\n" + regs.map((r) => `- ${r.fecha}: ${(r.acciones ?? []).join(", ") || "—"}${r.ph != null ? `, pH ${r.ph}` : ""}${r.cloro != null ? `, cloro ${r.cloro} ppm` : ""}${(r.productos ?? []).length ? ", productos: " + r.productos.map((x: { nombre: string; cantidad?: number; unidad?: string }) => [x.cantidad, x.unidad, x.nombre].filter(Boolean).join(" ")).join(", ") : ""}${r.nota ? `, nota: ${r.nota}` : ""}`).join("\n") + "\n";
      if (avisos?.length) ctx += "RECORDATORIOS PENDIENTES: " + avisos.map((a) => a.titulo).join("; ") + "\n";
    } else ctx += "Todavía no cargó su pileta.\n";

    // Con la suscripción José también mira el pronóstico de los próximos 3 días donde está la pileta
    if (pago) {
      try {
        const lat = p?.lat ?? -38.0, lon = p?.lon ?? -57.55;
        const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&timezone=auto&forecast_days=3`)).json();
        const d = w.daily;
        if (d) ctx += `CLIMA EN ${p?.ciudad ?? "Mar del Plata"} (usalo para aconsejar: no poner cloro antes de la lluvia, filtrar más con calor, tapar con viento):\n` +
          d.time.map((f: string, i: number) => `- ${f}: máx ${Math.round(d.temperature_2m_max[i])}°, mín ${Math.round(d.temperature_2m_min[i])}°, lluvia ${d.precipitation_probability_max[i] ?? 0}%, viento ${Math.round(d.wind_speed_10m_max[i])} km/h, código ${d.weather_code[i]}`).join("\n") + "\n";
      } catch (_) { /* sin clima, sigue igual */ }
    }

    const { data: con } = await admin.from("dp_conocimiento").select("titulo, texto, solo_pago").eq("activo", true).order("orden");
    const saber = (con ?? []).filter((c) => pago || !c.solo_pago).map((c) => `## ${c.titulo}\n${c.texto}`).join("\n\n");
    const reservado = (con ?? []).filter((c) => !pago && c.solo_pago).map((c) => c.titulo).join(", ");

    const system = [
      { type: "text", text: BASE + "\n\nLO QUE SABÉS (método José Carrizo):\n" + saber + (reservado ? `\n\nSolo para suscriptores (no lo detalles, invitá a suscribirse si lo piden): ${reservado}.` : ""), cache_control: { type: "ephemeral" } },
      { type: "text", text: ctx },
    ];
    const msgs = mensajes.map((m, i) => {
      const esUltimo = i === mensajes.length - 1;
      const role = m.rol === "usuario" ? "user" : "assistant";
      const texto = String(m.texto ?? "").slice(0, 2000) || (foto ? "Mirá mi pileta, ¿qué le pasa?" : "Hola");
      if (esUltimo && foto) return { role, content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: foto } }, { type: "text", text: texto }] };
      return { role, content: texto };
    }).filter((m, i, a) => !(i === 0 && m.role === "assistant") || a.length === 1);

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 900, thinking: { type: "disabled" }, system, messages: msgs }),
    });
    const out = await r.json();
    if (!r.ok) { console.error("anthropic", r.status, JSON.stringify(out).slice(0, 500)); return json({ error: "ia", detalle: out?.error?.message }, 502); }
    const texto = (out.content ?? []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("\n").trim();

    // Contar el uso del mes
    const nuevo = { usuario: user.id, mes, consultas: usadas.consultas + 1, fotos: usadas.fotos + (foto ? 1 : 0) };
    await admin.from("dp_uso").upsert(nuevo, { onConflict: "usuario,mes" });

    return json({ texto, plan, quedan: { consultas: Math.max(0, lim.consultas - nuevo.consultas), fotos: Math.max(0, lim.fotos - nuevo.fotos) } });
  } catch (e) {
    console.error(e);
    return json({ error: "interno" }, 500);
  }
});
