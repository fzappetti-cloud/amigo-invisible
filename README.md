# Amigo Invisible

Página estática (GitHub Pages) + Google Apps Script como servidor, con una planilla de Google como base de datos.

## Probar sin configurar nada
Abrí `index.html`. Con `API_URL` vacío funciona en modo prueba (datos solo en ese navegador).

## Antes de empezar un juego
En Apps Script, agregá al principio del código la lista de jugadores (3 a 9), con nombre y apellido:
`var PARTICIPANTES = ['Nombre Apellido', ...];`
No la subas al repositorio.
Si quedara un número sin dueño, a alguien no le aparecería nunca el nombre.

## Publicar

### 1. Servidor (una sola vez)
1. Creá una planilla de Google nueva y entrá en **Extensiones > Apps Script**.
2. Reemplazá el contenido de `Code.gs` por el de este repo.
3. Agregá otro archivo de secuencia de comandos llamado `logica` y pegá `logica.js`.
4. **Implementar > Nueva implementación > Aplicación web**. Ejecutar como: *Yo*. Quién tiene acceso: *Cualquier usuario*.
5. Autorizá y copiá la URL que termina en `/exec`.

### 2. Página
1. Pegá esa URL en `config.js`.
2. Subí `index.html`, `app.js`, `logica.js` y `config.js` a un repositorio.
3. **Settings > Pages > Deploy from a branch > main / (root)**.

Si cambiás `logica.js`, actualizalo en los dos lados y en Apps Script
editá la implementación con **Versión nueva**.

## Reiniciar el juego
Borrá la pestaña `Jugadores` de la planilla. En modo prueba, borrá los datos del sitio en el navegador.

## Reglas
- Dos sorteos con ruleta: primero el número propio, después el amigo invisible.
- El resultado lo sortea el servidor; la ruleta solo lo muestra. Nadie elige.
- No sale el número propio ni uno ya sorteado, ni la combinación que dejaría al último sin opción.
- Cada sorteo se hace una sola vez.
- Cada dispositivo recuerda a su jugador.

## Límite conocido
La elección se guarda cifrada en la planilla. Quien administra el script podría descifrarla
modificando el código: no es un secreto absoluto frente al administrador.
