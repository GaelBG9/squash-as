# Decisiones técnicas

Formato: fecha, decisión, alternativas consideradas, por qué.

## 2026-11-26 - Stack: SvelteKit + Supabase

- **Decisión**: frontend en SvelteKit con TypeScript; backend, base de datos y login con Supabase.
- **Alternativas**: Next.js; Python (FastAPI) + HTML + HTMX.
- **Por qué**: SvelteKit es más simple de aprender que Next.js y permite una web moderna y fluida en móvil. Supabase evita programar un servidor: incluye PostgreSQL, login con Google y permisos por filas, con un plan gratuito suficiente para un AS.

## 2026-11-26 - Claude puede subir ramas y fusionar PRs

- **Decisión**: Claude sube la rama de cada tarea, abre la PR y la fusiona tras CI verde y aprobación de Gaël.
- **Alternativas**: que Gaël haga todos los push a mano.
- **Por qué**: el flujo manual (parches, PRs) era fuente de errores; se mantienen prohibidos el push directo a `main` y el force push.

## 2026-11-26 - Ranking: Glicko-2

- **Decisión**: clasificación de nivel con Glicko-2.
- **Alternativas**: ELO clásico.
- **Por qué**: Glicko-2 tiene en cuenta la incertidumbre (RD), así que es más justo con jugadores nuevos o que juegan poco.

## 2026-11-26 - Conexión a Supabase: supabase-js y variables en tiempo de ejecución

- **Decisión**: usar la librería oficial `@supabase/supabase-js`. La URL y la clave pública se declaran en `src/env.ts` (`defineEnvVars` de SvelteKit 3) como variables públicas no estáticas, y se leen con `$app/env/public`.
- **Alternativas**: llamar a la API REST de Supabase a mano con `fetch`; variables estáticas (se fijan al compilar).
- **Por qué**: supabase-js es la vía documentada y la necesitaremos para el login y los permisos. Las variables no estáticas se leen al arrancar la app, así la CI (que no tiene `.env`) verifica el código sin fallar, y si falta una la página lo dice en vez de romperse.

## 2026-11-26 - Permisos de `jugadores`: RLS + trigger, probados con SQL

- **Decisión**: RLS decide qué filas puede ver o cambiar cada usuario (la suya; el admin, todas). Un trigger (`proteger_campos_jugador`) decide qué columnas: un jugador normal solo cambia su nombre. Los permisos se prueban con scripts en `supabase/tests/` que simulan usuarios conectados en el SQL Editor.
- **Alternativas**: permisos por columnas con `GRANT UPDATE (nombre)` (también limitaría al admin, que usa el mismo rol `authenticated`); pgTAP o la CLI de Supabase con Docker para los tests.
- **Por qué**: RLS solo trabaja por filas, y sin el trigger un jugador podría ponerse `rol = admin` o cambiarse el rating. Los scripts SQL no necesitan instalar nada; pasar a la CLI de Supabase queda para cuando haya más tablas.

## 2026-11-26 - Login con Google: @supabase/ssr y perfil creado por trigger

- **Decisión**: la sesión se guarda en cookies con `@supabase/ssr`; `src/hooks.server.ts` crea un cliente de Supabase por petición y verifica el usuario con `auth.getUser()`. El perfil en `jugadores` lo crea un trigger sobre `auth.users` al primer login. El rol admin se da a mano con una línea SQL, sin guardar ningún email en el repo.
- **Alternativas**: login solo en el navegador con `supabase-js` (el servidor no sabría quién está conectado); crear el perfil desde el código de la app tras el login; escribir el email del admin en el SQL.
- **Por qué**: es la forma documentada por Supabase para SvelteKit y permite que las páginas del servidor respeten los permisos RLS de cada jugador. El trigger garantiza que toda cuenta tiene perfil, venga de donde venga. El email es un dato personal y el repo está en GitHub.

## 2026-11-26 - Finales de línea: LF en todos los sistemas con `.gitattributes`

- **Decisión**: un `.gitattributes` con `* text=auto eol=lf` hace que Git guarde y descargue todos los archivos de texto con LF, también en Windows.
- **Alternativas**: pedir a cada persona que configure `core.autocrlf=false` en su Git; configurar Prettier con `endOfLine: "auto"`.
- **Por qué**: la regla viaja con el repo y manda sobre la configuración de cada ordenador, así nadie tiene que acordarse de nada. Prettier y la CI (Linux) esperan LF; aceptar los dos finales solo escondería el problema.

## 2026-11-26 - Diseño base: estilo "Pelota", CSS propio y fuentes alojadas en la app

