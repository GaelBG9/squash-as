# Cahier des charges - Plataforma del AS de squash (V1)

## 1. Contexto

El AS de squash tiene dos grupos de jugadores (grupo 1 y grupo 2), una clase todos los jueves y 4 torneos al año. Hoy no existe una herramienta común para la lista de miembros, los resultados, las clasificaciones y la organización de los torneos.

## 2. Objetivo

Una aplicación web simple, moderna y usable desde el móvil que centralice:

- la lista de miembros,
- los resultados de los partidos (torneos y entrenamientos),
- dos clasificaciones (torneos y nivel Glicko-2),
- la organización de los torneos con cuadros de 16,
- las estadísticas de cada jugador,
- un marcador para arbitrar partidos en directo.

## 3. Alcance

### Incluido en la V1

- Login con Google.
- Lista de miembros con su grupo (1 o 2).
- Registro de partidos con confirmación del rival.
- Clasificación general de torneos.
- Clasificación de nivel con Glicko-2 (torneos y entrenamientos).
- Organización de torneos con cuadros de 16.
- Estadísticas por jugador.
- Arbitraje en directo (marcador punto a punto en el móvil del árbitro).

### Excluido de la V1 (posibles proyectos futuros)

- Guía de decisiones let / no let / stroke.
- Planificador de clases con ejercicios.
- Ver en directo, desde otro móvil, el marcador de un partido arbitrado.
- Emparejamiento automático para la clase de los jueves (aplazado: ver R22).

### Excluido definitivamente

- Control de asistencia a las clases.

## 4. Usuarios y roles

- **Jugador**: cualquier persona con cuenta Google puede conectarse y obtiene este rol automáticamente.
- **Administrador**: Gaël (responsable del proyecto). Gestiona miembros y torneos y puede anular partidos. Puede haber varios administradores: cualquiera de ellos nombra a otros (R9).

## 5. Funcionalidades (historias de usuario)

### MVP

1. Como jugador, quiero conectarme con mi cuenta Google para no tener que crear una contraseña.
2. Como jugador, quiero registrar el resultado de un partido para que cuente en las clasificaciones.
3. Como rival, quiero confirmar o rechazar un resultado para evitar errores o trampas.
4. Como jugador, quiero ver la clasificación Glicko-2 para conocer mi nivel respecto a los demás.

### V2

5. Como administrador, quiero crear un torneo y generar un cuadro de 16 para organizarlo.
6. Como jugador, quiero ver la clasificación general de torneos de la temporada.
7. Como jugador, quiero ver mis estadísticas (partidos, juegos y puntos ganados/perdidos, porcentajes).
8. (Futuro) Como administrador, quiero generar los emparejamientos del jueves automáticamente para ahorrar tiempo.
9. Como jugador, quiero arbitrar un partido punto a punto en mi móvil para que el resultado se registre solo al terminar.
10. Como jugador eliminado en primera ronda de un torneo, quiero jugar un cuadro de consolación para jugar más partidos.
11. Como administrador, quiero anular un partido confirmado por error para que deje de contar en las clasificaciones.
12. Como administrador, quiero desactivar o eliminar la cuenta de un jugador para que quien deja el club no salga en las clasificaciones y para borrar sus datos cuando lo pida.
13. Como administrador, quiero corregir el nombre o la fecha de un torneo y borrar un torneo creado por error.

## 6. Modelo de datos

Una "entidad" es un tipo de objeto que se guarda en la base de datos (una tabla).

| Entidad             | Campos principales                                                                                                                                                                                                                                                                  | Relaciones                          |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Jugador             | id, nombre, email Google (privado: R11), grupo (1/2), rol, rating, RD, volatilidad, activo, eliminado en (R27, R28)                                                                                                                                                                 | -                                   |
| Partido             | id, fecha, tipo (torneo/entrenamiento), formato (libre/mejor de 3/mejor de 5), jugador A (quien registra, o el elegido por el árbitro), jugador B (rival), ganador (vacío si empate), estado (pendiente/confirmado/rechazado/anulado), registrado por, registrado en, respondido en | 2 jugadores; 0 o 1 torneo           |
| Juego               | id, partido, número, puntos A, puntos B                                                                                                                                                                                                                                             | pertenece a un partido              |
| Torneo              | id, nombre, fecha, temporada (calculada, R25)                                                                                                                                                                                                                                       | tiene inscritos, cuadros y partidos |
| Inscripción         | torneo, jugador                                                                                                                                                                                                                                                                     | máximo 16 por torneo                |
| Cuadro              | id, torneo, cuadro (principal/consolación), ronda (1 a 4; la 5 es la plaza del campeón), posición, jugador (vacío si exento)                                                                                                                                                        | pertenece a un torneo               |
| Historial de rating | jugador, partido, fecha del partido, rating, RD, volatilidad (valores tras cada partido confirmado)                                                                                                                                                                                 | permite la gráfica de evolución     |

