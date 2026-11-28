-- Tests del cuadro de consolación (tarea 2.4, regla R20).
-- Ejecutar en el SQL Editor DESPUÉS de supabase/sql/0013_consolacion.sql.
--
-- Crea 1 administrador y 16 jugadores DE PRUEBA (el jugador i es el cabeza i) y cuatro
-- torneos de 16, 12, 10 y 9 inscritos. Si un test falla, el bloque se para con
-- "FALLO: ..." y Postgres deshace todo. Si todo va bien, la última consulta muestra
-- "TODOS LOS TESTS OK".
--
-- Recordatorio del cuadro de 16: el cruce k de primera ronda (posiciones 2k-1 y 2k)
-- es, de arriba abajo: 1-16, 8-9, 5-12, 4-13, 3-14, 6-11, 7-10, 2-15. El perdedor del
-- cruce k entra en la posición k de la ronda 2 de la consolación.

do $$
declare
	id_admin constant uuid := '00000000-0000-4000-8000-000000005000';
	-- Cabeza que juega arriba en cada cruce de primera ronda; abajo juega 17 - cabeza.
	arriba constant integer[] := array[1, 8, 5, 4, 3, 6, 7, 2];
	ids uuid[];
	t16 bigint;
	t12 bigint;
	t10 bigint;
	t9 bigint;
	p bigint;
	k integer;
	i integer;
	filas integer;
	fallo_esperado boolean;