- **Decisión**: estilo B · Pelota elegido entre tres maquetas (verde de pista, los dos puntos amarillos de la pelota de competición, tipografía Barlow / Barlow Condensed). Colores, tipografías y espacios son variables CSS en `src/lib/estilos/tema.css`, con modo oscuro automático; los componentes reutilizables están en `src/lib/componentes/`. Las fuentes vienen de `@fontsource/barlow` y `@fontsource/barlow-condensed`. El menú se define en `src/lib/navegacion.ts` con rutas tipadas (`RouteId`) y solo lista páginas que existen.
- **Alternativas**: un framework de CSS (Tailwind) o una librería de componentes; cargar las fuentes desde Google Fonts; la fuente del sistema (estilo A).
- **Por qué**: con pocas pantallas, CSS propio con variables es fácil de entender y no añade herramientas. Alojar las fuentes en la app evita que cada visita contacte con Google (privacidad de los jugadores) y funciona sin conexión a terceros. Tipar las rutas del menú hace que un enlace a una página inexistente no compile.

## 2026-11-26 - Alojamiento en Vercel y política de privacidad generada desde el código

- **Decisión**: la web se aloja en Vercel (plan Hobby gratuito) con el `adapter-auto` que ya tenemos, que detecta Vercel solo. La política de privacidad es una página de la app (`/privacidad`), enlazada desde el pie de todas las páginas. La lista de datos que muestra viene de `src/lib/privacidad.ts`, que obliga (al compilar y en un test) a explicar cada columna de `jugadores`.
- **Alternativas**: Netlify (parecido); Cloudflare Pages (habría que añadir su adaptador); un VPS (cuesta dinero y hay que mantenerlo). Para la política, un texto suelto o un documento externo.
- **Por qué**: Vercel funciona sin dependencias nuevas y despliega solo en cada merge a `main`. Google pide una página principal pública y una política de privacidad para publicar la app en producción. Generar la lista desde el código evita que la política se quede desactualizada cuando añadamos datos.

## 2026-11-26 - Interfaz en francés, código en español

- **Decisión**: todo lo que ve el usuario está en francés: textos, títulos, mensajes de error, textos para lectores de pantalla, fechas (`toLocaleDateString('fr')`), `lang="fr"` y las URLs (la política de privacidad pasa de `/privacidad` a `/confidentialite`). Se tutea al jugador, como en un club. Los nombres de variables, comentarios y la documentación siguen en español.
- **Alternativas**: una librería de traducción (i18n) con varios idiomas; traducir también el código.
- **Por qué**: los miembros del AS hablan francés y la app tiene un solo idioma, así que una librería i18n sería complejidad sin uso. Cambiar los nombres del código no aporta nada al usuario y rompería la coherencia con la documentación.

## 2026-11-26 - Email privado en una tabla aparte (`jugadores_privado`)

- **Decisión**: el email sale de `jugadores` y pasa a `jugadores_privado (id, email)`, con RLS "cada uno su fila, el admin todas" y solo lectura desde la app. El trigger de alta crea las dos filas. La política de privacidad dice quién ve cada dato a partir de la tabla en la que está (`quienLoVe` en `src/lib/privacidad.ts`).
- **Alternativas**: dejar el email en `jugadores` y quitar el permiso de lectura de esa columna (`revoke select (email)`), con una función especial para el admin; una vista que oculte el email de los demás.
- **Por qué**: RLS solo filtra filas, no columnas. El admin usa el mismo rol `authenticated` que los demás, así que con permisos por columna tampoco él podría leer los emails, y un `select *` daría error. Una vista no basta si la tabla sigue legible por la API. Con una tabla aparte se reutiliza el mismo patrón de RLS que ya conocemos y se prueba igual, con scripts SQL.

## 2026-11-27 - Partidos: solo se crean con la función `registrar_partido`

- **Decisión**: los partidos se guardan en `partidos` y su marcador en `juegos`. La app solo puede leer estas tablas; para crear un partido llama (`rpc`) a la función `registrar_partido` (`security definer`), que comprueba el marcador según el formato (R12), pone a quien llama como jugador A y como quien registra (R13) y deja el partido "pendiente". Las mismas reglas están en `src/lib/marcador.ts` para avisar en el formulario antes de enviar.
- **Alternativas**: dejar que la app inserte en las tablas con permisos RLS y comprobar el marcador con restricciones (`check`) o triggers; comprobar el marcador solo en SvelteKit.
- **Por qué**: el partido y sus juegos se guardan en una sola transacción (todo o nada), y nadie puede saltarse las reglas llamando a la API de Supabase a mano (por ejemplo, registrarse un partido ya "confirmado" o entre otros dos jugadores). Repetir las reglas en TypeScript da mensajes de error inmediatos y probados con Vitest; la base de datos sigue siendo la que manda.

