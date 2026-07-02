# Publicar el sistema de fichaje en internet

Para dejarlo online hace falta una cuenta de hosting o un servidor. La app ya esta lista para funcionar como aplicacion Node.js.

## Antes de publicar

- Cambiar el PIN administrador. No uses 9999 en internet.
- Usar HTTPS. La mayoria de hostings lo activan automaticamente.
- Usar almacenamiento persistente para que data/fichajes.json no se borre al reiniciar.
- Hacer copia de seguridad periodica del archivo de datos.

## Configuracion del hosting

- Comando de inicio: npm start
- Puerto: usar la variable PORT que entregue el hosting
- Variable obligatoria recomendada: ADMIN_PIN
- Variable recomendada: DATA_DIR con una carpeta persistente

## Datos

Los fichajes se guardan en el archivo fichajes.json dentro de DATA_DIR. Si DATA_DIR no esta configurado, se usa la carpeta data de la app.

## Opciones de publicacion

- Enlace temporal para probar: sirve mientras esta computadora queda prendida y la app abierta.
- Publicacion permanente: requiere hosting con disco persistente o base de datos.
