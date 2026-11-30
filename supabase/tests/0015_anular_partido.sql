-- Tests de la anulación de partidos (tarea 2.9, regla R24).
-- Ejecutar en el SQL Editor DESPUÉS de supabase/sql/0015_anular_partido.sql.
--
-- Crea 1 administrador y 13 jugadores DE PRUEBA. Si un test falla, el bloque se para
-- con "FALLO: ..." y Postgres deshace todo. Si todo va bien, la última consulta
-- muestra "TODOS LOS TESTS OK".
--
-- Ojo: anular un partido recalcula los ratings de TODOS los jugadores, también los
-- reales. El recálculo da los mismos valores que ya tenían (mismos partidos, mismo
-- orden): el test 6 lo comprueba y, si no fuera así, deshace todo.
--
-- Entrenamientos (jugadores j1 a j4): j1 gana a j2, j2 gana a j3, j3 gana a j4. Se
-- anula j1-j2. Para saber qué ratings "deberían" quedar, los jugadores de control k2,
-- k3 y k4 juegan solo los otros dos partidos (k2 gana a k3, k3 gana a k4): tras la
-- anulación, j2, j3 y j4 deben tener exactamente sus ratings.
--
-- Torneo (j1 a j10, 10 inscritos): hay 2 partidos de verdad en 1.ª ronda, así que
-- hay consolación (R20).

do $$
declare
	id_admin constant uuid := '00000000-0000-4000-8000-000000007000';
	j uuid[];
	k uuid[];
	m_anulado bigint;
	m_pendiente bigint;
	t bigint;
	r1_a uuid;
	r1_b uuid;
	p_r1 bigint;
	p_siguiente bigint;
	rival_r2 uuid;
	v_partido public.partidos;
	v_j public.jugadores;
	v_k public.jugadores;
	reales_antes jsonb;
	reales_despues jsonb;
	fallo_esperado boolean;
	i integer;