## 2026-11-27 - Responder a un partido: función `responder_partido` y columna `respondido_en`

- **Decisión**: el rival confirma o rechaza llamando a la función `responder_partido` (`security definer`), que comprueba que quien llama es el jugador B y no quien registró (R2, R13) y que el partido sigue "pendiente". El cambio se hace con un solo `update ... where estado = 'pendiente'`, así dos respuestas a la vez no pueden pisarse. Una respuesta es definitiva. Se guarda cuándo se respondió en `partidos.respondido_en`. En la app, una sola form action (`?/repondre`) con dos botones `name="respuesta"`; los partidos que esperan mi respuesta salen arriba, en "À confirmer".
- **Alternativas**: dar permiso `UPDATE` sobre `partidos` con una política RLS para el jugador B; dos actions separadas (`?/confirmer` y `?/refuser`); poder cambiar de opinión tras responder.
- **Por qué**: con RLS el rival podría cambiar también el marcador o el ganador, y RLS no controla columnas (como con el email). La función reutiliza el patrón de `registrar_partido`. Una sola action con el valor del botón evita duplicar código. Que la respuesta sea definitiva hace que la tarea 1.3 pueda calcular Glicko-2 una sola vez por partido. Confirmar todavía no cambia los ratings: es la tarea 1.3.

## 2026-11-27 - Glicko-2 en SQL, un periodo por partido y RD que crece por semanas sin jugar

- **Decisión**: el algoritmo está en la función SQL `glicko2` (pura, sin tablas), probada con el ejemplo del artículo de Glickman (1500 / 200 → 1464,06 / 151,52 / 0,05999) en `supabase/tests/0008_glicko2.sql`, con τ = 0,5. `responder_partido` llama a `aplicar_glicko2(partido)` (`security definer`, no accesible desde la app) al confirmar: actualiza a los dos jugadores a la vez con los valores que tenía cada uno antes del partido y escribe dos filas en `historial_rating` (jugador, partido, fecha del partido, rating, RD, volatilidad). Cada partido es un periodo de Glicko-2. Antes del cálculo, el RD de cada jugador crece por las semanas vacías desde su último partido (`rd_tras_inactividad`: φ² + semanas · σ², sin pasar de 350). La migración cuenta una vez los partidos confirmados antes de esta tarea, en el orden en que se confirmaron.
- **Alternativas**: programar Glicko-2 en TypeScript (la app no puede escribir los ratings, así que habría que repetirlo en SQL); periodos fijos (por ejemplo, un cálculo cada mes con todos los partidos del mes); no hacer crecer el RD con la inactividad; un periodo de un mes en vez de una semana.
- **Por qué**: el cálculo tiene que hacerse donde se guardan los ratings, en una sola transacción con la confirmación: si falla, el partido tampoco se confirma. Una sola implementación evita dos códigos que se desincronicen; a cambio, sus tests son scripts SQL que no lanza la CI. Un periodo por partido es más sencillo y el jugador ve el cambio al momento. La semana coincide con la clase de los jueves: con σ = 0,06, un RD de 50 pasa a unos 90 tras un año sin jugar. Guardar el partido en el historial dice qué partido movió cada rating e impide contarlo dos veces (`unique (jugador, partido)`).

## 2026-11-27 - Validación automática sin aviso al admin

- **Decisión**: un partido sin respuesta a los 15 días pasa a "confirmado" sin enviar ningún mensaje (R8). La pregunta abierta 4 sobre el canal del aviso queda respondida.
- **Alternativas**: un email o una notificación en la app al admin por cada validación automática.
- **Por qué**: Gaël no quiere llenarse de avisos; con pocas decenas de jugadores, los casos dudosos se pueden revisar en la lista de partidos. También evita elegir y configurar un servicio de envío de emails.

## 2026-11-27 - Validación automática con pg_cron cada hora

- **Decisión**: la extensión pg_cron de Supabase llama cada hora (`0 * * * *`) a `validar_partidos_vencidos()`, que pasa a "confirmado" los partidos pendientes registrados hace 15 días o más, del más antiguo al más reciente, y aplica Glicko-2 a cada uno en la misma transacción. Una columna nueva, `partidos.validado_automaticamente`, distingue estas validaciones de una confirmación del rival; `respondido_en` guarda el momento de la validación. La función tiene un parámetro `p_ahora` para probar "el 16 de marzo" sin esperar 15 días, y la app no puede llamarla. Hasta que pasa el despertador, el rival todavía puede responder, y vale su respuesta. En "Mes matchs", un partido pendiente dice qué día se confirmará solo.
- **Alternativas**: un cron de Vercel que llame a la base de datos (necesita guardar en Vercel la clave secreta de Supabase); validar "al vuelo" cuando alguien abre la app (sin visitas, los ratings no cambian); pasar una vez al día (un partido del 1 de marzo podría validarse el 17).
- **Por qué**: pg_cron viene con Supabase (también en el plan gratuito), funciona dentro de la base de datos sin claves ni servidores nuevos y reutiliza `aplicar_glicko2`. Cada hora cumple el criterio "el 16 de marzo" con un coste insignificante. Si el proyecto gratuito está en pausa, pg_cron no se ejecuta: al reactivarlo, la primera pasada valida los partidos atrasados en orden.

