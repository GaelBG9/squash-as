-- Tests de cambiar el grupo y el rol (tarea 2.13, regla R9).
-- Ejecutar en el SQL Editor DESPUÉS de supabase/sql/0017_grupo_y_rol.sql.
--
-- Crea 1 administrador y 3 jugadores DE PRUEBA. Si un test falla, el bloque se para
-- con "FALLO: ..." y Postgres deshace todo. Si todo va bien, la última consulta
-- muestra "TODOS LOS TESTS OK".

do $$
declare
	id_admin constant uuid := '00000000-0000-4000-8000-000000009000';
	j uuid[];
	v_j public.jugadores;
	fallo_esperado boolean;
	i integer;
begin
	-- Preparación (como dueño de la base de datos) ---------------------------
	insert into auth.users (id, email, raw_user_meta_data)
	values (id_admin, 'pgrupo.admin@ejemplo.test', '{"full_name": "Admin Prueba"}');
	for i in 1..3 loop
		j[i] := format('00000000-0000-4000-8000-0000000090%s', lpad(to_hex(i), 2, '0'))::uuid;
		insert into auth.users (id, email, raw_user_meta_data)
		values (j[i], format('pgrupo.j%s@ejemplo.test', i),
			json_build_object('full_name', format('Jugador Prueba %s', i)));
	end loop;
	update public.jugadores set rol = 'admin' where id = id_admin;
	-- j3 tiene la cuenta desactivada.
	update public.jugadores set activo = false where id = j[3];

	perform set_config('role', 'authenticated', true);

	-- Test 1: un jugador normal no cambia el grupo de nadie, ni el suyo
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[1], 'role', 'authenticated')::text, true);
	begin
		perform public.cambiar_grupo_y_rol(j[1], 1::smallint, 'admin');
		fallo_esperado := false;
	exception when insufficient_privilege then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 1: un jugador se ha cambiado el grupo o el rol';
	end if;

	-- Test 2: el admin pone a j1 en el grupo 2 y lo vuelve a dejar sin grupo
	perform set_config('request.jwt.claims',
		json_build_object('sub', id_admin, 'role', 'authenticated')::text, true);
	perform public.cambiar_grupo_y_rol(j[1], 2::smallint, 'jugador');
	select * into v_j from public.jugadores where id = j[1];
	if v_j.grupo is distinct from 2::smallint or v_j.rol <> 'jugador' then
		raise exception 'FALLO test 2: j1 debería estar en el grupo 2 y está en %', v_j.grupo;
	end if;
	perform public.cambiar_grupo_y_rol(j[1], null, 'jugador');
	select * into v_j from public.jugadores where id = j[1];
	if v_j.grupo is not null then
		raise exception 'FALLO test 2: j1 debería estar sin grupo';
	end if;

	-- Test 3: el admin nombra admin a j1 (puede haber varios), y j1 ya puede usar la función
	perform public.cambiar_grupo_y_rol(j[1], 1::smallint, 'admin');
	perform set_config('request.jwt.claims',
		json_build_object('sub', j[1], 'role', 'authenticated')::text, true);
	perform public.cambiar_grupo_y_rol(j[2], 2::smallint, 'jugador');
	select * into v_j from public.jugadores where id = j[2];
	if v_j.grupo is distinct from 2::smallint then
		raise exception 'FALLO test 3: el segundo admin no ha podido cambiar el grupo de j2';
	end if;

	-- Test 4: un admin puede quitar el rol a otro admin
	perform public.cambiar_grupo_y_rol(id_admin, 1::smallint, 'jugador');
	select * into v_j from public.jugadores where id = id_admin;
	if v_j.rol <> 'jugador' then
		raise exception 'FALLO test 4: j1 no ha podido quitar el rol al otro admin';
	end if;

	-- Test 5: un admin no puede quitarse su propio rol, pero sí cambiar su grupo
	begin
		perform public.cambiar_grupo_y_rol(j[1], 1::smallint, 'jugador');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 5: un admin se ha quitado su propio rol';
	end if;
	perform public.cambiar_grupo_y_rol(j[1], 2::smallint, 'admin');
	select * into v_j from public.jugadores where id = j[1];
	if v_j.grupo is distinct from 2::smallint or v_j.rol <> 'admin' then
		raise exception 'FALLO test 5: el admin no ha podido cambiar su propio grupo';
	end if;

	-- Test 6: grupo 3 y rol inventado -> error, sin cambiar nada
	begin
		perform public.cambiar_grupo_y_rol(j[2], 3::smallint, 'jugador');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 6: se ha aceptado el grupo 3';
	end if;
	begin
		perform public.cambiar_grupo_y_rol(j[2], 1::smallint, 'entrenador');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 6: se ha aceptado el rol « entrenador »';
	end if;

	-- Test 7: una cuenta desactivada cambia de grupo, pero no se hace admin
	perform public.cambiar_grupo_y_rol(j[3], 1::smallint, 'jugador');
	begin
		perform public.cambiar_grupo_y_rol(j[3], 1::smallint, 'admin');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 7: se ha hecho admin a una cuenta desactivada';
	end if;

	-- Test 8: ni el admin cambia grupo o rol con un update directo (debe usar la función)
	begin
		update public.jugadores set grupo = 1 where id = j[2];
		fallo_esperado := false;
	exception when insufficient_privilege then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 8: el admin ha cambiado un grupo sin la función';
	end if;
	begin
		update public.jugadores set rol = 'admin' where id = j[2];
		fallo_esperado := false;
	exception when insufficient_privilege then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 8: el admin ha cambiado un rol sin la función';
	end if;

	-- Test 9: el admin sigue pudiendo cambiar el nombre con un update directo
	update public.jugadores set nombre = 'J2 por admin' where id = j[2];
	select * into v_j from public.jugadores where id = j[2];
	if v_j.nombre <> 'J2 por admin' then
		raise exception 'FALLO test 9: el admin ya no puede cambiar un nombre';
	end if;

	-- Test 10: un jugador que no existe -> error
	begin
		perform public.cambiar_grupo_y_rol('00000000-0000-4000-8000-0000000090ff', 1::smallint, 'jugador');
		fallo_esperado := false;
	exception when invalid_parameter_value then
		fallo_esperado := true;
	end;
	if not fallo_esperado then
		raise exception 'FALLO test 10: se ha aceptado un jugador que no existe';
	end if;

	-- Limpieza (como dueño) -----------------------------------------------------
	perform set_config('role', 'none', true);
	delete from auth.users where id = id_admin or id = any (j);
	if exists (select 1 from public.jugadores where id = id_admin or id = any (j)) then
		raise exception 'FALLO limpieza: quedan jugadores de prueba';
	end if;
end;
$$;

select 'TODOS LOS TESTS OK' as resultado,
	(select count(*) from public.jugadores_privado where email like 'pgrupo.%@ejemplo.test')
		as datos_de_prueba_restantes;