RD (rating deviation) = la incertidumbre de Glicko-2 sobre el nivel del jugador.

## 7. Reglas de negocio

- R1. Un partido solo cuenta en las clasificaciones y estadísticas cuando el rival lo ha confirmado.
- R2. Quien registra el resultado no puede confirmarlo él mismo.
- R3. La clasificación de nivel usa Glicko-2 e incluye partidos de torneo y de entrenamiento.
- R4. La clasificación general solo usa los resultados de torneos.
- R5. Un cuadro de torneo tiene 16 plazas.
- R6. El marcador se guarda juego a juego (por ejemplo 11-7, 9-11, 11-5).
- R7. Cualquier persona con cuenta Google puede registrarse; no hay validación previa por un administrador.
- R8. Si el rival no confirma ni rechaza un partido en 15 días desde su registro, el partido pasa automáticamente a "confirmado", sin avisar a nadie.
- R9. Solo un administrador asigna o cambia el grupo (1, 2 o ninguno) y el rol de un jugador; el jugador solo puede cambiar su nombre. Puede haber varios administradores: un administrador puede nombrar a otro o quitarle el rol, pero no quitarse el suyo, para que el club nunca se quede sin administrador. Una cuenta desactivada no se puede nombrar administradora.
- R10. La lista de jugadores solo es visible para usuarios conectados.
- R11. El email de un jugador solo lo ven él mismo y el administrador; los demás jugadores ven su nombre, grupo, rol y nivel.
- R12. Un partido tiene uno de tres formatos: libre (1 o 2 juegos sueltos, para los entrenamientos; un 1-1 es empate), al mejor de 3 (termina al ganar 2 juegos) o al mejor de 5 (termina al ganar 3). No se controla el tanteo de cada juego (no siempre se juega a 11), pero cada juego tiene un ganador. En las estadísticas, un empate cuenta como partido jugado: el porcentaje de victorias es victorias / partidos.
- R13. Con el formulario, solo uno de los dos jugadores puede registrar un partido; el otro es quien lo confirma o rechaza. Un partido arbitrado lo registra el árbitro, que puede ser un tercero (R23).
- R14. Los ratings Glicko-2 de los dos jugadores se actualizan en cuanto se confirma el partido (cada partido cuenta como un periodo del algoritmo); una victoria cuenta 1, una derrota 0 y un empate 0,5. La incertidumbre (RD) de un jugador crece por cada semana sin jugar antes de su siguiente partido, sin pasar nunca de 350.
- R15. La clasificación Glicko-2 es común a los dos grupos; se puede filtrar por grupo 1 o 2 (los puestos se cuentan entonces dentro del grupo, y los jugadores sin grupo solo salen en la lista completa). Cada jugador aparece con su incertidumbre (RD) de hoy, es decir, con las semanas sin jugar ya sumadas (R14).
- R16. Los cabezas de serie de un torneo se ordenan por rating Glicko-2 el día en que se genera el cuadro. Si dos inscritos tienen el mismo rating, va antes el de menor incertidumbre (RD) y, si siguen empatados, el primero por orden alfabético.
- R17. Un torneo admite como máximo 16 inscritos y cada jugador se inscribe una sola vez. Solo el administrador inscribe jugadores y genera el cuadro. Con el cuadro generado, ya no se puede inscribir ni desinscribir a nadie.
- R18. Hacen falta al menos 2 inscritos para generar el cuadro. Con menos de 16, las plazas vacías son exentos: los mejores cabezas de serie pasan directamente a la segunda ronda. Con muy pocos inscritos (menos de 8), un jugador puede pasar solo varias rondas seguidas (con 2 inscritos, se enfrentan directamente en la final).
- R19. Un partido de torneo se juega al mejor de 3 o de 5 (nunca libre), solo entre dos jugadores que se enfrentan en el cuadro, y cuenta para Glicko-2. Cuando se confirma, el ganador pasa a su plaza de la ronda siguiente. Cada cruce tiene un solo partido: mientras uno está pendiente o confirmado no se puede registrar otro; si se rechaza, se puede volver a registrar. El ganador de la final es el campeón del torneo.
- R20. Los perdedores de primera ronda del cuadro principal juegan un cuadro de consolación (un exento no entra). El perdedor de cada cruce de primera ronda ocupa la plaza de ese cruce en los cuartos de la consolación; si el cruce tenía un exento, esa plaza es un exento. La consolación solo existe si hay al menos 2 partidos en primera ronda (10 inscritos o más). Sus partidos siguen las reglas de R19 (formato, un solo partido por cruce, el ganador avanza) y tienen su propio ganador, que no es el campeón del torneo. Cuentan para Glicko-2 pero no dan puntos en la clasificación general.
- R21. Puntos por torneo en la clasificación general: campeón 100, finalista 70, semifinal 50, cuartos 30, primera ronda 10. La clasificación suma los torneos de una temporada. Estos puntos no tienen relación con el rating Glicko-2. Cuenta la ronda más alta a la que llega el jugador en el cuadro principal, aunque llegue por un exento (un cabeza de serie exento que pierde en cuartos tiene 30 puntos). Un torneo en curso ya da los puntos de la ronda alcanzada, que solo pueden subir a medida que se confirman partidos.
- R22. (Futuro: aplazada, no se desarrolla en la V2) Emparejamiento de los jueves: el administrador marca a los presentes; cada uno recibe un rival de su mismo grupo con el rating más cercano posible. Si un grupo es impar, un jugador de ese grupo, elegido al azar, descansa. La lista de presentes no se guarda.
- R23. Cualquier jugador conectado puede arbitrar un partido: elige los dos jugadores y el formato, y apunta cada punto (puede deshacer el último). Un juego se gana al llegar a 11 puntos con 2 de ventaja (con 10-10 se sigue hasta 12-10, 13-11...). Al terminar, el partido se registra como "pendiente" con todos sus juegos, registrado por el árbitro. Si el árbitro es uno de los jugadores, confirma el otro (R2); si es un tercero, cualquiera de los dos jugadores puede confirmar o rechazar. Nadie más ve el marcador en directo.
- R24. El administrador puede anular un partido confirmado: pasa a "anulado", deja de contar en clasificaciones y estadísticas, y los ratings Glicko-2 se recalculan como si no se hubiera jugado. Un partido de torneo solo se puede anular mientras ninguno de los dos jugadores haya jugado después otro partido de ese torneo; al anularlo, el ganador sale de las rondas siguientes (y, en 1.ª ronda del principal, el perdedor sale de la consolación) y el cruce se puede volver a registrar.
- R25. Una temporada va del 1 de septiembre al 31 de agosto, como el curso escolar. La temporada de un torneo se calcula a partir de su fecha (un torneo del 15 de marzo de 2027 es de la temporada 2026-2027); nadie la escribe a mano.
- R26. El administrador puede borrar el cuadro de un torneo mientras no haya ningún partido de ese torneo registrado (los rechazados no cuentan); las inscripciones se reabren y el cuadro se puede volver a generar.
- R27. El administrador puede desactivar la cuenta de un jugador y reactivarla después. Un jugador desactivado no puede conectarse, no sale en las clasificaciones ni en las listas para elegir rival, jugadores arbitrados o inscritos, y no puede jugar partidos nuevos; sus partidos pasados siguen contando con su nombre. Al desactivarlo se le desinscribe de los torneos que aún no tienen cuadro; en uno con cuadro conserva su plaza. Sus partidos pendientes siguen la regla R8. El administrador no puede desactivar su propia cuenta.
- R28. El administrador puede eliminar la cuenta de un jugador (por ejemplo, si lo pide). Si nunca ha jugado ni tiene plaza en un cuadro, se borra todo. Si no, la cuenta se anonimiza: se borran su email y sus datos de Google, su nombre pasa a ser « Joueur supprimé » y queda desactivada para siempre; sus partidos y los ratings de los demás no cambian. Si vuelve a conectarse con Google, empieza con un perfil nuevo (R7). El administrador no puede eliminar su propia cuenta.
- R29. El administrador puede cambiar el nombre y la fecha de un torneo en cualquier momento, también con el cuadro generado o con partidos jugados. Si la nueva fecha cae en otra temporada (R25), los puntos del torneo pasan a esa temporada en la clasificación general.
- R30. El administrador puede borrar un torneo en cualquier momento. Se borran con él sus inscripciones, sus cuadros y todos sus partidos, sea cual sea su estado. Si alguno estaba confirmado, los ratings Glicko-2 se recalculan como si nunca se hubiera jugado (como en R24). Para borrarlo hay que confirmar varias veces y escribir el nombre exacto del torneo.