## 2026-11-27 - Clasificación: consulta con `!inner`, RD de hoy calculado en TypeScript y filtro por URL

- **Decisión**: la página `/classement` (solo con sesión, R10) lee `jugadores` con `historial_rating!inner(fecha)`: `!inner` deja fuera a quien no tiene ninguna fila de historial, es decir, ningún partido confirmado. La ordenación (rating de mayor a menor, y por nombre si empatan), el número de partidos y el RD de hoy se calculan en `src/lib/clasificacion.ts`, probado con Vitest. El RD de hoy usa la fórmula de `rd_tras_inactividad` copiada en TypeScript (`rdTrasInactividad`), con los mismos casos de prueba que el script SQL. Una sola clasificación para los dos grupos con un filtro `?groupe=1` / `?groupe=2` hecho con un formulario GET (R15, pregunta abierta 11).
- **Alternativas**: una vista SQL o una función `rpc` que devuelva la clasificación ya calculada; mostrar el RD guardado (el del último partido); dos clasificaciones separadas; un filtro solo en el navegador (con JavaScript).
- **Por qué**: sin migración SQL, todo se prueba con Vitest y la CI lo comprueba. El RD que se muestra no se guarda: el que cuenta para el siguiente partido lo sigue calculando la base de datos, así que la copia en TypeScript solo afecta a lo que se ve, y los tests compartidos la mantienen igual. Con pocas decenas de jugadores, leer todas sus fechas de partido es barato. Glicko-2 ya mezcla a los dos grupos, así que una lista común es coherente, y el filtro responde a quien solo quiere ver su grupo. El formulario GET funciona sin JavaScript, deja la URL compartible y el botón "atrás" vuelve al filtro anterior.

## 2026-11-27 - Rendimiento: sesión con `getClaims()`, medición con `Server-Timing` y animaciones de Svelte

- **Decisión**: la sesión se comprueba con `supabase.auth.getClaims()` una sola vez por petición (`src/lib/sesion.ts`); el layout y la página comparten el resultado. Cada respuesta lleva la cabecera `Server-Timing` con el tiempo total y el de las consultas a Supabase (`src/lib/medicion.ts`). En la interfaz: barra de carga al cambiar de página (`navigating` de `$app/state`), botones que se hunden al tocarlos y muestran un círculo que gira mientras envían (`Boton cargando`), filtro de la clasificación marcado al instante, fundido corto entre páginas y menú que se despliega con `svelte/transition`, `touch-action: manipulation` y precarga del código de los enlaces visibles. Las animaciones de Svelte duran 0 con "reducir movimiento" (`src/lib/movimiento.ts`).
- **Alternativas**: seguir con `getUser()` (un viaje de red a Supabase en cada llamada, dos por página); medir solo en local o con una herramienta externa de monitorización; una librería de animaciones o de componentes.
- **Por qué**: `getUser()` pregunta a Supabase cada vez; `getClaims()` comprueba la firma de la sesión con la clave pública, que se descarga una vez y se guarda en memoria, y si el proyecto aún usa la clave antigua hace lo mismo que `getUser()`, así que no empeora nada. La app solo usa el id del usuario, que va en la sesión firmada. `Server-Timing` mide también en Vercel sin servicios nuevos ni datos personales. Svelte ya trae transiciones, así que no hace falta ninguna dependencia. La región de Vercel queda para la tarea 1.7, porque depende de la región del proyecto Supabase.

## 2026-11-27 - Las páginas de Vercel se ejecutan en Dublín, junto a Supabase

- **Decisión**: `vercel.json` fija `"regions": ["dub1"]` (Dublín), la región de Vercel más cercana al proyecto Supabase (`eu-west-1`, Irlanda).
- **Alternativas**: elegir la región en el panel de Vercel (Settings → Functions); exportar `config = { regions: [...] }` desde SvelteKit (pide cambiar `adapter-auto` por `adapter-vercel`); dejar Washington, la región por defecto.
- **Por qué**: cada página hace varias consultas a Supabase una tras otra; desde Washington cada una cruza el Atlántico, y desde Dublín se quedan en la misma ciudad. Un archivo en el repo queda versionado y revisado en la PR, cosa que no pasa con un ajuste del panel, y no añade dependencias. Para un jugador en Francia, Dublín también está más cerca que Washington.

