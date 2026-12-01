# Hoja de ruta

Cada tarea cabe en una conversación, es vertical (datos + lógica + tests + interfaz) y tiene un criterio verificable tomado del cahier des charges.

## Fase 0 - Base

- [x] 0.0 Esqueleto SvelteKit con un test y CI
- [x] 0.1 Crear el proyecto Supabase y conectar la app (variables en `.env`, `.env.example` en el repo)
      Criterio: la página de inicio lee un dato de prueba de Supabase en local.
- [x] 0.2 Tabla `jugadores` (nombre, email, grupo, rol, rating, RD, volatilidad) con permisos por filas
      Criterio: un jugador solo puede modificar su propio perfil; el admin puede modificarlos todos.
- [x] 0.3 Login con Google y creación automática del perfil jugador
      Criterio: una cuenta Google nueva se conecta y obtiene el rol jugador sin intervención del admin; Gaël tiene el rol admin.
- [x] 0.4 Borrar la tabla `prueba_conexion` (de la tarea 0.1) cuando el login (0.3) funcione
      Criterio: la tabla ya no existe en Supabase y la página de inicio muestra el perfil del jugador conectado (sin sesión, `jugadores` no se puede leer: R10).
- [x] 0.5 Fijar los finales de línea con `.gitattributes` (`* text=auto eol=lf`)
      Criterio: en Windows, `scripts/verificar.sh` no da avisos de Prettier en archivos recién descargados de GitHub.
- [x] 0.6 Publicar la app de Google en modo producción (necesita alojar la web: pregunta abierta 10)
      Criterio: hay una página principal pública y una página de política de privacidad (qué datos guardamos y para qué); la app de Google pasa a "En producción" y cualquier cuenta Google puede conectarse sin estar en la lista de usuarios de prueba.
- [x] 0.7 Diseño base de la interfaz (hacer antes de 1.1): maquetas para elegir estilo, colores del AS, tipografía, botones y formularios para móvil, cabecera con la sesión y menú de navegación; rediseñar la página de inicio con ese estilo
      Criterio: en un móvil (375 px de ancho) la página de inicio se ve sin scroll horizontal, con la cabecera y el menú comunes, botones de al menos 44 px de alto y el estilo elegido en la maqueta; los estilos y componentes están en `src/lib` para reutilizarlos en las pantallas siguientes.
- [x] 0.8 Ocultar el email de los demás jugadores (aparecido en la tarea 0.6)
      Criterio: un jugador conectado ve el nombre, el grupo y el nivel de los demás, pero solo su propio email; el admin ve todos. Al terminar, actualizar "Qui peut les voir" en `/confidentialite`.
- [x] 0.9 Traducir toda la interfaz al francés (textos, URLs, mensajes de error, `lang="fr"`)
      Criterio: ningún texto visible de la app queda en español; la política de privacidad está en `/confidentialite`.

## Fase 1 - MVP

- [x] 1.1 Registrar un partido juego a juego
      Criterio: tras registrar 3-1 (11-7, 9-11, 11-5, 11-8), el partido aparece "pendiente" y ningún rating cambia.
- [x] 1.2 Confirmar o rechazar un partido
      Criterio: al confirmar, el estado pasa a "confirmado"; al rechazar, a "rechazado" sin cambio de rating; quien registró no ve "Confirmar".
- [x] 1.3 Cálculo Glicko-2 al confirmar un partido (función probada con los ejemplos del artículo de Glickman)
      Criterio: los ratings de ambos jugadores cambian tras la confirmación y se guarda el historial.
      Nota: rating/RD/volatilidad están protegidos por el trigger `proteger_campos_jugador`; el cálculo debe hacerse en una función `security definer` (el trigger no bloquea a las funciones internas).
      Nota: un empate (formato libre 1-1, R12) cuenta como 0,5 para cada jugador en Glicko-2.
- [x] 1.4 Validación automática a los 15 días (sin aviso al admin)
      Criterio: un partido registrado el 1 de marzo sin respuesta pasa a "confirmado" el 16 de marzo y los ratings de los dos jugadores cambian; nadie recibe ningún aviso.
      Nota: la restricción `respondido_si_no_pendiente` (tarea 1.2) obliga a rellenar `respondido_en` al cambiar el estado; decidir cómo distinguir una validación automática de una confirmación del rival.
      Nota: tras validar, llamar a `aplicar_glicko2(partido)` (tarea 1.3) para actualizar los ratings.
- [x] 1.5 Página de clasificación Glicko-2
      Criterio: lista a los jugadores con al menos un partido confirmado, ordenados por rating de mayor a menor.
      Nota: el RD guardado es el del último partido; el crecimiento por inactividad (R14) solo se aplica al jugar el siguiente. Si la clasificación debe mostrar el RD de hoy, calcularlo con `rd_tras_inactividad` al leer.