begin
	-- Preparación (como dueño de la base de datos) ---------------------------
	insert into auth.users (id, email, raw_user_meta_data)
	values (id_admin, 'pconso.admin@ejemplo.test', '{"full_name": "Admin Prueba"}');
	for i in 1..16 loop
		ids[i] := format('00000000-0000-4000-8000-0000000050%s', lpad(to_hex(i), 2, '0'))::uuid;
		insert into auth.users (id, email, raw_user_meta_data)
		values (ids[i], format('pconso.j%s@ejemplo.test', i),
			json_build_object('full_name', format('Jugador Prueba %s', lpad(i::text, 2, '0'))));
	end loop;
	update public.jugadores set rol = 'admin' where id = id_admin;
	for i in 1..16 loop
		update public.jugadores set rating = 3000 - 10 * i, rd = 100 where id = ids[i];
	end loop;

	-- El admin crea los 4 torneos y genera los cuadros ANTES de jugar: los partidos
	-- cambian los ratings y, con ellos, los cabezas de serie.
	perform set_config('role', 'authenticated', true);
	perform set_config('request.jwt.claims',
		json_build_object('sub', id_admin, 'role', 'authenticated')::text, true);
	t16 := public.crear_torneo('Consolación 16 prueba', '2026-11-01');
	t12 := public.crear_torneo('Consolación 12 prueba', '2026-11-01');
	t10 := public.crear_torneo('Consolación 10 prueba', '2026-11-01');
	t9 := public.crear_torneo('Consolación 9 prueba', '2026-11-01');
	for i in 1..16 loop
		perform public.inscribir_jugador(t16, ids[i]);
		if i <= 12 then perform public.inscribir_jugador(t12, ids[i]); end if;
		if i <= 10 then perform public.inscribir_jugador(t10, ids[i]); end if;
		if i <= 9 then perform public.inscribir_jugador(t9, ids[i]); end if;
	end loop;
	perform public.generar_cuadro(t16);
	perform public.generar_cuadro(t12);
	perform public.generar_cuadro(t10);
	perform public.generar_cuadro(t9);

	-- Test 1: el cuadro principal no cambia (12 inscritos: cabezas 1 a 4 exentos)
	select count(*) into filas from public.cuadros
	where torneo = t12 and cuadro = 'principal' and ronda = 2 and jugador = any (ids[1:4]);
	if filas <> 4 then
		raise exception 'FALLO test 1: % cabezas exentos en 2.ª ronda en vez de 4', filas;
	end if;

	-- Test 2: con 16 inscritos, al generar no hay nada en la consolación (no hay exentos
	-- y ningún partido se ha jugado)
	if exists (select 1 from public.cuadros where torneo = t16 and cuadro = 'consolacion') then
		raise exception 'FALLO test 2: consolación con plazas antes de jugar';
	end if;

	-- Test 3: con 12 inscritos, los cruces de los cabezas 1 a 4 (cruces 1, 4, 5 y 8)
	-- dejan un exento en la consolación; los otros 4 esperan a su perdedor
	select count(*) into filas from public.cuadros
	where torneo = t12 and cuadro = 'consolacion' and ronda = 2 and jugador is null
		and posicion in (1, 4, 5, 8);
	if filas <> 4 or (select count(*) from public.cuadros
			where torneo = t12 and cuadro = 'consolacion') <> 4 then
		raise exception 'FALLO test 3: la consolación de 12 no tiene 4 exentos y nada más';
	end if;

	-- Test 4: borrar el cuadro también borra la consolación, y se puede regenerar
	perform public.borrar_cuadro(t12);
	if exists (select 1 from public.cuadros where torneo = t12) then
		raise exception 'FALLO test 4: quedan plazas tras borrar el cuadro';
	end if;
	perform public.generar_cuadro(t12);

	-- 16 inscritos: se juegan los 8 cruces de primera ronda --------------------------
	-- Gana siempre el cabeza de arriba (el mejor), 2-0; el rival confirma.
	for k in 1..8 loop
		perform set_config('request.jwt.claims',
			json_build_object('sub', ids[arriba[k]], 'role', 'authenticated')::text, true);
		p := public.registrar_partido(ids[17 - arriba[k]], '2026-11-01', 'mejor_de_3',
			'[{"a": 11, "b": 5}, {"a": 11, "b": 7}]', t16);
		perform set_config('request.jwt.claims',
			json_build_object('sub', ids[17 - arriba[k]], 'role', 'authenticated')::text, true);
		perform public.responder_partido(p, 'confirmado');
	end loop;

	-- Test 5: los 8 perdedores (cabezas 9 a 16) están en la consolación, cada uno en la
	-- posición de su cruce, y ningún ganador ha entrado (R20, historia 10)
	for k in 1..8 loop
		if not exists (select 1 from public.cuadros
				where torneo = t16 and cuadro = 'consolacion' and ronda = 2 and posicion = k
					and jugador = ids[17 - arriba[k]]) then
			raise exception 'FALLO test 5: el perdedor del cruce % no está en la consolación', k;
		end if;
	end loop;
	select count(*) into filas from public.cuadros where torneo = t16 and cuadro = 'consolacion';
	if filas <> 8 then
		raise exception 'FALLO test 5: % plazas de consolación en vez de 8', filas;
	end if;

	-- Test 6: un partido de consolación se registra entre dos jugadores que se enfrentan
	-- en ella (cruce 1: perdedores de 1-16 y 8-9, o sea 16 contra 9) y su ganador avanza
	-- a la ronda 3 de la consolación; cuenta para Glicko-2 (historial)
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[9], 'role', 'authenticated')::text, true);
	p := public.registrar_partido(ids[16], '2026-11-02', 'mejor_de_3',
		'[{"a": 11, "b": 5}, {"a": 11, "b": 7}]', t16);
	if (select tipo from public.partidos where id = p) <> 'torneo' then
		raise exception 'FALLO test 6: el partido de consolación no es de tipo torneo';
	end if;
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[16], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p, 'confirmado');
	if not exists (select 1 from public.cuadros
			where torneo = t16 and cuadro = 'consolacion' and ronda = 3 and posicion = 1
				and jugador = ids[9]) then
		raise exception 'FALLO test 6: el ganador del partido de consolación no ha avanzado';
	end if;
	if exists (select 1 from public.cuadros
			where torneo = t16 and cuadro = 'principal' and jugador = ids[9] and ronda > 1) then
		raise exception 'FALLO test 6: el ganador de consolación ha entrado en el principal';
	end if;
	select count(*) into filas from public.historial_rating where partido = p;
	if filas <> 2 then
		raise exception 'FALLO test 6: % filas de historial en vez de 2 (Glicko-2)', filas;
	end if;

	-- Test 7: dos perdedores que no se enfrentan en la consolación no pueden jugar
	-- (12, perdedor del cruce 3, juega contra 13, del cruce 4; no contra 15, del 8)
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[12], 'role', 'authenticated')::text, true);
	begin
		perform public.registrar_partido(ids[15], '2026-11-02', 'mejor_de_3',
			'[{"a": 11, "b": 5}, {"a": 11, "b": 7}]', t16);
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 7: partido entre dos perdedores que no se enfrentan';
	end if;

	-- 12 inscritos: los exentos de la consolación ------------------------------------
	-- Cruce 2 (8 contra 9): gana el 8 → el 9 entra en la posición 2 y, frente al exento
	-- de la posición 1, pasa solo a la ronda 3.
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[8], 'role', 'authenticated')::text, true);
	p := public.registrar_partido(ids[9], '2026-11-01', 'mejor_de_3',
		'[{"a": 11, "b": 5}, {"a": 11, "b": 7}]', t12);

	-- Test 8: mientras el partido está pendiente, nadie entra en la consolación
	if exists (select 1 from public.cuadros
			where torneo = t12 and cuadro = 'consolacion' and jugador is not null) then
		raise exception 'FALLO test 8: alguien ha entrado en la consolación sin partido confirmado';
	end if;

	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[9], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p, 'confirmado');

	-- Test 9: el 9 está en la consolación (ronda 2, posición 2) y pasa solo a la ronda 3
	if not exists (select 1 from public.cuadros
			where torneo = t12 and cuadro = 'consolacion' and ronda = 2 and posicion = 2
				and jugador = ids[9])
		or not exists (select 1 from public.cuadros
			where torneo = t12 and cuadro = 'consolacion' and ronda = 3 and posicion = 1
				and jugador = ids[9]) then
		raise exception 'FALLO test 9: el 9 no ha pasado solo frente al exento';
	end if;

	-- 10 inscritos: dos partidos de verdad en 1.ª ronda (8-9 y 7-10) -----------------
	-- Test 10: al generar, los exentos dobles ya se resuelven (posiciones 2 y 3 de la
	-- ronda 3 vacías) y nadie más está decidido
	select count(*) into filas from public.cuadros
	where torneo = t10 and cuadro = 'consolacion' and ronda = 3 and jugador is null
		and posicion in (2, 3);
	if filas <> 2 or exists (select 1 from public.cuadros
			where torneo = t10 and cuadro = 'consolacion' and jugador is not null) then
		raise exception 'FALLO test 10: exentos de la consolación de 10 mal resueltos';
	end if;

	-- Se juegan los dos cruces: ganan el 8 y el 7.
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[8], 'role', 'authenticated')::text, true);
	p := public.registrar_partido(ids[9], '2026-11-01', 'mejor_de_3',
		'[{"a": 11, "b": 5}, {"a": 11, "b": 7}]', t10);
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[9], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p, 'confirmado');
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[7], 'role', 'authenticated')::text, true);
	p := public.registrar_partido(ids[10], '2026-11-01', 'mejor_de_3',
		'[{"a": 11, "b": 5}, {"a": 11, "b": 7}]', t10);
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[10], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p, 'confirmado');

	-- Test 11: los dos perdedores (9 y 10) llegan solos a la final de la consolación
	if not exists (select 1 from public.cuadros
			where torneo = t10 and cuadro = 'consolacion' and ronda = 4 and posicion = 1
				and jugador = ids[9])
		or not exists (select 1 from public.cuadros
			where torneo = t10 and cuadro = 'consolacion' and ronda = 4 and posicion = 2
				and jugador = ids[10]) then
		raise exception 'FALLO test 11: la final de la consolación no es 9 contra 10';
	end if;

	-- Test 12: el 10 gana la final de la consolación → ocupa su ronda 5 (ganador de la
	-- consolación), y el campeón del torneo sigue sin decidir
	p := public.registrar_partido(ids[9], '2026-11-02', 'mejor_de_3',
		'[{"a": 11, "b": 5}, {"a": 11, "b": 7}]', t10);
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[9], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p, 'confirmado');
	if not exists (select 1 from public.cuadros
			where torneo = t10 and cuadro = 'consolacion' and ronda = 5 and jugador = ids[10]) then
		raise exception 'FALLO test 12: el 10 no ha ganado la consolación';
	end if;
	if exists (select 1 from public.cuadros
			where torneo = t10 and cuadro = 'principal' and ronda = 5) then
		raise exception 'FALLO test 12: la consolación ha decidido el campeón del torneo';
	end if;

	-- 9 inscritos: un solo partido de verdad (8-9) → no hay consolación ----------------
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[8], 'role', 'authenticated')::text, true);
	p := public.registrar_partido(ids[9], '2026-11-01', 'mejor_de_3',
		'[{"a": 11, "b": 5}, {"a": 11, "b": 7}]', t9);
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[9], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p, 'confirmado');

	-- Test 13: ni exentos ni el perdedor en la consolación; el ganador sí avanza
	if exists (select 1 from public.cuadros where torneo = t9 and cuadro = 'consolacion') then
		raise exception 'FALLO test 13: hay consolación con un solo perdedor';
	end if;
	if not exists (select 1 from public.cuadros
			where torneo = t9 and cuadro = 'principal' and ronda = 2 and jugador = ids[8]) then
		raise exception 'FALLO test 13: el ganador del 8-9 no ha avanzado';
	end if;

	-- Test 14: la app no puede llamar a las funciones internas
	begin
		perform public.colocar_consolacion(t16);
		fallo_esperado := false;
	exception when insufficient_privilege then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 14: un jugador puede llamar a colocar_consolacion';
	end if;

	-- Test 15: colocar la consolación otra vez (como el script de 0013 con los torneos
	-- existentes) no cambia nada
	perform set_config('role', 'none', true);
	select count(*) into filas from public.cuadros where torneo = t16;
	perform public.colocar_consolacion(t16);
	perform public.colocar_consolacion(t12);
	if (select count(*) from public.cuadros where torneo = t16) <> filas then
		raise exception 'FALLO test 15: colocar_consolacion no es repetible';
	end if;

	-- Limpieza (como dueño) -----------------------------------------------------
	delete from public.historial_rating where jugador = any (ids);
	delete from public.partidos where jugador_a = any (ids) or jugador_b = any (ids);
	-- Borra también sus inscripciones y sus cuadros.
	delete from public.torneos where id in (t16, t12, t10, t9);
	delete from auth.users where id = id_admin or id = any (ids);
	if exists (select 1 from public.jugadores where id = id_admin or id = any (ids)) then
		raise exception 'FALLO limpieza: quedan jugadores de prueba';
	end if;
end;
$$;

select 'TODOS LOS TESTS OK' as resultado,
	(select count(*) from public.jugadores_privado where email like 'pconso.%@ejemplo.test')
		as datos_de_prueba_restantes;
