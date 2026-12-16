# Reseñas de Google · Añadir una farmacia nueva

Las reseñas se copian solas cada mañana de la ficha de Google de cada farmacia
a la base de datos, y de ahí a su web. Para una farmacia nueva **no hace falta
código**: solo enlazar su ficha. (Cómo funciona por dentro:
[`plan-resenas-google.md`](plan-resenas-google.md).)

## Pasos

1. **Dar acceso a la ficha.** El propietario de la ficha en
   [business.google.com](https://business.google.com) añade como
   **administrador** la cuenta de Google con la que está conectado el panel
   (la misma que publica los eventos). Sin esto, Google responde «Permission
   denied».
2. **Enlazar la ficha en el panel.** Panel → la farmacia → *Reseñas* →
   «Identificador de Google Business Profile» (solo lo ve la administración).
   Tiene la forma `accounts/…/locations/…`. Para encontrarlo: *Eventos* →
   «Enlazar ficha de Google» lista las fichas a las que tiene acceso la cuenta.
3. **Traer las reseñas.** En la misma sección, «Traer reseñas de Google
   ahora». Tarda menos de un minuto (unos 50 s para 270 reseñas con foto).
4. **Revisar y publicar.** Ocultar o destacar las que se quiera, ajustar las
   reglas (mínimo de estrellas, solo con comentario), activar «Mostrar reseñas
   en la web» y pulsar «Publicar cambios».

A partir de ahí se actualizan solas cada mañana.

## Si algo falla

| Síntoma | Causa | Qué hacer |
|---|---|---|
| «Google no ha respondido: … 403» | La cuenta no es administradora de esa ficha | Repetir el paso 1 |
| «Google no ha respondido: … invalid_grant» | El permiso de Google caducó o se revocó | Renovar `GOOGLE_REFRESH_TOKEN` (ver `plan-eventos-google.md`) |
| La reseña está en el panel pero no en la web | Está oculta, no cumple las reglas, o la web no se ha vuelto a publicar | Revisarla en *Reseñas*; publicar |
| Alguna reseña sin foto | La foto no se pudo bajar de Google | Se reintenta sola en la próxima copia; mientras, salen las iniciales |
