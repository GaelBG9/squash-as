-- Tarea 2.10: desactivar o eliminar cuentas (reglas R27 y R28).
-- Ejecutar una vez en el SQL Editor, después de 0015_anular_partido.sql.
--
-- - Columnas `activo` y `eliminado_en` en `jugadores`.
-- - `cambiar_activo` (solo el administrador): desactiva o reactiva a un jugador. Uno
--   desactivado no puede conectarse (Supabase Auth lo bloquea y se cierran sus
--   sesiones), no puede jugar partidos nuevos ni inscribirse, y se le desinscribe de
--   los torneos que aún no tienen cuadro. Sus partidos pasados siguen contando.
-- - `eliminar_jugador` (solo el administrador): si nunca ha jugado, se borra todo.
--   Si tiene partidos o plaza en un cuadro, se ANONIMIZA: su nombre pasa a
--   « Joueur supprimé » y se borran su email y sus datos de Google, pero la fila se
--   queda para no romper el historial de sus rivales (ni sus ratings).
-- - Dos triggers impiden crear partidos o inscripciones con un jugador inactivo.

begin;

-- 1. Columnas ---------------------------------------------------------------------------

alter table public.jugadores add column if not exists activo boolean not null default true;
alter table public.jugadores add column if not exists eliminado_en timestamptz;

-- Un jugador eliminado nunca vuelve a estar activo.
alter table public.jugadores drop constraint if exists eliminado_inactivo;
alter table public.jugadores add constraint eliminado_inactivo
	check (eliminado_en is null or not activo);

-- 2. Un administrador desactivado deja de serlo (sustituye a la versión de 0002) -----------

create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select exists (
		select 1 from public.jugadores
		where id = auth.uid() and rol = 'admin' and activo
	);
$$;

-- 3. Columnas protegidas: añadir `activo` y `eliminado_en` (sustituye a la de 0005) --------
-- Ni siquiera el admin las cambia con un `update` directo: tiene que pasar por las
-- funciones de abajo, que además cierran sesiones y desinscriben.

create or replace function public.proteger_campos_jugador()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	if current_user in ('authenticated', 'anon') then
		if new.activo is distinct from old.activo
			or new.eliminado_en is distinct from old.eliminado_en
		then
			raise exception 'Pour désactiver ou supprimer un compte, utilise la page Joueurs.'
				using errcode = '42501';
		end if;
		if not public.es_admin() and (
			new.id is distinct from old.id
			or new.grupo is distinct from old.grupo
			or new.rol is distinct from old.rol
			or new.rating is distinct from old.rating
			or new.rd is distinct from old.rd
			or new.volatilidad is distinct from old.volatilidad
			or new.creado_en is distinct from old.creado_en
		) then
			raise exception 'Solo el administrador puede cambiar estos datos; tú solo puedes cambiar tu nombre.'
				using errcode = '42501';
		end if;
	end if;
	return new;
end;
$$;

-- 4. Nada nuevo con un jugador inactivo -------------------------------------------------------
-- Un trigger es código que Postgres ejecuta solo antes de cada `insert`. Así cubre
-- todas las formas de registrar un partido (formulario, arbitraje, torneo) sin tocarlas.

create or replace function public.comprobar_jugadores_activos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	if tg_table_name = 'partidos' then
		if exists (
			select 1 from public.jugadores
			where id in (new.jugador_a, new.jugador_b, new.registrado_por) and not activo
		) then
			raise exception 'Un des joueurs a un compte désactivé.' using errcode = '22023';
		end if;
	elsif exists (select 1 from public.jugadores where id = new.jugador and not activo) then
		raise exception 'Ce joueur a un compte désactivé.' using errcode = '22023';
	end if;
	return new;
end;
$$;

revoke all on function public.comprobar_jugadores_activos() from public, anon, authenticated;

drop trigger if exists partido_con_activos on public.partidos;
create trigger partido_con_activos
	before insert on public.partidos
	for each row
	execute function public.comprobar_jugadores_activos();

drop trigger if exists inscripcion_de_activo on public.inscripciones;
create trigger inscripcion_de_activo
	before insert on public.inscripciones
	for each row
	execute function public.comprobar_jugadores_activos();

-- 5. Desactivar o reactivar (solo el administrador) ---------------------------------------------