- [x] 1.6 Rendimiento y respuesta de la interfaz (la web se sentía lenta)
      Criterio: cada respuesta del servidor lleva la cabecera `Server-Timing` (tiempo total y de Supabase); la sesión se comprueba una sola vez por petición y sin viaje de red si el proyecto usa claves de firma asimétricas; al cambiar de página aparece una barra de carga, los botones reaccionan al tocarlos y muestran que trabajan, el menú y las páginas aparecen con una animación corta (desactivada con "reducir movimiento").
- [x] 1.7 Ejecutar las páginas de Vercel en la misma región que Supabase
      Criterio: la región de las funciones de Vercel coincide con la del proyecto Supabase, y la cabecera `Server-Timing` de `/classement` muestra un tiempo de Supabase menor que antes del cambio.
      Nota: Vercel usa Washington (EE. UU.) por defecto; Supabase está en eu-west-1 (Irlanda), así que `vercel.json` fija `dub1` (Dublín).
      Nota: comprobar en Supabase (Authentication → JWT Keys / Signing Keys) si el proyecto usa claves asimétricas; si no, `getClaims()` sigue preguntando a Supabase en cada petición.

## Fase 2 - V2

- [x] 2.1 Crear un torneo e inscribir jugadores (admin)
      Criterio: el admin crea "Open de printemps" (fecha, temporada) e inscribe a 12 jugadores; un jugador que no es admin no ve el botón "Créer un tournoi"; no se puede inscribir a un 17.º jugador ni dos veces al mismo; la temporada se calcula a partir de la fecha (R5, R17, R25).
      Nota: el SQL está en `supabase/sql/0010_torneos.sql` y sus tests en `supabase/tests/0010_torneos.sql`.
- [x] 2.2 Generar el cuadro principal con cabezas de serie y exentos
      Criterio: con 16 inscritos hay 8 partidos en primera ronda y los cabezas 1 y 2 solo pueden enfrentarse en la final; con 12 inscritos, los cabezas 1 a 4 están exentos y pasan solos a segunda ronda (4 partidos en primera ronda); los cabezas siguen el orden del rating Glicko-2 del día de la generación (R16, R18).
      Nota: el SQL está en `supabase/sql/0011_cuadros.sql` y sus tests en `supabase/tests/0011_cuadros.sql`. Empate de rating: menor RD y después nombre; mínimo 2 inscritos; el admin puede borrar el cuadro mientras no haya partidos (R26).
- [x] 2.3 Registrar partidos de torneo y avanzar en el cuadro
      Criterio: al confirmarse un partido de torneo, el ganador aparece en su plaza de la ronda siguiente; solo se puede registrar el partido de dos jugadores que se enfrentan en el cuadro; el formato es al mejor de 3 o de 5 (no libre) y el partido cuenta para Glicko-2 (R3, R19).
      Nota: el SQL está en `supabase/sql/0012_partidos_torneo.sql` y sus tests en `supabase/tests/0012_partidos_torneo.sql`. El campeón ocupa la plaza de la ronda 5; el ganador avanza con un trigger al confirmarse el partido.
- [x] 2.4 Cuadro de consolación (plate)
      Criterio: los perdedores de primera ronda del cuadro principal entran en el cuadro de consolación (8 con 16 inscritos; un exento no entra); sus partidos cuentan para Glicko-2 pero no dan puntos en la clasificación general (R20).
      Nota: el SQL está en `supabase/sql/0013_consolacion.sql` y sus tests en `supabase/tests/0013_consolacion.sql`. El perdedor del cruce p de primera ronda entra en la posición p de los cuartos de la consolación; solo hay consolación con al menos 2 partidos en primera ronda. El partido no guarda su cuadro: `cruce_en_cuadro` lo deduce (dos jugadores se cruzan como mucho una vez por torneo).
- [x] 2.5 Clasificación general de torneos
      Criterio: un jugador campeón de un torneo y semifinalista de otro de la misma temporada tiene 150 puntos; solo cuentan los torneos de la temporada elegida; los partidos de entrenamiento no suman nada (R4, R21).
      Nota: los puntos salen solo de las plazas con `cuadro = 'principal'`; la consolación (ronda 5 incluida) no da puntos (R20).
- [x] 2.6 Estadísticas por jugador
      Criterio: un jugador con 3 partidos confirmados, 2 ganados, ve "2 victoires / 1 défaite - 67 %", además de juegos y puntos ganados/perdidos; los partidos pendientes o rechazados no cuentan (R1).
      Nota: tus estadísticas salen en Accueil y las de todos en `/statistiques`. Un empate cuenta como partido jugado en el porcentaje (R12).
      Nota: apareció en la 2.6. Supabase devuelve como mucho 1000 filas por consulta, y `/statistiques` lee todos los partidos confirmados de una vez: cuando el club se acerque a 1000 partidos, leerlos por páginas o calcular las estadísticas en SQL.