## 2026-11-27 - Torneos: escritura solo con funciones de admin y temporada calculada

- **Decisión**: `torneos` e `inscripciones` solo se leen desde la app; para escribir están `crear_torneo`, `inscribir_jugador` y `desinscribir_jugador` (`security definer`), que comprueban `es_admin()`. `inscribir_jugador` bloquea la fila del torneo (`for update`) antes de contar los inscritos. La temporada es una columna generada a partir de la fecha (R25). Las páginas saben si eres admin con `parent()`, que reutiliza el perfil ya leído por el layout.
- **Alternativas**: políticas RLS de `insert`/`delete` para el admin; contar los 16 con un trigger; escribir la temporada a mano; volver a leer el perfil en cada página.
- **Por qué**: es el mismo modelo que los partidos (una sola puerta de entrada, mensajes de error en francés). Sin el bloqueo, dos inscripciones simultáneas con 15 inscritos podrían contar 15 las dos y dejar 17. Una columna generada no se puede escribir, así que nunca hay temporadas mal escritas. Ocultar los botones en la interfaz no protege nada: quien protege es la base de datos, y la interfaz solo evita enseñar lo que no se puede usar.

## 2026-11-28 - Cuadro: filas solo para plazas decididas, generado en SQL

- **Decisión**: la tabla `cuadros` guarda una fila por plaza (torneo, cuadro, ronda, posición, jugador), pero solo cuando la plaza está decidida: con jugador, la ocupa él; con jugador `null`, es un exento; sin fila, falta jugar un partido. `generar_cuadro` (`security definer`, solo el admin, con el torneo bloqueado con `for update`) coloca a los inscritos con el orden clásico de 16 (1, 16, 8, 9, 5, 12, 4, 13, 3, 14, 6, 11, 7, 10, 2, 15), ordenados por rating, RD y nombre, y resuelve los exentos ronda a ronda. El número de cabeza de serie no se guarda: sale de la posición en la 1.ª ronda. `partidos` recibe ya la columna `torneo`, para que `borrar_cuadro` sepa si hay partidos. `src/lib/cuadro.ts` agrupa las plazas en cruces para la página y tiene una copia del cálculo (`generarPlazas`) probada con Vitest con los mismos casos que el script SQL.
- **Alternativas**: crear de entrada las 30 plazas del cuadro vacías (entonces `null` significaría a la vez "exento" y "todavía no se sabe"); calcular el cuadro en TypeScript y enviarlo a la base de datos (habría que volver a comprobarlo allí); guardar una columna con el número de cabeza de serie; desempatar al azar.
- **Por qué**: sin filas "por decidir", el modelo del cahier (jugador vacío = exento) se mantiene sin ambigüedad, y la 2.3 solo tiene que insertar la plaza del ganador. Generar en la base de datos, en una transacción con el torneo bloqueado, impide que alguien se inscriba a mitad de la generación y que la app fabrique un cuadro falso. El orden clásico hace que los exentos caigan frente a los mejores cabezas (R18) y que el 1 y el 2 solo se crucen en la final. El desempate por RD y nombre lo eligió Gaël: siempre da el mismo cuadro.

## 2026-11-28 - Partidos de torneo: `registrar_partido` con torneo, trigger de avance y campeón en la ronda 5

- **Decisión**: `registrar_partido` recibe un parámetro opcional `p_torneo`. Con él, el partido es de tipo "torneo" y la función comprueba que no es libre, que los dos jugadores se enfrentan en el cuadro principal (`cruce_en_cuadro`: misma ronda, posiciones 2p-1 y 2p) y que ese cruce no tiene ya un partido pendiente o confirmado; bloquea el torneo (`for update`) para que los dos jugadores no registren el mismo partido a la vez. La ronda no se guarda en el partido: se deduce de las plazas. Un trigger `avanzar_ganador` (`after update of estado`) coloca al ganador en la ronda r+1, posición p, cuando un partido de torneo pasa a "confirmado". El ganador de la final va a la ronda 5, que tiene una sola plaza: la del campeón. Una restricción `torneo_no_libre` protege además la tabla. En la app, el cuadro enseña en cada cruce el partido (marcador o "en attente de confirmation") y, a los dos jugadores del cruce, el botón "Enregistrer le résultat", que abre el formulario de partido con el torneo y el rival ya elegidos.
- **Alternativas**: una función nueva `registrar_partido_torneo`; llamar a una función de avance desde `responder_partido` y `validar_partidos_vencidos` en vez de un trigger; guardar al campeón en una columna `torneos.campeon`; guardar la ronda y la posición en cada partido; dejar registrar partidos de torneo desde "Mes matchs" eligiendo el torneo.
- **Por qué**: un solo `registrar_partido` mantiene una sola copia de las reglas del marcador. El trigger cubre los dos caminos de confirmación (el rival y la validación automática) sin tocarlos, y se ejecuta en la misma transacción: si el avance falla, el partido no se confirma. La ronda 5 sigue la misma regla que el resto del cuadro, y la clasificación de la 2.5 solo tendrá que mirar la ronda más alta de cada jugador (5 campeón, 4 finalista, 3 semifinal...). Gaël eligió la ronda 5. Deducir el cruce de las plazas evita datos repetidos que podrían no coincidir; con la consolación (2.4) habrá que decir de qué cuadro es el partido. Empezar desde el cuadro evita elegir mal el rival o el torneo.

