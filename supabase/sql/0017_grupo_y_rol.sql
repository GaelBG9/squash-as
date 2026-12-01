-- Tarea 2.13: asignar el grupo y el rol desde `/joueurs` (regla R9).
-- Ejecutar una vez en el SQL Editor, después de 0016_cuentas.sql.
--
-- - `cambiar_grupo_y_rol` (solo el administrador): cambia el grupo (1, 2 o ninguno) y
--   el rol (jugador o administrador) de un jugador. Puede haber varios administradores.
-- - Un administrador no puede quitarse su propio rol: así el club nunca se queda sin
--   administrador por error (como no puede desactivar su propia cuenta, R27).
-- - Desde ahora ni siquiera el admin cambia `grupo` y `rol` con un `update` directo:
--   tiene que pasar por la función, que es la que comprueba lo de arriba. El SQL Editor
--   del panel de Supabase sigue pudiendo (no entra como `authenticated`).

begin;

-- 1. Columnas protegidas: añadir `grupo` y `rol` (sustituye a la de 0016) ------------------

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
		if new.grupo is distinct from old.grupo or new.rol is distinct from old.rol then
			raise exception 'Pour changer le groupe ou le rôle, utilise la page Joueurs.'
				using errcode = '42501';
		end if;
		if not public.es_admin() and (
			new.id is distinct from old.id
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

-- 2. Cambiar el grupo y el rol (solo el administrador) --------------------------------------

create or replace function public.cambiar_grupo_y_rol(p_jugador uuid, p_grupo smallint, p_rol text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_jugador public.jugadores;
begin
	if not public.es_admin() then
		raise exception 'Seul l’administrateur peut changer le groupe ou le rôle.'
			using errcode = '42501';
	end if;
	if p_grupo is not null and p_grupo not in (1, 2) then
		raise exception 'Le groupe doit être 1, 2 ou aucun.' using errcode = '22023';
	end if;
	if p_rol is null or p_rol not in ('jugador', 'admin') then
		raise exception 'Le rôle doit être joueur ou administrateur.' using errcode = '22023';
	end if;

	select * into v_jugador from public.jugadores where id = p_jugador for update;
	if not found then
		raise exception 'Ce joueur n’existe pas.' using errcode = '22023';
	end if;
	if v_jugador.eliminado_en is not null then
		raise exception 'Ce compte a été supprimé.' using errcode = '22023';
	end if;
	if p_jugador = auth.uid() and p_rol <> 'admin' then
		raise exception 'Tu ne peux pas retirer ton propre rôle d’administrateur.'
			using errcode = '22023';
	end if;
	if p_rol = 'admin' and v_jugador.rol <> 'admin' and not v_jugador.activo then
		raise exception 'Réactive d’abord ce compte pour en faire un administrateur.'
			using errcode = '22023';
	end if;

	update public.jugadores set grupo = p_grupo, rol = p_rol where id = p_jugador;
end;
$$;

revoke all on function public.cambiar_grupo_y_rol(uuid, smallint, text) from public, anon;
grant execute on function public.cambiar_grupo_y_rol(uuid, smallint, text) to authenticated;

commit;