begin
	-- Preparación (como dueño de la base de datos) ---------------------------
	insert into auth.users (id, email, raw_user_meta_data)
	values (id_admin, 'panular.admin@ejemplo.test', '{"full_name": "Admin Prueba"}');
	for i in 1..10 loop
		j[i] := format('00000000-0000-4000-8000-0000000070%s', lpad(to_hex(i), 2, '0'))::uuid;
		insert into auth.users (id, email, raw_user_meta_data)
		values (j[i], format('panular.j%s@ejemplo.test', i),
			json_build_object('full_name', format('Jugador Prueba %s', i)));
	end loop;
	for i in 2..4 loop
		k[i] := format('00000000-0000-4000-8000-0000000071%s', lpad(to_hex(i), 2, '0'))::uuid;
		insert into auth.users (id, email, raw_user_meta_data)
		values (k[i], format('panular.k%s@ejemplo.test', i),
			json_build_object('full_name', format('Control Prueba %s', i)));
	end loop;
	update public.jugadores set rol = 'admin' where id = id_admin;

	-- Ratings de los jugadores reales antes de empezar (todo menos los de prueba).
	select coalesce(jsonb_object_agg(id, jsonb_build_array(rating, rd, volatilidad)), '{}')
	into reales_antes
	from public.jugadores
	where id <> id_admin and id <> all (j) and id <> all (k[2:4]);

	perform set_config('role', 'authenticated', true);

	-- Entrenamientos: cada partido lo registra el ganador y lo confirma el perdedor ------
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[1], 'role', 'authenticated')::text, true);
	m_anulado := public.registrar_partido(j[2], '2026-11-01', 'libre', '[{"a": 11, "b": 5}]');
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[2], 'role', 'authenticated')::text, true);
	perform public.responder_partido(m_anulado, 'confirmado');

	perform set_config('request.jwt.claims',
		json_build_object('sub', j[2], 'role', 'authenticated')::text, true);
	p_siguiente := public.registrar_partido(j[3], '2026-11-02', 'libre', '[{"a": 11, "b": 7}]');
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[3], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p_siguiente, 'confirmado');
	p_siguiente := public.registrar_partido(j[4], '2026-11-03', 'libre', '[{"a": 11, "b": 9}]');
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[4], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p_siguiente, 'confirmado');

	-- Control: los mismos partidos sin el que se va a anular.
	perform set_config('request.jwt.claims',
		json_build_object('sub', k[2], 'role', 'authenticated')::text, true);
	p_siguiente := public.registrar_partido(k[3], '2026-11-02', 'libre', '[{"a": 11, "b": 7}]');
	perform set_config('request.jwt.claims',
		json_build_object('sub', k[3], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p_siguiente, 'confirmado');
	p_siguiente := public.registrar_partido(k[4], '2026-11-03', 'libre', '[{"a": 11, "b": 9}]');
	perform set_config('request.jwt.claims',
		json_build_object('sub', k[4], 'role', 'authenticated')::text, true);
	perform public.responder_partido(p_siguiente, 'confirmado');

	-- Un partido pendiente (j1 contra j4)
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[1], 'role', 'authenticated')::text, true);
	m_pendiente := public.registrar_partido(j[4], '2026-11-04', 'libre', '[{"a": 11, "b": 3}]');

	-- Test 1: un jugador que no es admin no puede anular
	begin
		perform public.anular_partido(m_anulado);
		fallo_esperado := false;
	exception when insufficient_privilege then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 1: un jugador ha anulado un partido';
	end if;

	-- El admin conectado ------------------------------------------------------------
	perform set_config('request.jwt.claims',
		json_build_object('sub', id_admin, 'role', 'authenticated')::text, true);

	-- Test 2: un partido pendiente no se anula (solo los confirmados, R24)
	begin
		perform public.anular_partido(m_pendiente);
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 2: se ha anulado un partido pendiente';
	end if;

	-- Test 3: el admin anula j1-j2 → "anulado", con fecha, y sin historial
	perform public.anular_partido(m_anulado);
	select * into v_partido from public.partidos where id = m_anulado;
	if v_partido.estado <> 'anulado' or v_partido.anulado_en is null then
		raise exception 'FALLO test 3: el partido no ha quedado anulado (%)', v_partido.estado;
	end if;
	if exists (select 1 from public.historial_rating where partido = m_anulado) then
		raise exception 'FALLO test 3: el partido anulado sigue en el historial';
	end if;

	-- Test 4: j1 (su único partido confirmado era el anulado) vuelve a los valores iniciales
	select * into v_j from public.jugadores where id = j[1];
	if v_j.rating <> 1500 or v_j.rd <> 350 or v_j.volatilidad <> 0.06
		or exists (select 1 from public.historial_rating where jugador = j[1]) then
		raise exception 'FALLO test 4: j1 tiene % / % sin partidos', v_j.rating, v_j.rd;
	end if;

	-- Test 5: j2, j3 y j4 quedan como si el partido no se hubiera jugado (= k2, k3, k4)
	for i in 2..4 loop
		select * into v_j from public.jugadores where id = j[i];
		select * into v_k from public.jugadores where id = k[i];
		if abs(v_j.rating - v_k.rating) > 1e-6 or abs(v_j.rd - v_k.rd) > 1e-6
			or abs(v_j.volatilidad - v_k.volatilidad) > 1e-9 then
			raise exception 'FALLO test 5: j% tiene % / %, debería tener % / %',
				i, v_j.rating, v_j.rd, v_k.rating, v_k.rd;
		end if;
	end loop;

	-- Test 6: los jugadores reales no cambian
	select coalesce(jsonb_object_agg(jr.id, jsonb_build_array(jr.rating, jr.rd, jr.volatilidad)), '{}')
	into reales_despues
	from public.jugadores jr
	where jr.id <> id_admin and jr.id <> all (j) and jr.id <> all (k[2:4]);
	if exists (
		select 1
		from jsonb_each(reales_antes) a
		join jsonb_each(reales_despues) d on d.key = a.key
		where abs((a.value ->> 0)::float8 - (d.value ->> 0)::float8) > 1e-6
			or abs((a.value ->> 1)::float8 - (d.value ->> 1)::float8) > 1e-6
	) then
		raise exception 'FALLO test 6: el recálculo ha cambiado el rating de un jugador real';
	end if;

	-- Test 7: no se anula dos veces
	begin
		perform public.anular_partido(m_anulado);
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 7: un partido anulado se ha anulado otra vez';
	end if;

	-- Torneo de 10 inscritos ---------------------------------------------------------
	perform set_config('role', 'none', true);
	for i in 1..10 loop
		update public.jugadores set rating = 3000 - 10 * i, rd = 100 where id = j[i];
	end loop;
	perform set_config('role', 'authenticated', true);
	t := public.crear_torneo('Anulación prueba', '2026-11-01');
	for i in 1..10 loop
		perform public.inscribir_jugador(t, j[i]);
	end loop;
	perform public.generar_cuadro(t);

	-- Un cruce de 1.ª ronda entre dos jugadores (r1_a es quien registra y gana).
	select c1.jugador, c2.jugador into r1_a, r1_b
	from public.cuadros c1
	join public.cuadros c2 on c2.torneo = c1.torneo and c2.cuadro = c1.cuadro
		and c2.ronda = 1 and c2.posicion = c1.posicion + 1
	where c1.torneo = t and c1.cuadro = 'principal' and c1.ronda = 1 and c1.posicion % 2 = 1
		and c1.jugador is not null and c2.jugador is not null
	order by c1.posicion
	limit 1;

	perform set_config('request.jwt.claims',
		json_build_object('sub', r1_a, 'role', 'authenticated')::text, true);
	p_r1 := public.registrar_partido(r1_b, '2026-11-01', 'mejor_de_3',
		'[{"a": 11, "b": 5}, {"a": 11, "b": 5}]', t);
	perform set_config('request.jwt.claims',
		json_build_object('sub', r1_b, 'role', 'authenticated')::text, true);
	perform public.responder_partido(p_r1, 'confirmado');
	if not exists (select 1 from public.cuadros
			where torneo = t and cuadro = 'principal' and ronda = 2 and jugador = r1_a)
		or not exists (select 1 from public.cuadros
			where torneo = t and cuadro = 'consolacion' and jugador = r1_b) then
		raise exception 'FALLO preparación: el partido de 1.ª ronda no ha avanzado';
	end if;

	-- Test 8: anular un partido de 1.ª ronda saca al ganador de la 2.ª ronda y al
	-- perdedor de la consolación; el cruce se puede volver a registrar
	perform set_config('request.jwt.claims',
		json_build_object('sub', id_admin, 'role', 'authenticated')::text, true);
	perform public.anular_partido(p_r1);
	if exists (select 1 from public.cuadros
			where torneo = t and cuadro = 'principal' and ronda > 1 and jugador = r1_a) then
		raise exception 'FALLO test 8: el ganador sigue en la ronda siguiente';
	end if;
	if exists (select 1 from public.cuadros
			where torneo = t and cuadro = 'consolacion' and jugador = r1_b) then
		raise exception 'FALLO test 8: el perdedor sigue en la consolación';
	end if;
	perform set_config('request.jwt.claims',
		json_build_object('sub', r1_a, 'role', 'authenticated')::text, true);
	p_r1 := public.registrar_partido(r1_b, '2026-11-01', 'mejor_de_3',
		'[{"a": 11, "b": 5}, {"a": 11, "b": 5}]', t);
	perform set_config('request.jwt.claims',
		json_build_object('sub', r1_b, 'role', 'authenticated')::text, true);
	perform public.responder_partido(p_r1, 'confirmado');
	if not exists (select 1 from public.cuadros
			where torneo = t and cuadro = 'principal' and ronda = 2 and jugador = r1_a)
		or not exists (select 1 from public.cuadros
			where torneo = t and cuadro = 'consolacion' and jugador = r1_b) then
		raise exception 'FALLO test 8: el cruce no se ha podido volver a jugar';
	end if;

	-- Test 9: si el ganador ya jugó su partido siguiente (aunque esté pendiente), su
	-- partido anterior ya no se puede anular
	select c2.jugador into rival_r2
	from public.cuadros c1
	join public.cuadros c2 on c2.torneo = c1.torneo and c2.cuadro = c1.cuadro
		and c2.ronda = c1.ronda and (c2.posicion + 1) / 2 = (c1.posicion + 1) / 2
		and c2.posicion <> c1.posicion
	where c1.torneo = t and c1.cuadro = 'principal' and c1.ronda = 2 and c1.jugador = r1_a;
	if rival_r2 is null then
		raise exception 'FALLO preparación: el ganador no tiene rival en 2.ª ronda';
	end if;
	perform set_config('request.jwt.claims',
		json_build_object('sub', r1_a, 'role', 'authenticated')::text, true);
	perform public.registrar_partido(rival_r2, '2026-11-02', 'mejor_de_3',
		'[{"a": 11, "b": 5}, {"a": 11, "b": 5}]', t);
	perform set_config('request.jwt.claims',
		json_build_object('sub', id_admin, 'role', 'authenticated')::text, true);
	begin
		perform public.anular_partido(p_r1);
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 9: se ha anulado un partido con otro posterior en el cuadro';
	end if;

	-- Limpieza (como dueño) -----------------------------------------------------
	perform set_config('role', 'none', true);
	delete from public.historial_rating where jugador = any (j) or jugador = any (k[2:4]);
	delete from public.partidos
	where jugador_a = any (j) or jugador_b = any (j)
		or jugador_a = any (k[2:4]) or jugador_b = any (k[2:4]);
	-- Borra también sus inscripciones y su cuadro.
	delete from public.torneos where id = t;
	delete from auth.users where id = id_admin or id = any (j) or id = any (k[2:4]);
	if exists (select 1 from public.jugadores
			where id = id_admin or id = any (j) or id = any (k[2:4])) then
		raise exception 'FALLO limpieza: quedan jugadores de prueba';
	end if;
end;
$$;

select 'TODOS LOS TESTS OK' as resultado,
	(select count(*) from public.jugadores_privado where email like 'panular.%@ejemplo.test')
		as datos_de_prueba_restantes;