## 2026-11-28 - Consolación: misma tabla, empieza en cuartos y el cuadro del partido se deduce

- **Decisión**: la consolación usa la tabla `cuadros` con `cuadro = 'consolacion'`. El perdedor del cruce p de primera ronda del principal entra en la posición p de la ronda 2 de la consolación; su ganador ocupa la ronda 5, como en el principal. Un cruce de primera ronda con un exento deja un exento en la consolación. Solo hay consolación con al menos 2 partidos de verdad en primera ronda (10 inscritos o más). Los exentos se resuelven con `resolver_exentos`, que ahora se llama al generar el cuadro y cada vez que se decide una plaza, porque en la consolación un exento puede esperar a un perdedor que aún no se conoce. `colocar_consolacion` decide las plazas de la ronda 2 a partir de la primera ronda del principal y de sus partidos confirmados; la llaman `generar_cuadro` y el trigger `avanzar_ganador` (tras un partido de primera ronda), y es repetible, así que el script 0013 la usa también para los torneos que ya tenían cuadro. Los partidos no guardan de qué cuadro son: `cruce_en_cuadro` busca en los dos y devuelve el cuadro.
- **Alternativas**: una columna `cuadro` en `partidos` o un parámetro en `registrar_partido` (lo que proponía la nota de la hoja de ruta); una consolación de 16 plazas que empiece en la ronda 1; volver a sembrar a los perdedores por rating; crear la consolación aunque solo haya un perdedor.
- **Por qué**: dos jugadores se cruzan como mucho una vez en todo el torneo (los dos de un cruce de consolación perdieron en primera ronda, así que no jugaron entre sí), de modo que el cuadro se deduce de las plazas sin guardar un dato que podría no coincidir con ellas. Usar la posición del cruce conserva la estructura del cuadro clásico, reutiliza todas las reglas del principal y hace que los exentos de la consolación caigan frente a los perdedores de los mejores cabezas. Con un solo perdedor no hay ningún partido que jugar. Gaël aprobó el plan.

## 2026-11-29 - Clasificación de torneos: ronda más alta del cuadro principal, calculada en TypeScript

- **Decisión**: la página `/classement/tournois` lee en una sola consulta las plazas con jugador del cuadro principal de todos los torneos (`cuadros` con `torneos(temporada)` y `jugadores(id, nombre)`). `src/lib/clasificacion-torneos.ts`, probado con Vitest, toma la ronda más alta de cada jugador en cada torneo (5 campeón 100, 4 finalista 70, 3 semifinal 50, 2 cuartos 30, 1 primera ronda 10), suma los torneos de la temporada elegida y da el mismo puesto a quien empata a puntos (1, 2, 2, 4), ordenados por nombre. La temporada se elige con un formulario GET `?saison=2025-2026`; por defecto, la actual (R25). Dos pestañas, « Niveau » y « Tournois », unen las dos clasificaciones bajo la entrada « Classement » del menú. Gaël aprobó dos reglas que el cahier no decía (añadidas a R21): un exento cuenta como ronda alcanzada, y un torneo en curso ya da sus puntos.
- **Alternativas**: una vista o función SQL que devuelva la clasificación; filtrar la temporada en la consulta (`torneos!inner` + `eq`); contar solo los torneos terminados; dar a un exento los puntos de la última ronda que jugó de verdad; una entrada nueva en el menú.
- **Por qué**: sin migración, todo se prueba con Vitest y la CI lo comprueba, como la clasificación Glicko-2 (1.5). Los puntos ya están en las plazas: no hace falta guardarlos y nunca se desincronizan con el cuadro. Leer todas las temporadas son unas 30 filas por torneo (4 torneos al año) y además da la lista de temporadas para el selector. Contar la ronda alcanzada es lo habitual en los torneos y no necesita mirar los partidos; dar los puntos de un torneo en curso evita tener que decidir cuándo termina un torneo, y los puntos nunca bajan.

