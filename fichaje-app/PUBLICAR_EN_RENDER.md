# Publicacion permanente en Render

Esta carpeta ya esta lista para publicarse como servicio Node.js permanente.

## Lo que ya quedo configurado

- render.yaml crea un servicio web Node.js.
- ADMIN_PIN se pide como secreto en el panel de Render.
- DATA_DIR=/var/data guarda los fichajes en el disco persistente.
- El disco persistente se monta en /var/data con 1 GB.

## Pasos para publicarla

1. Crea una cuenta o inicia sesion en https://render.com.
2. Sube esta carpeta a un repositorio de GitHub, GitLab o Bitbucket.
3. En Render, elige New > Blueprint.
4. Conecta el repositorio donde subiste esta carpeta.
5. Render va a detectar render.yaml.
6. Cuando te pida ADMIN_PIN, escribe un PIN nuevo y fuerte. No uses 9999.
7. Confirma la creacion del servicio.
8. Cuando termine el despliegue, Render te dara una URL publica terminada en .onrender.com.

## Importante

El disco persistente es lo que hace que los fichajes no se pierdan en reinicios. Render indica en su documentacion que sin disco persistente los cambios en archivos locales se pierden al redeploy o reinicio, y que los discos persistentes son para servicios pagos.

## Valores usados

- Runtime: Node
- Build command: npm install
- Start command: npm start
- Variable DATA_DIR: /var/data
- Variable ADMIN_PIN: se carga manualmente como secreto
