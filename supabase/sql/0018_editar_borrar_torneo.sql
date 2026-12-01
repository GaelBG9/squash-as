-- Tarea 2.11: editar y borrar un torneo (reglas R29 y R30).
-- Ejecutar una vez en el SQL Editor, después de 0001 a 0017.
--
-- Dos funciones nuevas, solo para el administrador:
--   - `editar_torneo`: cambia el nombre y la fecha en cualquier momento. La temporada
--     se recalcula sola (columna generada, R25), y con ella la clasificación de torneos.
--   - `borrar_torneo`: borra el torneo con TODO lo suyo (inscripciones, cuadros y
--     partidos, sea cual sea su estado). Si alguno de esos partidos estaba confirmado,
--     los ratings Glicko-2 se recalculan como si nunca se hubiera jugado (como R24).
--     Hay que escribir el nombre exacto del torneo: la confirmación también la exige
--     la base de datos, no solo la página.
--
-- Toda función de Postgres se ejecuta dentro de una transacción: si algo falla a
-- mitad, no queda nada a medias.

begin;

-- 1. Editar ---------------------------------------------------------------------------

create or replace function public.editar_torneo(p_torneo bigint, p_nombre text, p_fecha date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	nombre_limpio text := btrim(coalesce(p_nombre, ''));
begin
	if not public.es_admin() then
		raise exception 'Seul l’administrateur peut modifier un tournoi.' using errcode = '42501';
	end if;
	-- Mismas comprobaciones que `crear_torneo` (0010).
	if char_length(nombre_limpio) = 0 then
		raise exception 'Indique le nom du tournoi.' using errcode = '22023';
	end if;
	if char_length(nombre_limpio) > 80 then
		raise exception 'Le nom du tournoi est trop long (80 caractères au maximum).'
			using errcode = '22023';
	end if;
	if p_fecha is null then
		raise exception 'Indique la date du tournoi.' using errcode = '22023';
	end if;

	update public.torneos set nombre = nombre_limpio, fecha = p_fecha where id = p_torneo;
	if not found then
		raise exception 'Ce tournoi n’existe pas.' using errcode = '22023';
	end if;
end;
$$;

-- 2. Borrar ---------------------------------------------------------------------------

create or replace function public.borrar_torneo(p_torneo bigint, p_nombre_confirmacion text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_nombre text;
	habia_confirmados boolean;
begin
	if not public.es_admin() then
		raise exception 'Seul l’administrateur peut supprimer un tournoi.' using errcode = '42501';
	end if;

	-- `for update`: nadie inscribe ni genera el cuadro de este torneo mientras se borra.
	select nombre into v_nombre from public.torneos where id = p_torneo for update;
	if not found then
		raise exception 'Ce tournoi n’existe pas.' using errcode = '22023';
	end if;

	-- El nombre tiene que coincidir exactamente (mayúsculas incluidas); solo se
	-- ignoran los espacios de alrededor, como al crear el torneo.
	if btrim(coalesce(p_nombre_confirmacion, '')) <> v_nombre then
		raise exception 'Le nom saisi ne correspond pas au nom du tournoi.' using errcode = '22023';
	end if;

	select exists (
		select 1 from public.partidos where torneo = p_torneo and estado = 'confirmado'
	) into habia_confirmados;

	-- El orden importa: `historial_rating` apunta a `partidos` y `partidos` apunta a
	-- `torneos`, las dos sin borrado en cascada. Los juegos de cada partido sí se
	-- borran solos (cascada, 0006).
	delete from public.historial_rating
	where partido in (select id from public.partidos where torneo = p_torneo);
	delete from public.partidos where torneo = p_torneo;
	-- Inscripciones y cuadros se borran solos (cascada, 0010 y 0011).
	delete from public.torneos where id = p_torneo;

	-- Sin partidos confirmados, ningún rating ha cambiado nunca por este torneo.
	if habia_confirmados then
		perform public.recalcular_ratings();
	end if;
end;
$$;

revoke all on function public.editar_torneo(bigint, text, date) from public, anon;
revoke all on function public.borrar_torneo(bigint, text) from public, anon;
grant execute on function public.editar_torneo(bigint, text, date) to authenticated;
grant execute on function public.borrar_torneo(bigint, text) to authenticated;

commit;
