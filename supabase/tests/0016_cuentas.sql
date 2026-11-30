-- Tests de desactivar y eliminar cuentas (tarea 2.10, reglas R27 y R28).
-- Ejecutar en el SQL Editor DESPUÉS de supabase/sql/0016_cuentas.sql.
--
-- Crea 1 administrador y 5 jugadores DE PRUEBA. Si un test falla, el bloque se para
-- con "FALLO: ..." y Postgres deshace todo. Si todo va bien, la última consulta
-- muestra "TODOS LOS TESTS OK".

do $$
declare
	id_admin constant uuid := '00000000-0000-4000-8000-000000008000';
	j uuid[];
	t_abierto bigint;
	t_con_cuadro bigint;
	m bigint;
	rating_antes double precision;
	resultado text;
	v_j public.jugadores;
	-- `auth.users` solo la lee el dueño de la base de datos, no la app: para mirarla,
	-- el test deja un momento el papel `authenticated` (como en la limpieza).
	v_usuario record;
	fallo_esperado boolean;
	i integer;
begin
	-- Preparación (como dueño de la base de datos) ---------------------------
	insert into auth.users (id, email, raw_user_meta_data)
	values (id_admin, 'pcuentas.admin@ejemplo.test', '{"full_name": "Admin Prueba"}');
	for i in 1..5 loop
		j[i] := format('00000000-0000-4000-8000-0000000080%s', lpad(to_hex(i), 2, '0'))::uuid;
		insert into auth.users (id, email, raw_user_meta_data)
		values (j[i], format('pcuentas.j%s@ejemplo.test', i),
			json_build_object('full_name', format('Jugador Prueba %s', i)));
	end loop;
	update public.jugadores set rol = 'admin' where id = id_admin;

	perform set_config('role', 'authenticated', true);

	-- Test 1: un jugador normal no puede desactivar a nadie
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[1], 'role', 'authenticated')::text, true);
	begin
		perform public.cambiar_activo(j[2], false);
		fallo_esperado := false;
	exception when insufficient_privilege then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 1: un jugador ha desactivado a otro';
	end if;

	-- Test 2: un jugador no puede desactivarse con un update directo
	begin
		update public.jugadores set activo = false where id = j[1];
		fallo_esperado := false;
	exception when insufficient_privilege then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 2: un jugador ha cambiado su columna activo';
	end if;

	-- Test 3: el admin no puede desactivarse a sí mismo
	perform set_config('request.jwt.claims',
		json_build_object('sub', id_admin, 'role', 'authenticated')::text, true);
	begin
		perform public.cambiar_activo(id_admin, false);
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 3: el admin se ha desactivado a sí mismo';
	end if;

	-- Preparación: j3 y j4 inscritos en un torneo sin cuadro y en otro con cuadro
	t_abierto := public.crear_torneo('Prueba cuentas abierto', '2026-12-01');
	t_con_cuadro := public.crear_torneo('Prueba cuentas con cuadro', '2026-12-02');
	perform public.inscribir_jugador(t_abierto, j[3]);
	perform public.inscribir_jugador(t_abierto, j[4]);
	perform public.inscribir_jugador(t_con_cuadro, j[3]);
	perform public.inscribir_jugador(t_con_cuadro, j[4]);
	perform public.generar_cuadro(t_con_cuadro);

	-- Test 4: desactivar a j3 lo bloquea en el login y lo saca del torneo sin cuadro
	perform public.cambiar_activo(j[3], false);
	select * into v_j from public.jugadores where id = j[3];
	if v_j.activo then
		raise exception 'FALLO test 4: j3 sigue activo';
	end if;
	perform set_config('role', 'none', true);
	select banned_until into v_usuario from auth.users where id = j[3];
	perform set_config('role', 'authenticated', true);
	if v_usuario.banned_until is null then
		raise exception 'FALLO test 4: Supabase Auth no bloquea a j3';
	end if;
	if exists (select 1 from public.inscripciones where torneo = t_abierto and jugador = j[3]) then
		raise exception 'FALLO test 4: j3 sigue inscrito en el torneo sin cuadro';
	end if;
	if not exists (select 1 from public.inscripciones where torneo = t_con_cuadro and jugador = j[3])
		or not exists (select 1 from public.cuadros where torneo = t_con_cuadro and jugador = j[3]) then
		raise exception 'FALLO test 4: j3 ha perdido su plaza en el torneo con cuadro';
	end if;

	-- Test 5: no se puede inscribir a un jugador desactivado
	begin
		perform public.inscribir_jugador(t_abierto, j[3]);
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 5: se ha inscrito a un jugador desactivado';
	end if;

	-- Test 6: no se puede registrar un partido contra un jugador desactivado
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[1], 'role', 'authenticated')::text, true);
	begin
		perform public.registrar_partido(j[3], '2026-11-20', 'libre', '[{"a": 11, "b": 5}]');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 6: se ha registrado un partido contra un jugador desactivado';
	end if;

	-- Test 7: al reactivarlo, puede conectarse y jugar otra vez
	perform set_config('request.jwt.claims',
		json_build_object('sub', id_admin, 'role', 'authenticated')::text, true);
	perform public.cambiar_activo(j[3], true);
	perform set_config('role', 'none', true);
	select banned_until into v_usuario from auth.users where id = j[3];
	perform set_config('role', 'authenticated', true);
	if not (select activo from public.jugadores where id = j[3])
		or v_usuario.banned_until is not null then
		raise exception 'FALLO test 7: j3 no se ha reactivado';
	end if;
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[1], 'role', 'authenticated')::text, true);
	perform public.registrar_partido(j[3], '2026-11-20', 'libre', '[{"a": 11, "b": 5}]');

	-- Test 8: eliminar a quien nunca ha jugado lo borra todo
	perform set_config('request.jwt.claims',
		json_build_object('sub', id_admin, 'role', 'authenticated')::text, true);
	resultado := public.eliminar_jugador(j[5]);
	perform set_config('role', 'none', true);
	fallo_esperado := exists (select 1 from auth.users where id = j[5]);
	perform set_config('role', 'authenticated', true);
	if resultado <> 'borrado'
		or exists (select 1 from public.jugadores where id = j[5])
		or fallo_esperado then
		raise exception 'FALLO test 8: j5 no se ha borrado del todo (%)', resultado;
	end if;

	-- Test 9: eliminar a quien tiene partidos lo anonimiza sin tocar a sus rivales
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[1], 'role', 'authenticated')::text, true);
	m := public.registrar_partido(j[2], '2026-11-21', 'libre', '[{"a": 11, "b": 5}]');
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[2], 'role', 'authenticated')::text, true);
	perform public.responder_partido(m, 'confirmado');
	rating_antes := (select rating from public.jugadores where id = j[1]);

	perform set_config('request.jwt.claims',
		json_build_object('sub', id_admin, 'role', 'authenticated')::text, true);
	resultado := public.eliminar_jugador(j[2]);
	select * into v_j from public.jugadores where id = j[2];
	if resultado <> 'anonimizado' or v_j.nombre <> 'Joueur supprimé' or v_j.activo
		or v_j.eliminado_en is null then
		raise exception 'FALLO test 9: j2 no se ha anonimizado (%)', resultado;
	end if;
	perform set_config('role', 'none', true);
	select email, raw_user_meta_data into v_usuario from auth.users where id = j[2];
	perform set_config('role', 'authenticated', true);
	if exists (select 1 from public.jugadores_privado where id = j[2])
		or v_usuario.email is not null
		or v_usuario.raw_user_meta_data <> '{}'::jsonb then
		raise exception 'FALLO test 9: quedan datos personales de j2';
	end if;
	if (select estado from public.partidos where id = m) <> 'confirmado'
		or (select rating from public.jugadores where id = j[1]) <> rating_antes then
		raise exception 'FALLO test 9: el partido o el rating del rival han cambiado';
	end if;

	-- Test 10: una cuenta eliminada no se reactiva ni se elimina otra vez
	begin
		perform public.cambiar_activo(j[2], true);
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 10: se ha reactivado una cuenta eliminada';
	end if;
	begin
		perform public.eliminar_jugador(j[2]);
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 10: se ha eliminado dos veces la misma cuenta';
	end if;

	-- Test 11: el admin no puede eliminarse a sí mismo
	begin
		perform public.eliminar_jugador(id_admin);
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 11: el admin se ha eliminado a sí mismo';
	end if;

	-- Limpieza (como dueño) -----------------------------------------------------
	perform set_config('role', 'none', true);
	delete from public.historial_rating where jugador = any (j);
	delete from public.partidos where jugador_a = any (j) or jugador_b = any (j);
	-- Borra también sus inscripciones y su cuadro.
	delete from public.torneos where id in (t_abierto, t_con_cuadro);
	delete from auth.users where id = id_admin or id = any (j);
	if exists (select 1 from public.jugadores where id = id_admin or id = any (j)) then
		raise exception 'FALLO limpieza: quedan jugadores de prueba';
	end if;
end;
$$;

select 'TODOS LOS TESTS OK' as resultado,
	(select count(*) from public.jugadores_privado where email like 'pcuentas.%@ejemplo.test')
		as datos_de_prueba_restantes;