## 2026-11-29 - Estadísticas: calculadas en TypeScript, en Accueil y en `/statistiques`

- **Decisión**: `src/lib/estadisticas.ts`, probado con Vitest, lee los partidos `confirmado` con sus juegos (`partidos` con `juegos(puntos_a, puntos_b)`) y calcula por jugador partidos, victorias, empates, derrotas, juegos y puntos ganados/perdidos, con sus porcentajes. Los puntos A son del jugador A, así que cada partido se suma desde el lado de cada uno. Accueil muestra « Mes statistiques » (solo tus partidos, con un filtro `or` por tu id de la sesión) y la página nueva `/statistiques` (solo con sesión, R10, entrada en el menú) muestra a todos los jugadores con al menos un partido confirmado, por nombre, con el tuyo resaltado. Las dos usan el componente `TarjetaEstadisticas`. Gaël eligió que un empate cuente como partido jugado: % = victorias / partidos (añadido a R12).
- **Alternativas**: una vista o función SQL que devuelva las estadísticas ya calculadas; guardar contadores en `jugadores` y actualizarlos al confirmar; solo tus estadísticas en Accueil o solo una página por jugador; no contar los empates en el porcentaje.
- **Por qué**: sin migración, todo se prueba con Vitest y la CI lo comprueba, como las dos clasificaciones. Los contadores guardados podrían desincronizarse (y la anulación de la 2.9 obligaría a corregirlos); calcularlos cada vez a partir de los partidos confirmados nunca falla. Pendientes, rechazados y futuros anulados quedan fuera con un solo filtro `estado = 'confirmado'` (R1, R24). El límite de 1000 filas por consulta de Supabase queda apuntado en la hoja de ruta.

## 2026-11-29 - Interfaz pulida: panel de Accueil, iconos propios y versión PC

- **Decisión**: Gaël eligió entre maquetas (como en la 0.7) una mezcla. Accueil es un panel con: la tarjeta de perfil (avatar amarillo, grupo, nivel) con tus dos puestos en pastillas que llevan a cada clasificación; los partidos « À confirmer » con sus botones; « Mes statistiques » con el % de victorias y una barra victorias / nuls / défaites; y el próximo torneo (el de fecha más cercana desde hoy). `/statistiques` muestra a cada jugador con tres jauges « gagnés contre perdus » (matchs, jeux, points), en verde sobre rojo suave. Los iconos están dibujados a mano en SVG en `src/lib/iconos.ts`; colores de victoria, empate y derrota en `tema.css`; componentes nuevos `Avatar`, `Icono`, `ListaVacia`, `BarraResultados` y `RespuestaPartido` (Confirmer / Refuser, compartido por Accueil y `/matchs`). A partir de 900 px el menú pasa a la barra verde y Accueil se ve en dos columnas.
- **Alternativas**: una librería de iconos (Lucide, Tabler) o de componentes; una página distinta para PC; mostrar el menú dentro de Accueil (descartado en las maquetas); un torneo « en cours » en vez de « prochain tournoi ».
- **Por qué**: unos pocos iconos dibujados en el repo no añaden ninguna dependencia y siguen el color del texto (modo oscuro incluido). Con _media queries_ es la misma página en móvil y en PC, sin código duplicado. « Prochain tournoi » se calcula solo con la fecha, sin tener que decidir cuándo termina un torneo. Los cinco datos de Accueil se leen a la vez (`Promise.all`) y un error en uno no impide ver los demás. El rojo y el verde siempre van con texto (« V », « D », « Défaite »), para quien no distingue bien los colores.

## 2026-11-29 - Modo oscuro « Ardoise »: fondos gris neutro

- **Decisión**: el bloque `prefers-color-scheme: dark` de `tema.css` (y la página `error.html`) usa fondos gris neutro (`#141617`, tarjetas `#1e2224`) y un verde menta (`#4cc2a8`) solo para el acento y las victorias; el amarillo pelota no cambia. Gaël eligió esta opción entre cuatro maquetas.
- **Alternativas**: « Nuit marine » (azul noche con botones amarillos), « Parquet » (marrón cálido) o quitar el modo oscuro y dejar siempre el modo claro.
- **Por qué**: con fondo, tarjetas y acento en verde todo se confundía; con fondos neutros el verde vuelve a destacar como en el modo claro y las cartas se separan mejor del fondo. Solo cambian variables CSS: ningún componente se toca.

## 2026-11-29 - Gráficas de evolución: calculadas en TypeScript y dibujadas en SVG a mano