## 8. Criterios de aceptación

- Historia 1: un usuario que pulsa "Conectarse con Google" y acepta llega a su perfil; un usuario no conectado no puede registrar partidos.
- Historia 2: tras registrar 3-1 con juegos 11-7, 9-11, 11-5, 11-8, el partido aparece con estado "pendiente" y no cambia ningún rating.
- Historia 2: en formato libre, un 1-1 se guarda como empate; al mejor de 3, un 1-1 no se puede registrar porque el partido no ha terminado.
- Historia 3: cuando el rival confirma, el estado pasa a "confirmado" y los ratings de ambos jugadores cambian; si rechaza, el estado pasa a "rechazado" y los ratings no cambian.
- Historia 3: quien registró el partido no ve el botón "Confirmar".
- Historia 3: un partido registrado el 1 de marzo y sin respuesta pasa a "confirmado" el 16 de marzo y los ratings se actualizan, sin enviar ningún aviso.
- Historia 1: una cuenta Google nueva puede conectarse y registrar un partido sin intervención del administrador.
- Historia 4: la clasificación lista a todos los jugadores con al menos un partido confirmado, ordenados por rating de mayor a menor.
- Historia 4: con el filtro "Groupe 1", solo salen los jugadores del grupo 1, numerados desde 1; un jugador que no juega desde hace un año muestra un RD mayor que el guardado tras su último partido.
- Historia 5: con 16 inscritos, el cuadro tiene 8 partidos en primera ronda y los cabezas de serie 1 y 2 solo pueden enfrentarse en la final.
- Historia 5: con 12 inscritos, los cabezas de serie 1 a 4 están exentos y el cuadro tiene 4 partidos en primera ronda.
- Historia 6: un jugador campeón de un torneo y semifinalista de otro de la misma temporada tiene 150 puntos.
- Historia 7: un jugador con 3 partidos confirmados, 2 ganados, ve "2 victorias / 1 derrota - 67 %"; con 2 victorias, 1 empate y 1 derrota ve un 50 %.
- Historia 8 (futuro): con un número par de jugadores presentes en cada grupo, cada uno recibe exactamente un rival de su grupo; si un grupo es impar, un jugador de ese grupo descansa.
- Historia 9: con 10-10 en un juego arbitrado, el punto siguiente no termina el juego; al terminar, el partido aparece como "pendiente" con todos sus juegos.
- Historia 10: con 16 inscritos, los 8 perdedores de primera ronda forman el cuadro de consolación; con 12, entran 4 y los otros 4 puestos son exentos; con 9, no hay consolación.
- Historia 11: tras anular un partido confirmado, los ratings de los dos jugadores vuelven a los que tendrían sin ese partido.
- Historia 12: tras desactivar a un jugador, ya no puede conectarse ni sale en la clasificación ni en la lista de rivales, pero sus partidos pasados siguen en las estadísticas de sus rivales; al reactivarlo, vuelve todo.
- Historia 13: al cambiar la fecha de un torneo del 15/03/2027 al 15/09/2027, pasa de la temporada 2026-2027 a la 2027-2028; su cuadro y sus partidos no cambian.
- Historia 13: tras borrar un torneo con partidos confirmados, sus partidos desaparecen y los ratings de todos quedan como si nunca se hubieran jugado; si el nombre escrito no coincide, no se borra nada.
- Historia 12: al eliminar a un jugador con partidos, sus partidos aparecen a nombre de « Joueur supprimé », su email ya no existe y los ratings de sus rivales no cambian; al eliminar a uno sin partidos, desaparece del todo.