- [x] 2.6b Pulir la interfaz (la interfaz se sentía básica y vacía)
      Criterio: empezar con maquetas para elegir, como en la 0.7. Accueil es un panel con tu puesto en las dos clasificaciones, los partidos que esperan tu confirmación y tus estadísticas en cifras grandes; cada lista vacía explica qué pasa y, si se puede, ofrece la acción (« Aucun match » + « Enregistrer un match »); las listas de jugadores llevan avatar con iniciales; victorias y derrotas tienen su color; el menú lleva iconos. Todo sigue funcionando en móvil, en modo oscuro y con "reducir movimiento".
      Nota: sin funcionalidades nuevas ni dependencias sin preguntar (iconos en SVG dentro del repo). La gráfica de evolución del rating queda como tarea aparte (2.12).
- [x] 2.6c Nuevos colores del modo oscuro
      Criterio: en modo oscuro, fondos gris neutro (estilo « Ardoise »), el verde solo para el acento y las victorias; textos legibles en todas las páginas, también en la página de error.
      Nota: pedido por Gaël al ver la 2.6b (el modo oscuro, todo en verde, no le gustaba). El modo claro no cambia.
- [x] 2.8 Arbitraje en directo: marcador punto a punto
      Criterio: cualquier jugador conectado abre un marcador para dos jugadores y un formato, apunta cada punto y puede deshacer el último; con 10-10 el juego no termina con 11-10 sino con 12-10; al terminar el partido se registra como "pendiente" con todos sus juegos y sigue el circuito normal de confirmación; si arbitra un tercero, cualquiera de los dos jugadores puede confirmarlo o rechazarlo (R23).
      Nota: el marcador vive solo en el móvil del árbitro (nadie más lo ve en directo); decidir al empezar si se guarda en el navegador para no perderlo al recargar la página.
      Nota: el SQL está en `supabase/sql/0014_arbitraje.sql` y sus tests en `supabase/tests/0014_arbitraje.sql`. El marcador se guarda en el navegador (`localStorage`) tras cada punto; la página es `/arbitrage`.
- [x] 2.8b Arbitrar un partido de torneo desde el cuadro
      Criterio: en `/tournois/[id]`, al tocar un cruce del cuadro con sus dos jugadores y sin partido registrado, se abre el marcador de `/arbitrage` con esos dos jugadores y al mejor de 3 o de 5; al terminar, el partido se registra como partido de ese torneo y, al confirmarse, el ganador avanza (R19, R23).
      Nota: apareció en la 2.8 (pedido por Gaël). `registrar_partido_arbitrado` ya acepta `p_torneo` y comprueba el cruce; falta la interfaz.
      Nota: el botón « Arbitrer » sale en cada cruce con sus dos jugadores y sin partido, para cualquier conectado (R23); lleva a `/arbitrage?tournoi=…&a=…&b=…`. Sin SQL nuevo.
- [x] 2.9 Anular un partido confirmado (admin)
      Criterio: el admin anula un partido confirmado, que pasa a "anulado"; los ratings de los dos jugadores y de todos sus rivales posteriores quedan como si ese partido no se hubiera jugado (R24).
      Nota: anular un partido cambia los ratings de los partidos que vinieron después; lo más simple y seguro es recalcular todo el historial Glicko-2 en orden cronológico (con unas decenas de jugadores es rápido).
      Nota: apareció en la 2.4. Si el partido anulado es de torneo, su ganador ya avanzó en el cuadro (y, en primera ronda, su perdedor entró en la consolación); decidir qué pasa con esas plazas y con los partidos jugados después.
      Nota: decidido con Gaël: un partido de torneo solo se anula si ninguno de los dos ha jugado después en ese torneo; sus plazas se quitan y el cruce queda libre (R24). El SQL está en `supabase/sql/0015_anular_partido.sql` y sus tests en `supabase/tests/0015_anular_partido.sql`; la página es `/matchs/tous` (solo el admin, los 200 confirmados más recientes).
