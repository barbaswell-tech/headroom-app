# Headroom

App de control de calorías, agua y actividad física. HTML puro, sin dependencias ni build.

## Despliegue

Netlify lo publica automáticamente con cada `git push`.

## Estructura

```
index.html          → toda la app
netlify/functions/
  api.mjs           → puente con Strava + proxy de Anthropic
netlify.toml        → configuración de Netlify
```

## Variables de entorno (Netlify → Site settings → Environment)

| Variable | Para qué |
|---|---|
| `BRIDGE_TOKEN` | Contraseña que pones también en la app (Ajustes → Conexiones) |
| `ANTHROPIC_API_KEY` | Análisis de fotos con IA |
| `STRAVA_CLIENT_ID` | API de Strava |
| `STRAVA_CLIENT_SECRET` | API de Strava |
| `STRAVA_REFRESH_TOKEN` | Token de acceso a tu cuenta de Strava |

Sin estas variables la app funciona igual, solo sin la foto IA ni Strava.

## Cómo actualizar

```bash
git add .
git commit -m "descripción del cambio"
git push
```

Netlify detecta el push y publica en ~30 segundos.

## Roadmap

- [ ] Capacitor → APK para Google Play
- [ ] Health Connect (pasos y entrenos automáticos)
- [ ] Notificaciones nativas
- [ ] Multiidioma (inglés)
- [ ] Modo receta
- [ ] AdMob

## Aviso legal

Esta app hace estimaciones a partir de fórmulas estándar. No es un dispositivo médico ni sustituye consejo profesional.