create or replace function public.cambiar_activo(p_jugador uuid, p_activo boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_jugador public.jugadores;
begin
	if not public.es_admin() then
		raise exception 'Seul l’administrateur peut désactiver un compte.' using errcode = '42501';
	end if;
	if p_activo is null then
		raise exception 'Indique s’il faut activer ou désactiver le compte.' using errcode = '22023';
	end if;

	select * into v_jugador from public.jugadores where id = p_jugador for update;
	if not found then
		raise exception 'Ce joueur n’existe pas.' using errcode = '22023';
	end if;
	if v_jugador.eliminado_en is not null then
		raise exception 'Ce compte a été supprimé.' using errcode = '22023';
	end if;
	if p_jugador = auth.uid() then
		raise exception 'Tu ne peux pas désactiver ton propre compte.' using errcode = '22023';
	end if;

	update public.jugadores set activo = p_activo where id = p_jugador;

	if p_activo then
		-- Puede volver a conectarse con Google.
		update auth.users set banned_until = null where id = p_jugador;
	else
		-- Supabase Auth rechaza el login hasta esa fecha (no admite "infinito").
		update auth.users set banned_until = '2999-12-31' where id = p_jugador;
		-- Cierra sus sesiones: sin ellas no puede renovar el acceso.
		delete from auth.sessions where user_id = p_jugador;
		-- Fuera de los torneos que aún no tienen cuadro (con cuadro, conserva su plaza).
		delete from public.inscripciones i
		where i.jugador = p_jugador
			and not exists (select 1 from public.cuadros c where c.torneo = i.torneo);
	end if;
end;
$$;

revoke all on function public.cambiar_activo(uuid, boolean) from public, anon;
grant execute on function public.cambiar_activo(uuid, boolean) to authenticated;

-- 6. Eliminar una cuenta (solo el administrador) --------------------------------------------------
-- Devuelve 'borrado' (no quedaba nada suyo) o 'anonimizado'.

create or replace function public.eliminar_jugador(p_jugador uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_jugador public.jugadores;
begin
	if not public.es_admin() then
		raise exception 'Seul l’administrateur peut supprimer un compte.' using errcode = '42501';
	end if;

	select * into v_jugador from public.jugadores where id = p_jugador for update;
	if not found then
		raise exception 'Ce joueur n’existe pas.' using errcode = '22023';
	end if;
	if v_jugador.eliminado_en is not null then
		raise exception 'Ce compte est déjà supprimé.' using errcode = '22023';
	end if;
	if p_jugador = auth.uid() then
		raise exception 'Tu ne peux pas supprimer ton propre compte.' using errcode = '22023';
	end if;

	-- Fuera de los torneos que aún no tienen cuadro.
	delete from public.inscripciones i
	where i.jugador = p_jugador
		and not exists (select 1 from public.cuadros c where c.torneo = i.torneo);

	if not exists (
			select 1 from public.partidos
			where p_jugador in (jugador_a, jugador_b, registrado_por) or ganador = p_jugador
		)
		and not exists (select 1 from public.cuadros where jugador = p_jugador)
		and not exists (select 1 from public.inscripciones where jugador = p_jugador)
		and not exists (select 1 from public.historial_rating where jugador = p_jugador)
	then
		-- Nunca ha jugado: se borra la cuenta de login, y con ella (en cascada) el
		-- perfil y el email.
		delete from auth.users where id = p_jugador;
		return 'borrado';
	end if;

	-- Tiene historial: la fila se queda, sin nada que lo identifique.
	update public.jugadores
	set nombre = 'Joueur supprimé', grupo = null, rol = 'jugador',
		activo = false, eliminado_en = now()
	where id = p_jugador;
	delete from public.jugadores_privado where id = p_jugador;

	-- La cuenta de login se vacía en lugar de borrarse: borrarla arrastraría el perfil.
	-- Sin su identidad de Google ni su email, si vuelve a conectarse Supabase crea una
	-- cuenta nueva y la app un perfil nuevo (R7).
	delete from auth.sessions where user_id = p_jugador;
	delete from auth.identities where user_id = p_jugador;
	update auth.users
	set email = null, raw_user_meta_data = '{}'::jsonb, banned_until = '2999-12-31'
	where id = p_jugador;
	return 'anonimizado';
end;
$$;

revoke all on function public.eliminar_jugador(uuid) from public, anon;
grant execute on function public.eliminar_jugador(uuid) to authenticated;

commit;