- [x] 2.10 Desactivar o eliminar cuentas (admin)
      Criterio: desde `/joueurs` (solo el admin), desactivar a un jugador le impide conectarse y lo quita de las clasificaciones y de las listas, y reactivarlo lo devuelve todo; eliminar a un jugador con partidos lo deja como « Joueur supprimé » sin email y sin cambiar ningún rating; eliminar a uno sin partidos lo borra del todo (R27, R28).
      Nota: hoy la base de datos impide borrar a un jugador que tiene partidos (para no perder el historial del rival); decidir qué hacer con ellos antes de escribir el criterio.
      Nota: decidido con Gaël: eliminar = anonimizar si tiene historial; desactivar = sin acceso y oculto, reactivable. El SQL está en `supabase/sql/0016_cuentas.sql` y sus tests en `supabase/tests/0016_cuentas.sql`; la página es `/joueurs`, enlazada desde Accueil solo para el admin.
- [x] 2.11 Editar o borrar un torneo (admin)
      Criterio: en `/tournois/[id]`, el admin cambia el nombre y la fecha en cualquier momento (aviso si cambia la temporada) y borra el torneo tras abrir la zona de borrado, marcar la casilla, escribir su nombre exacto y confirmar; se borran sus inscripciones, cuadros y partidos, y los ratings se recalculan si había partidos confirmados (R29, R30).
      Nota: apareció en la 2.1, que solo crea torneos. Decidir qué pasa con un torneo que ya tiene cuadro o partidos.
      Nota: decidido con Gaël: borrar siempre, con varias confirmaciones; nombre y fecha editables siempre. El SQL está en `supabase/sql/0018_editar_borrar_torneo.sql` y sus tests en `supabase/tests/0018_editar_borrar_torneo.sql`.
- [x] 2.12 Gráficas de evolución en Statistiques
      Criterio: `/statistiques` muestra arriba « Mes statistiques » en detalle: la evolución de tu rating Glicko-2 partido a partido (a partir de `historial_rating`), de tu puesto en las dos clasificaciones (nivel y torneos de la temporada), de tu % de victorias, y las jauges de siempre. Debajo, « Les autres joueurs » en compacto (nombre, mini curva de rating, % de victorias); al tocar uno se abre `/statistiques/[id]` con la misma vista detallada que la tuya.
      Nota: apareció en la 2.6b (pedido por Gaël). El puesto en el pasado no está guardado: se reconstruye repitiendo `historial_rating` (nivel, medido al final de cada día con partidos) y los torneos de la temporada (torneos, tras cada torneo). Gráficas dibujadas a mano en SVG, sin dependencia.
      Nota: apareció en la 2.12. `historial_rating` tiene dos filas por partido y Supabase devuelve como mucho 1000 filas por consulta: hacia los 500 partidos confirmados, leerlo por páginas (como los partidos de la 2.6).
- [x] 2.13 Asignar el grupo y el rol desde `/joueurs` (admin)
      Criterio: en `/joueurs`, cada cuenta tiene una lista de grupo (1, 2 o sin grupo) y otra de rol (jugador o administrador) con un botón « Enregistrer »; nombrar admin pide confirmación; un admin no puede quitarse su propio rol (su lista sale bloqueada) ni nombrar admin a una cuenta desactivada; nadie, ni el admin, cambia grupo o rol sin pasar por la función (R9).
      Nota: apareció en la 2.10. Hoy el grupo (R9) solo se puede asignar con SQL en el panel de Supabase; la página `/joueurs` ya lista a todos los jugadores para el admin.
      Nota: decidido con Gaël: puede haber varios administradores (pregunta abierta 1 del cahier). El SQL está en `supabase/sql/0017_grupo_y_rol.sql` y sus tests en `supabase/tests/0017_grupo_y_rol.sql`; los tests 8 y 9 de `supabase/tests/0002_jugadores_permisos.sql` pasan a usar la función.
- [x] 2.14 Nombre del sitio « AS Squash INSA Lyon » y logo de la pelota
      Criterio: la cabecera, el título de cada pestaña, Accueil y `/confidentialite` dicen « AS Squash INSA Lyon » con esas mayúsculas exactas; el icono de la pestaña es una pelota negra con dos puntos amarillos en lugar del logo de Svelte; en un móvil de 320 px el nombre cabe en una línea junto al avatar y al menú.
      Nota: pedido por Gaël. El nombre está en una sola constante, `NOMBRE_SITIO` de `src/lib/sitio.ts`; `src/error.html` lo repite a mano. De paso, la política de privacidad declara las columnas `activo` y `eliminado_en` de la 2.10, que se habían quedado sin explicar.

## Futuro

- Guía let / no let / stroke, planificador de clases.
- Ver el marcador de un partido arbitrado en directo desde otro móvil (Supabase Realtime).
- Emparejamiento automático de los jueves (admin), antes tarea 2.7, aplazada por Gaël: el admin marca a los presentes y cada jugador recibe un rival de su mismo grupo con el rating más cercano posible; si un grupo es impar, uno elegido al azar descansa (R22). Idea: sin guardar nada en la base de datos, ordenar por rating y emparejar a los vecinos.
