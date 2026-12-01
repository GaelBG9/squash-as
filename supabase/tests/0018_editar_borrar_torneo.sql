-- Tests de editar y borrar un torneo (tarea 2.11, reglas R29 y R30).
-- Ejecutar en el SQL Editor DESPUÉS de supabase/sql/0018_editar_borrar_torneo.sql.
--
-- Crea 1 administrador, 4 jugadores y 2 jugadores de control, todos DE PRUEBA. Si un
-- test falla, el bloque se para con "FALLO: ..." y Postgres deshace todo. Si todo va
-- bien, la última consulta muestra "TODOS LOS TESTS OK".
--
-- Ojo: borrar un torneo con partidos confirmados recalcula los ratings de TODOS los
-- jugadores, también los reales. El recálculo da los mismos valores que ya tenían: el
-- test 9 lo comprueba y, si no fuera así, deshace todo.
--
-- Torneo t (j1 y j2, final directa): j1 gana a j2 (confirmado). Después, en un
-- entrenamiento, j3 gana a j1. Para saber qué ratings "deberían" quedar tras borrar t,
-- los jugadores de control k1 y k3 juegan solo el entrenamiento (k3 gana a k1).
-- Torneo t2 (j3 y j4): un partido rechazado y otro pendiente, ninguno confirmado.

do $$
declare
	id_admin constant uuid := '00000000-0000-4000-8000-000000018000';
	j uuid[];
	k uuid[];
	t bigint;
	t2 bigint;
	p bigint;
	p_torneo bigint;
	v_torneo public.torneos;
	v_j public.jugadores;
	v_k public.jugadores;
	reales_antes jsonb;
	reales_despues jsonb;
	todos_antes jsonb;
	todos_despues jsonb;
	nombre_malo text;
	fallo_esperado boolean;
	i integer;