## 9. Restricciones técnicas

- Frontend: SvelteKit (framework de JavaScript para webs interactivas).
- Backend y base de datos: Supabase (PostgreSQL + login + API automática).
- Presupuesto: 0 euros, plan gratuito de Supabase (500 MB de BD, 2 proyectos activos, pausa tras 1 semana sin actividad).
- Uso principal en móvil.
- Idioma de la interfaz: francés (todo el texto que ven los usuarios, incluidas las URLs y los mensajes de error). El código y la documentación siguen en español.
- Volumen: los miembros de un AS (unas decenas de usuarios).
- Alojamiento del frontend: Vercel (plan Hobby gratuito), desplegado automáticamente en cada merge a `main`.

## 10. Decisiones y su porqué

| Decisión                                         | Razón                                                                                                       |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| SvelteKit                                        | Buen equilibrio entre simplicidad y aspecto moderno; buen proyecto para el CV.                              |
| Supabase                                         | Login con Google integrado, PostgreSQL, permisos por filas, plan gratuito suficiente y open source.         |
| Glicko-2 en vez de ELO                           | Más justo con jugadores que juegan poco o que son nuevos gracias a la incertidumbre (RD).                   |
| Confirmación de resultados                       | Evitar errores y trampas.                                                                                   |
| Registro abierto con Google                      | Simplicidad: nadie tiene que validar nuevas cuentas.                                                        |
| Validación automática a los 15 días, sin aviso   | Ningún resultado queda bloqueado, y sin avisos que acaben ignorados.                                        |
| Sin asistencia a clases                          | Decisión del responsable del proyecto.                                                                      |
| Guía let/stroke y planificador fuera de la V1    | Mantener un alcance realista; quedan como proyectos futuros.                                                |
| Arbitraje en directo en la V2, sin vista en vivo | Útil en los torneos; el resultado sigue pasando por la confirmación. La vista en vivo queda para el futuro. |
| Cabezas de serie por rating Glicko-2             | Siempre disponible, incluso en el primer torneo de la temporada.                                            |
| Emparejamiento de los jueves aplazado            | Decisión del responsable del proyecto; queda como proyecto futuro (R22).                                    |

