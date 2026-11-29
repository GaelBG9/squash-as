-- Tests del arbitraje en directo (tarea 2.8, regla R23).
-- Ejecutar en el SQL Editor DESPUÉS de supabase/sql/0014_arbitraje.sql.
--
-- Crea 3 jugadores DE PRUEBA: dos que juegan y un tercero que arbitra. Si un test
-- falla, el bloque se para con "FALLO: ..." y Postgres deshace todo. Si todo va
-- bien, la última consulta muestra "TODOS LOS TESTS OK".

do $$
declare
	ids uuid[];
	p_tercero bigint;
	p_jugador bigint;
	p_normal bigint;
	v_partido public.partidos;
	fallo_esperado boolean;
	i integer;
begin
	-- Preparación (como dueño de la base de datos) ---------------------------
	-- ids[1] e ids[2] juegan; ids[3] arbitra.
	for i in 1..3 loop
		ids[i] := format('00000000-0000-4000-8000-0000000060%s', lpad(to_hex(i), 2, '0'))::uuid;
		insert into auth.users (id, email, raw_user_meta_data)
		values (ids[i], format('parbitro.j%s@ejemplo.test', i),
			json_build_object('full_name', format('Jugador Prueba %s', i)));
	end loop;
	perform set_config('role', 'authenticated', true);

	-- El árbitro (jugador 3) conectado -------------------------------------------
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[3], 'role', 'authenticated')::text, true);

	-- Test 1: un tercero registra un partido arbitrado → "pendiente", con fecha de
	-- hoy, registrado por el árbitro y con sus juegos (12-10 es válido desde 10-10)
	p_tercero := public.registrar_partido_arbitrado(ids[1], ids[2], 'mejor_de_3',
		'[{"a": 11, "b": 7}, {"a": 10, "b": 12}, {"a": 12, "b": 10}]');
	select * into v_partido from public.partidos where id = p_tercero;
	if v_partido.estado <> 'pendiente' or v_partido.registrado_por <> ids[3]
		or v_partido.ganador <> ids[1] or v_partido.tipo <> 'entrenamiento'
		or v_partido.fecha <> (now() at time zone 'Europe/Paris')::date then
		raise exception 'FALLO test 1: partido arbitrado mal guardado (%, %, %)',
			v_partido.estado, v_partido.registrado_por, v_partido.fecha;
	end if;
	if (select count(*) from public.juegos where partido = p_tercero) <> 3 then
		raise exception 'FALLO test 1: faltan juegos del partido arbitrado';
	end if;

	-- Test 2: un juego arbitrado se gana a 11 con 2 de ventaja: 11-10 y 13-10 no valen,
	-- y 15-5 tampoco (se para en 11)
	begin
		perform public.registrar_partido_arbitrado(ids[1], ids[2], 'libre', '[{"a": 11, "b": 10}]');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 2: juego arbitrado 11-10 aceptado';
	end if;
	begin
		perform public.registrar_partido_arbitrado(ids[1], ids[2], 'libre', '[{"a": 13, "b": 10}]');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 2: juego arbitrado 13-10 aceptado';
	end if;
	begin
		perform public.registrar_partido_arbitrado(ids[1], ids[2], 'libre', '[{"a": 15, "b": 5}]');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 2: juego arbitrado 15-5 aceptado';
	end if;

	-- Test 3: las reglas de siempre siguen: dos jugadores distintos y partido terminado
	begin
		perform public.registrar_partido_arbitrado(ids[1], ids[1], 'libre', '[{"a": 11, "b": 5}]');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 3: partido arbitrado de un jugador contra sí mismo';
	end if;
	begin
		perform public.registrar_partido_arbitrado(ids[1], ids[2], 'mejor_de_3',
			'[{"a": 11, "b": 5}]');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 3: partido arbitrado sin terminar aceptado';
	end if;

	-- Test 4: el árbitro tercero no puede confirmar el partido que registró
	begin
		perform public.responder_partido(p_tercero, 'confirmado');
		fallo_esperado := false;
	exception when insufficient_privilege then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 4: el árbitro ha confirmado su propio partido';
	end if;

	-- Test 5: el jugador A (no solo el B) puede confirmar si arbitró un tercero
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[1], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p_tercero, 'confirmado');
	select * into v_partido from public.partidos where id = p_tercero;
	if v_partido.estado <> 'confirmado' then
		raise exception 'FALLO test 5: el jugador A no ha podido confirmar (%)', v_partido.estado;
	end if;
	if (select count(*) from public.historial_rating where partido = p_tercero) <> 2 then
		raise exception 'FALLO test 5: los ratings no han cambiado al confirmar';
	end if;

	-- Test 6: si arbitra uno de los jugadores, él no puede confirmar; el otro sí
	p_jugador := public.registrar_partido_arbitrado(ids[1], ids[2], 'libre',
		'[{"a": 11, "b": 9}, {"a": 4, "b": 11}]');
	begin
		perform public.responder_partido(p_jugador, 'confirmado');
		fallo_esperado := false;
	exception when insufficient_privilege then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 6: el jugador-árbitro ha confirmado su propio partido';
	end if;
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[2], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p_jugador, 'rechazado');
	select * into v_partido from public.partidos where id = p_jugador;
	if v_partido.estado <> 'rechazado' or v_partido.ganador is not null then
		raise exception 'FALLO test 6: el 1-1 arbitrado debía ser empate y quedar rechazado (%)',
			v_partido.estado;
	end if;

	-- Test 7: un partido normal sigue igual: solo el rival (B) responde, y alguien de
	-- fuera no puede
	p_normal := public.registrar_partido(ids[1], (now() at time zone 'Europe/Paris')::date,
		'libre', '[{"a": 5, "b": 11}]');
	select * into v_partido from public.partidos where id = p_normal;
	if v_partido.jugador_a <> ids[2] or v_partido.registrado_por <> ids[2] then
		raise exception 'FALLO test 7: registrar_partido ya no pone a quien registra como A';
	end if;
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[3], 'role', 'authenticated')::text, true);
	begin
		perform public.responder_partido(p_normal, 'confirmado');
		fallo_esperado := false;
	exception when insufficient_privilege then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 7: alguien de fuera ha confirmado un partido';
	end if;
	perform set_config('request.jwt.claims',
		json_build_object('sub', ids[1], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p_normal, 'confirmado');

	-- Test 8: la función interna no se puede llamar desde la app
	begin
		perform public.insertar_partido(ids[1], ids[2], ids[3],
			(now() at time zone 'Europe/Paris')::date, 'libre', '[{"a": 11, "b": 5}]', null);
		fallo_esperado := false;
	exception when insufficient_privilege then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 8: la app puede llamar a insertar_partido';
	end if;

	-- Test 9: sin sesión no se puede arbitrar
	perform set_config('role', 'anon', true);
	perform set_config('request.jwt.claims', '{"role": "anon"}', true);
	begin
		perform public.registrar_partido_arbitrado(ids[1], ids[2], 'libre', '[{"a": 11, "b": 5}]');
		fallo_esperado := false;
	exception when insufficient_privilege then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 9: un visitante sin sesión ha arbitrado un partido';
	end if;

	-- Limpieza (como dueño) -----------------------------------------------------
	perform set_config('role', 'none', true);
	delete from public.historial_rating where jugador = any (ids);
	delete from public.partidos where jugador_a = any (ids) or jugador_b = any (ids);
	delete from auth.users where id = any (ids);
	if exists (select 1 from public.jugadores where id = any (ids)) then
		raise exception 'FALLO limpieza: quedan jugadores de prueba';
	end if;
end;
$$;

select 'TODOS LOS TESTS OK' as resultado,
	(select count(*) from public.jugadores_privado where email like 'parbitro.%@ejemplo.test')
		as datos_de_prueba_restantes;