begin
	-- Preparación (como dueño de la base de datos) ---------------------------
	insert into auth.users (id, email, raw_user_meta_data)
	values (id_admin, 'ptorneo.admin@ejemplo.test', '{"full_name": "Admin Prueba"}');
	for i in 1..4 loop
		j[i] := format('00000000-0000-4000-8000-0000000180%s', lpad(to_hex(i), 2, '0'))::uuid;
		insert into auth.users (id, email, raw_user_meta_data)
		values (j[i], format('ptorneo.j%s@ejemplo.test', i),
			json_build_object('full_name', format('Jugador Prueba %s', i)));
	end loop;
	foreach i in array array[1, 3] loop
		k[i] := format('00000000-0000-4000-8000-0000000181%s', lpad(to_hex(i), 2, '0'))::uuid;
		insert into auth.users (id, email, raw_user_meta_data)
		values (k[i], format('ptorneo.k%s@ejemplo.test', i),
			json_build_object('full_name', format('Control Prueba %s', i)));
	end loop;
	update public.jugadores set rol = 'admin' where id = id_admin;

	-- Ratings de los jugadores reales antes de empezar (todo menos los de prueba).
	select coalesce(jsonb_object_agg(id, jsonb_build_array(rating, rd, volatilidad)), '{}')
	into reales_antes
	from public.jugadores
	where id <> id_admin and id <> all (j) and id <> all (array[k[1], k[3]]);

	perform set_config('role', 'authenticated', true);

	-- Los dos torneos, creados por el admin --------------------------------------
	perform set_config('request.jwt.claims',
		json_build_object('sub', id_admin, 'role', 'authenticated')::text, true);
	t := public.crear_torneo('Borrado prueba', '2026-11-01');
	perform public.inscribir_jugador(t, j[1]);
	perform public.inscribir_jugador(t, j[2]);
	perform public.generar_cuadro(t);
	t2 := public.crear_torneo('Borrado prueba 2', '2026-11-08');
	perform public.inscribir_jugador(t2, j[3]);
	perform public.inscribir_jugador(t2, j[4]);
	perform public.generar_cuadro(t2);

	-- t: j1 gana la final a j2 (confirmado) -----------------------------------------
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[1], 'role', 'authenticated')::text, true);
	p_torneo := public.registrar_partido(j[2], '2026-11-01', 'mejor_de_3',
		'[{"a": 11, "b": 5}, {"a": 11, "b": 5}]', t);
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[2], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p_torneo, 'confirmado');

	-- Entrenamiento posterior: j3 gana a j1; control: k3 gana a k1 ----------------------
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[3], 'role', 'authenticated')::text, true);
	p := public.registrar_partido(j[1], '2026-11-02', 'libre', '[{"a": 11, "b": 7}]');
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[1], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p, 'confirmado');
	perform set_config('request.jwt.claims',
		json_build_object('sub', k[3], 'role', 'authenticated')::text, true);
	p := public.registrar_partido(k[1], '2026-11-02', 'libre', '[{"a": 11, "b": 7}]');
	perform set_config('request.jwt.claims',
		json_build_object('sub', k[1], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p, 'confirmado');

	-- t2: un partido rechazado y luego uno pendiente ------------------------------------
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[3], 'role', 'authenticated')::text, true);
	p := public.registrar_partido(j[4], '2026-11-08', 'mejor_de_3',
		'[{"a": 11, "b": 5}, {"a": 11, "b": 5}]', t2);
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[4], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p, 'rechazado');
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[3], 'role', 'authenticated')::text, true);
	perform public.registrar_partido(j[4], '2026-11-08', 'mejor_de_3',
		'[{"a": 11, "b": 5}, {"a": 11, "b": 5}]', t2);

	-- Test 1: un jugador que no es admin no puede editar
	begin
		perform public.editar_torneo(t, 'Pirateado', '2026-11-01');
		fallo_esperado := false;
	exception when insufficient_privilege then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 1: un jugador ha editado un torneo';
	end if;

	-- Test 2: un jugador que no es admin no puede borrar, ni con el nombre correcto
	begin
		perform public.borrar_torneo(t, 'Borrado prueba');
		fallo_esperado := false;
	exception when insufficient_privilege then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 2: un jugador ha borrado un torneo';
	end if;

	-- El admin conectado ------------------------------------------------------------
	perform set_config('request.jwt.claims',
		json_build_object('sub', id_admin, 'role', 'authenticated')::text, true);

	-- Test 3: editar con partidos confirmados; el nombre sin espacios y la temporada
	-- recalculada (R25, R29)
	perform public.editar_torneo(t, '  Borrado prueba bis  ', '2027-09-15');
	select * into v_torneo from public.torneos where id = t;
	if v_torneo.nombre <> 'Borrado prueba bis' or v_torneo.fecha <> '2027-09-15'
		or v_torneo.temporada <> '2027-2028' then
		raise exception 'FALLO test 3: el torneo ha quedado % / % / %',
			v_torneo.nombre, v_torneo.fecha, v_torneo.temporada;
	end if;

	-- Test 4: editar con nombre vacío, demasiado largo o sin fecha, o un torneo que no
	-- existe, falla
	begin
		perform public.editar_torneo(t, '   ', '2027-09-15');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 4: se ha aceptado un nombre vacío';
	end if;
	begin
		perform public.editar_torneo(t, repeat('a', 81), '2027-09-15');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 4: se ha aceptado un nombre de 81 caracteres';
	end if;
	begin
		perform public.editar_torneo(t, 'Sin fecha', null);
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 4: se ha aceptado un torneo sin fecha';
	end if;
	begin
		perform public.editar_torneo(-1, 'Fantasma', '2027-09-15');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 4: se ha editado un torneo que no existe';
	end if;

	-- Test 5: borrar con un nombre que no coincide (el antiguo, minúsculas, vacío) falla
	-- y no toca nada
	foreach nombre_malo in array array['Borrado prueba', 'borrado prueba bis', ''] loop
		begin
			perform public.borrar_torneo(t, nombre_malo);
			fallo_esperado := false;
		exception when invalid_parameter_value then
			fallo_esperado := true;
		end;
		if not fallo_esperado then
			raise exception 'FALLO test 5: se ha borrado con el nombre "%"', nombre_malo;
		end if;
	end loop;
	if not exists (select 1 from public.torneos where id = t)
		or not exists (select 1 from public.partidos where id = p_torneo) then
		raise exception 'FALLO test 5: el intento fallido ha borrado algo';
	end if;

	-- Test 6: borrar t (con espacios alrededor del nombre) lo borra todo
	perform public.borrar_torneo(t, '  Borrado prueba bis ');
	if exists (select 1 from public.torneos where id = t)
		or exists (select 1 from public.inscripciones where torneo = t)
		or exists (select 1 from public.cuadros where torneo = t)
		or exists (select 1 from public.partidos where torneo = t)
		or exists (select 1 from public.historial_rating where partido = p_torneo) then
		raise exception 'FALLO test 6: quedan datos del torneo borrado';
	end if;

	-- Test 7: j2 (su único partido era el del torneo) vuelve a los valores iniciales
	select * into v_j from public.jugadores where id = j[2];
	if v_j.rating <> 1500 or v_j.rd <> 350 or v_j.volatilidad <> 0.06
		or exists (select 1 from public.historial_rating where jugador = j[2]) then
		raise exception 'FALLO test 7: j2 tiene % / % sin partidos', v_j.rating, v_j.rd;
	end if;

	-- Test 8: j1 y j3 quedan como si el torneo no hubiera existido (= k1 y k3)
	foreach i in array array[1, 3] loop
		select * into v_j from public.jugadores where id = j[i];
		select * into v_k from public.jugadores where id = k[i];
		if abs(v_j.rating - v_k.rating) > 1e-6 or abs(v_j.rd - v_k.rd) > 1e-6
			or abs(v_j.volatilidad - v_k.volatilidad) > 1e-9 then
			raise exception 'FALLO test 8: j% tiene % / %, debería tener % / %',
				i, v_j.rating, v_j.rd, v_k.rating, v_k.rd;
		end if;
	end loop;

	-- Test 9: los jugadores reales no cambian
	select coalesce(jsonb_object_agg(jr.id, jsonb_build_array(jr.rating, jr.rd, jr.volatilidad)), '{}')
	into reales_despues
	from public.jugadores jr
	where jr.id <> id_admin and jr.id <> all (j) and jr.id <> all (array[k[1], k[3]]);
	if exists (
		select 1
		from jsonb_each(reales_antes) a
		join jsonb_each(reales_despues) d on d.key = a.key
		where abs((a.value ->> 0)::float8 - (d.value ->> 0)::float8) > 1e-6
			or abs((a.value ->> 1)::float8 - (d.value ->> 1)::float8) > 1e-6
	) then
		raise exception 'FALLO test 9: el recálculo ha cambiado el rating de un jugador real';
	end if;

	-- Test 10: borrar t2 (solo un rechazado y un pendiente) no cambia ningún rating
	select jsonb_object_agg(id, jsonb_build_array(rating, rd, volatilidad))
	into todos_antes from public.jugadores;
	perform public.borrar_torneo(t2, 'Borrado prueba 2');
	select jsonb_object_agg(id, jsonb_build_array(rating, rd, volatilidad))
	into todos_despues from public.jugadores;
	if exists (select 1 from public.torneos where id = t2)
		or exists (select 1 from public.partidos where torneo = t2) then
		raise exception 'FALLO test 10: quedan datos de t2';
	end if;
	if todos_antes <> todos_despues then
		raise exception 'FALLO test 10: borrar un torneo sin partidos confirmados ha cambiado ratings';
	end if;

	-- Test 11: borrar un torneo que ya no existe falla
	begin
		perform public.borrar_torneo(t2, 'Borrado prueba 2');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 11: se ha borrado dos veces el mismo torneo';
	end if;

	-- Limpieza (como dueño) -----------------------------------------------------
	perform set_config('role', 'none', true);
	delete from public.historial_rating
	where jugador = any (j) or jugador = any (array[k[1], k[3]]);
	delete from public.partidos
	where jugador_a = any (j) or jugador_b = any (j)
		or jugador_a = any (array[k[1], k[3]]) or jugador_b = any (array[k[1], k[3]]);
	delete from auth.users where id = id_admin or id = any (j) or id = any (array[k[1], k[3]]);
	if exists (select 1 from public.jugadores
			where id = id_admin or id = any (j) or id = any (array[k[1], k[3]])) then
		raise exception 'FALLO limpieza: quedan jugadores de prueba';
	end if;
end;
$$;

select 'TODOS LOS TESTS OK' as resultado,
	(select count(*) from public.jugadores_privado where email like 'ptorneo.%@ejemplo.test')
		as datos_de_prueba_restantes;