## 11. Etapas

- **MVP**: login Google, miembros, registro y confirmación de partidos, ranking Glicko-2 (historias 1-4).
- **V2**: torneos con cuadros de 16 y consolación, clasificación general, estadísticas, arbitraje en directo, anulación de partidos, desactivar y eliminar cuentas, editar y borrar torneos (historias 5-7 y 9-13).
- **Futuro**: emparejamiento de los jueves (historia 8), ver el arbitraje en vivo desde otro móvil, guía let/no let/stroke, planificador de clases.

## 12. Preguntas abiertas

1. ~~¿Puede haber más de un administrador en el futuro?~~ Respondida: sí, ver R9.
2. ~~¿Cuántos puntos da cada ronda en la clasificación general de torneos?~~ Respondida: ver R21.
3. ~~¿Los partidos se juegan al mejor de 3 o de 5 juegos? ¿Depende del contexto?~~ Respondida: se elige al registrar (libre, mejor de 3 o mejor de 5; ver R12).
4. ~~¿Por qué canal llega el mensaje al admin?~~ Respondida: no hay mensaje, la validación automática es silenciosa (ver R8). ~~Sigue abierto: ¿puede el admin anular un partido validado automáticamente?~~ Respondida: sí, cualquier partido confirmado (ver R24).
5. ~~¿Cómo se empareja el jueves: por grupo, por nivel Glicko-2 cercano, evitando repetir rivales?~~ Respondida: por grupo y nivel cercano, sin controlar repeticiones (ver R22).
6. ~~¿Se incluye un cuadro de consolación (plate) para los eliminados en primera ronda?~~ Respondida: sí (ver R20).
7. ~~¿Cómo se eligen los cabezas de serie: por rating Glicko-2 o por la clasificación de torneos?~~ Respondida: por rating Glicko-2 (ver R16).
8. ~~¿Qué pasa si hay menos o más de 16 inscritos en un torneo?~~ Respondida: con menos de 16, exentos (R18); más de 16, no se puede (R17).
9. ¿Los partidos de torneo deben pesar más en Glicko-2 que los de entrenamiento?
10. ~~¿Dónde se aloja el frontend (Vercel, Netlify, VPS)?~~ Respondida: Vercel (ver sección 9).
11. ~~¿Los grupos 1 y 2 tienen clasificaciones separadas o una común?~~ Respondida: una común con filtro por grupo (ver R15).
