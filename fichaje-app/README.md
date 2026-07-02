# Sistema de fichaje

App web local para registrar entradas y salidas del personal desde computadora o celular.

Datos de prueba:

- PIN administrador: 9999
- Ana Perez: 1001
- Bruno Gomez: 1002
- Carla Ruiz: 1003

Uso:

1. Iniciar el servidor con Node.js: node server.js
2. Abrir la direccion que aparece en pantalla.
3. En celulares, usar la direccion con IP local, por ejemplo http://192.168.1.20:4173.
4. En Administracion, exportar los fichajes con el boton Exportar CSV.

Los datos quedan guardados en data/fichajes.json.


## Publicacion en internet

Lee PUBLICAR_EN_INTERNET.md. Para publicar de forma segura, configura un PIN administrador propio con ADMIN_PIN y usa almacenamiento persistente con DATA_DIR.
