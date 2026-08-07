/* ---------------------------------------------------------------
   Servidor puente para Headroom
   Ruta del archivo:  netlify/functions/api.mjs
   Queda publicado en https://TU-SITIO.netlify.app/api/...

   Variables de entorno a definir en Netlify (Site settings → Environment):
     BRIDGE_TOKEN           una contraseña que inventes tú; la misma que pongas en la app
     ANTHROPIC_API_KEY      para el análisis de fotos
     STRAVA_CLIENT_ID       de https://www.strava.com/settings/api
     STRAVA_CLIENT_SECRET   igual
     STRAVA_REFRESH_TOKEN   se obtiene una sola vez (ver instrucciones al final)

   Endpoints:
     GET  /api/activities?since=YYYY-MM-DD   entrenos normalizados
     GET  /api/steps?since=YYYY-MM-DD        pasos por día
     POST /api/claude                        proxy de la API de Anthropic
--------------------------------------------------------------- */

export const config = { path: "/api/*" };

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type, authorization",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", ...CORS },
  });

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/?/, "");

  // La app manda el token en la cabecera Authorization
  if (process.env.BRIDGE_TOKEN) {
    const sent = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const isClaude = route === "claude";
    if (sent !== process.env.BRIDGE_TOKEN && !isClaude) {
      return json({ error: "token no válido" }, 401);
    }
  }

  try {
    if (route === "activities") return json(await stravaActivities(url.searchParams.get("since")));
    if (route === "steps") return json(await steps(url.searchParams.get("since")));
    if (route === "claude") return await claude(req);
    return json({ error: "ruta desconocida" }, 404);
  } catch (e) {
    return json({ error: String(e.message || e) }, 502);
  }
};

/* ---------------- Strava ---------------- */

async function stravaToken() {
  const body = new URLSearchParams({
    client_id: process.env.STRAVA_CLIENT_ID,
    client_secret: process.env.STRAVA_CLIENT_SECRET,
    grant_type: "refresh_token",
    refresh_token: process.env.STRAVA_REFRESH_TOKEN,
  });
  const r = await fetch("https://www.strava.com/api/v3/oauth/token", { method: "POST", body });
  if (!r.ok) throw new Error("Strava rechazó el refresh token (" + r.status + ")");
  return (await r.json()).access_token;
}

// Strava no devuelve el tipo en español ni siempre las calorías
const TIPO = {
  Run: "Carrera", TrailRun: "Trail", Walk: "Caminata", Hike: "Senderismo",
  Ride: "Bici", VirtualRide: "Bici indoor", MountainBikeRide: "BTT",
  Swim: "Natación", WeightTraining: "Pesas", Workout: "Entreno",
  Crossfit: "Crossfit", Elliptical: "Elíptica", Rowing: "Remo", Soccer: "Fútbol",
};

async function stravaActivities(since) {
  if (!process.env.STRAVA_REFRESH_TOKEN) return [];
  const token = await stravaToken();
  const after = Math.floor(new Date((since || "2020-01-01") + "T00:00:00").getTime() / 1000);
  const r = await fetch(
    `https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=50`,
    { headers: { authorization: "Bearer " + token } }
  );
  if (!r.ok) throw new Error("Strava respondió " + r.status);
  const list = await r.json();

  return list.map((a) => ({
    id: "strava-" + a.id,
    date: (a.start_date_local || a.start_date || "").slice(0, 10),
    name: TIPO[a.type] || a.name || "Actividad",
    minutes: Math.round((a.moving_time || a.elapsed_time || 0) / 60),
    // calories solo llega en el detalle; kilojoules es trabajo mecánico del ciclismo
    kcal: a.calories ? Math.round(a.calories) : a.kilojoules ? Math.round(a.kilojoules / 0.24) : null,
    source: "Strava",
  })).filter((a) => a.date && a.minutes > 0);
}

/* ---------------- Pasos ----------------
   Strava no da pasos. Si algún día conectas Fitbit o Withings,
   este es el sitio donde se rellena: devuelve [{date, steps}].       */
async function steps(_since) {
  return [];
}

/* ---------------- Proxy de Claude ---------------- */

async function claude(req) {
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: "falta ANTHROPIC_API_KEY" }, 500);
  const body = await req.text();
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body,
  });
  return new Response(await r.text(), {
    status: r.status,
    headers: { "content-type": "application/json", ...CORS },
  });
}

/* ---------------------------------------------------------------
   CÓMO CONSEGUIR EL REFRESH TOKEN DE STRAVA (se hace una sola vez)

   1. Crea la aplicación en https://www.strava.com/settings/api
      En "Authorization Callback Domain" pon:  localhost

   2. Abre esta dirección en el navegador con tu CLIENT_ID:
      https://www.strava.com/oauth/authorize?client_id=TU_ID&response_type=code
        &redirect_uri=http://localhost&approval_prompt=force
        &scope=activity:read_all

   3. Acepta. Te redirige a una página que no carga, pero en la barra
      de direcciones verás  ...localhost/?state=&code=XXXX&scope=...
      Copia ese código XXXX.

   4. Cámbialo por el refresh token (desde la terminal):
      curl -X POST https://www.strava.com/api/v3/oauth/token \
        -d client_id=TU_ID \
        -d client_secret=TU_SECRET \
        -d code=XXXX \
        -d grant_type=authorization_code

   5. De la respuesta, guarda "refresh_token" en la variable
      STRAVA_REFRESH_TOKEN de Netlify. No caduca mientras no
      revoques el permiso.
--------------------------------------------------------------- */