- **Decisión**: `src/lib/evolucion.ts`, probado con Vitest, calcula cuatro series por jugador: rating tras cada partido (`historial_rating`), puesto en la clasificación de nivel al final de cada día con partidos (repitiendo el historial: cada jugador con el rating de su último partido hasta ese día, solo los que ya jugaron, empate por nombre), puesto en la clasificación de torneos de la temporada tras cada torneo (reutiliza `construirClasificacionTorneos` con los torneos jugados hasta ese momento) y % de victorias acumulado. `src/lib/grafica.ts` convierte una serie en las órdenes de un `<path>` SVG (curva suave con los puntos de control a mitad de camino, que nunca se sale del mínimo ni del máximo); `Grafica.svelte` la pinta estirada al ancho de la tarjeta, con el punto final amarillo encima. `/statistiques` muestra tu vista detallada arriba y a los demás en compacto con una mini curva; `/statistiques/[id]` da la vista detallada de cualquier jugador (el id de la URL se comprueba como uuid antes de usarlo en un filtro). El % de victorias va en escala fija 0-100 y sin « variación »: tras el primer partido siempre es 0 o 100 %, y comparar con eso engaña. Gaël eligió el SVG a mano si las gráficas quedaban bonitas (validado con una maqueta y en el navegador).
- **Alternativas**: una librería de gráficas (Chart.js, LayerCake: dependencia nueva); guardar los puestos pasados en una tabla; un punto del puesto de nivel solo en tus partidos (no se vería que los partidos de los demás también te mueven); traer la clasificación de SquashNet o SquashLevels (descartado por Gaël; SquashLevels no tiene API pública).
- **Por qué**: unas pocas curvas pequeñas no justifican una dependencia, y el SVG sigue las variables de color del tema (modo oscuro incluido). Reconstruir los puestos a partir de lo que ya está guardado nunca se desincroniza y la anulación de la 2.9 lo corregirá sola. Si fallan las lecturas de las gráficas, las cifras se ven igual.

## 2026-11-29 - Arbitraje: lista de puntos en el móvil y una función SQL compartida

- **Decisión**: el marcador de `/arbitrage` guarda el partido como la lista de puntos en orden (`aab...`) y calcula a partir de ella el juego en curso, los juegos terminados y el final (`src/lib/arbitraje.ts`, probado con Vitest). La lista se guarda en `localStorage` tras cada punto y se borra al registrar o al abandonar. Al terminar, el formulario envía la lista y el servidor recalcula los juegos antes de llamar a `registrar_partido_arbitrado`, que registra el partido "pendiente" con la fecha de hoy y quien arbitra como `registrado_por`, y exige 11 puntos con 2 de ventaja en cada juego. Las comprobaciones del marcador pasan a una función interna `insertar_partido`, compartida con `registrar_partido`. Desaparece la restricción `registra_un_participante`, y `responder_partido` deja responder a cualquiera de los dos jugadores que no registró el partido. En formato libre, el partido se puede dar por terminado tras un juego.
- **Alternativas**: guardar solo el marcador (« 7-5 ») y una pila aparte para deshacer; enviar al servidor cada punto (más lento en la pista y con red, y nadie más lo ve en directo, R23); copiar las comprobaciones en una segunda función SQL; no guardar nada en el navegador (una recarga o un bloqueo del móvil borraría el partido).
- **Por qué**: con la lista de puntos, deshacer es quitar el último elemento, aunque cerrara un juego o el partido, y el servidor puede rehacer el cálculo sin fiarse de un marcador que viene del navegador. Una sola función con las comprobaciones evita dos versiones que se desincronicen. Pasar `p_torneo` ya deja lista la base de datos para arbitrar partidos de un cuadro (tarea 2.8b).

## 2026-11-29 - Arbitrar desde el cuadro: misma página, jugadores fijados por la URL

- **Decisión**: cada cruce del cuadro con sus dos jugadores y sin partido (los rechazados no cuentan) muestra « Arbitrer » a cualquier conectado; si juego yo, también « Enregistrer le résultat ». El enlace abre `/arbitrage?tournoi=7&a=…&b=…`; la carga comprueba con `buscarCruce` y `partidoDeCruce` que el cruce existe y está libre, y la página solo deja elegir al mejor de 3 o de 5 (R19). El partido guardado en el navegador lleva el torneo: se retoma al volver al mismo cruce, y si había otro partido a medias se pide confirmación antes de abandonarlo. Al registrar se vuelve al cuadro con `?arbitre`.
- **Alternativas**: una página aparte para el marcador de torneo; dejar arbitrar solo a los jugadores del cruce; guardar varios partidos a medias a la vez.
- **Por qué**: la base de datos ya hacía las comprobaciones desde la 2.8 (`p_torneo`), así que basta con la interfaz y un solo marcador para los dos casos. Un solo partido guardado a la vez es más simple, y el aviso evita perder un partido sin querer.
