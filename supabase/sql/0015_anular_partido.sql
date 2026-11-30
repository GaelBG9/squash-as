-- Tarea 2.9: anular un partido confirmado (regla R24).
-- Ejecutar una vez en el SQL Editor, después de 0014_arbitraje.sql.
--
-- - Nuevo estado "anulado" y columna `anulado_en`.
-- - `anular_partido` (solo el administrador): marca el partido como anulado y
--   recalcula TODO el historial Glicko-2 sin él. Anular un partido cambia los ratings
--   de los partidos que vinieron después (también los de sus rivales), así que lo más
--   simple y seguro es volver a contar todos los partidos confirmados desde cero, en
--   el mismo orden en que se contaron (fecha de confirmación).
-- - Partido de torneo: solo se anula si ninguno de los dos jugadores ha jugado después
--   otro partido de ese torneo. Se quitan las plazas que ese partido había decidido
--   (el ganador en las rondas siguientes; si era de 1.ª ronda del principal, el
--   perdedor en la consolación) y el cruce queda libre para registrarlo otra vez.
-- - Un partido anulado, como uno rechazado, no bloquea su cruce ni el borrado del cuadro.

begin;

-- 1. Estado "anulado" ----------------------------------------------------------------------

alter table public.partidos drop constraint if exists partidos_estado_check;
alter table public.partidos add constraint partidos_estado_check
	check (estado in ('pendiente', 'confirmado', 'rechazado', 'anulado'));

alter table public.partidos add column if not exists anulado_en timestamptz;

alter table public.partidos drop constraint if exists anulado_con_fecha;
alter table public.partidos add constraint anulado_con_fecha
	check ((estado = 'anulado') = (anulado_en is not null));

-- Un partido validado solo a los 15 días también se puede anular.
alter table public.partidos drop constraint if exists automatico_solo_si_confirmado;
alter table public.partidos add constraint automatico_solo_si_confirmado
	check (not validado_automaticamente or estado in ('confirmado', 'anulado'));

-- 2. Recalcular todos los ratings ------------------------------------------------------------
-- Interna: la app no la llama. Todos vuelven a los valores de un jugador nuevo
-- (1500 / 350 / 0,06, los de 0002_jugadores.sql) y se cuentan otra vez los partidos
-- confirmados con `aplicar_glicko2`, en el orden en que se confirmaron. Quien no
-- tenía el partido anulado en su pasado queda exactamente igual.

create or replace function public.recalcular_ratings()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_id bigint;
begin
	-- Bloquea a todos los jugadores: nadie confirma un partido a mitad del recálculo.
	perform 1 from public.jugadores order by id for update;

	-- `where ... is not null` = todas las filas. Supabase rechaza un `delete` o un
	-- `update` sin `where` en las peticiones de la API (extensión safeupdate).
	delete from public.historial_rating where id is not null;
	update public.jugadores set rating = 1500, rd = 350, volatilidad = 0.06 where id is not null;

	for v_id in
		select id from public.partidos
		where estado = 'confirmado'
		order by respondido_en, id
	loop
		perform public.aplicar_glicko2(v_id);
	end loop;
end;
$$;

revoke all on function public.recalcular_ratings() from public, anon, authenticated;

-- 3. Anular un partido (solo el administrador) -------------------------------------------------

create or replace function public.anular_partido(p_partido bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_partido public.partidos;
	v_cuadro text;
	v_ronda smallint;
	v_perdedor uuid;
begin
	if not public.es_admin() then
		raise exception 'Seul l’administrateur peut annuler un match.' using errcode = '42501';
	end if;

	select * into v_partido from public.partidos where id = p_partido for update;
	if not found then
		raise exception 'Ce match n’existe pas.' using errcode = '22023';
	end if;
	if v_partido.estado <> 'confirmado' then
		raise exception 'Seul un match confirmé peut être annulé.' using errcode = '22023';
	end if;

	-- Partido de torneo: quitar del cuadro lo que este partido decidió ----------------
	if v_partido.torneo is not null then
		perform 1 from public.torneos where id = v_partido.torneo for update;

		-- En eliminación directa, los partidos siguientes siempre se registran después
		-- (id mayor): si alguno de los dos ya jugó otro, el cuadro siguió adelante.
		if exists (
			select 1 from public.partidos
			where torneo = v_partido.torneo and id > p_partido
				and estado not in ('rechazado', 'anulado')
				and (jugador_a in (v_partido.jugador_a, v_partido.jugador_b)
					or jugador_b in (v_partido.jugador_a, v_partido.jugador_b))
		) then
			raise exception 'Un des deux joueurs a déjà joué le match suivant de ce tournoi : ce match ne peut plus être annulé.'
				using errcode = '22023';
		end if;

		select c.cuadro, c.ronda into v_cuadro, v_ronda
		from public.cruce_en_cuadro(v_partido.torneo, v_partido.jugador_a, v_partido.jugador_b) c;
		if not found then
			raise exception 'Ce match ne correspond à aucun match du tableau.' using errcode = '22023';
		end if;

		-- El ganador deja sus plazas de las rondas siguientes (campeón incluido). Llegó
		-- a ellas solo con este partido y, si acaso, con exentos detrás.
		delete from public.cuadros
		where torneo = v_partido.torneo and cuadro = v_cuadro and ronda > v_ronda
			and jugador = v_partido.ganador;

		-- 1.ª ronda del principal: el perdedor sale de la consolación. Las plazas vacías
		-- (exentos) se quedan: no dependen de este partido.
		if v_cuadro = 'principal' and v_ronda = 1 then
			v_perdedor := case
				when v_partido.ganador = v_partido.jugador_a then v_partido.jugador_b
				else v_partido.jugador_a
			end;
			delete from public.cuadros
			where torneo = v_partido.torneo and cuadro = 'consolacion' and jugador = v_perdedor;
		end if;
	end if;

	update public.partidos
	set estado = 'anulado', anulado_en = now()
	where id = p_partido;

	perform public.recalcular_ratings();
end;
$$;

revoke all on function public.anular_partido(bigint) from public, anon;
grant execute on function public.anular_partido(bigint) to authenticated;

-- 4. Un partido anulado no bloquea su cruce (igual que en 0014, salvo esa comprobación) -----

create or replace function public.insertar_partido(
	p_jugador_a uuid,
	p_jugador_b uuid,
	p_registrado_por uuid,
	p_fecha date,
	p_formato text,
	p_juegos jsonb,
	p_torneo bigint
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
	-- Juegos que hay que ganar para llevarse el partido (`null` en formato libre).
	objetivo integer;
	max_juegos integer;
	ganados_a integer := 0;
	ganados_b integer := 0;
	juego jsonb;
	v_numero integer;
	v_puntos_a integer;
	v_puntos_b integer;
	v_ganador uuid;
	v_ronda smallint;
	v_cruce integer;
	nuevo_id bigint;
begin
	if p_jugador_a is null or p_jugador_b is null or p_jugador_a = p_jugador_b then
		raise exception 'Il faut deux joueurs différents.' using errcode = '22023';
	end if;
	if (select count(*) from public.jugadores where id in (p_jugador_a, p_jugador_b)) <> 2 then
		raise exception 'Ce joueur n’existe pas.' using errcode = '22023';
	end if;

	-- La fecha de hoy en Francia: el servidor de Supabase va en hora UTC.
	if p_fecha is null or p_fecha > (now() at time zone 'Europe/Paris')::date then
		raise exception 'La date du match ne peut pas être dans le futur.' using errcode = '22023';
	end if;

	case p_formato
		when 'libre' then objetivo := null; max_juegos := 2;
		when 'mejor_de_3' then objetivo := 2; max_juegos := 3;
		when 'mejor_de_5' then objetivo := 3; max_juegos := 5;
		else raise exception 'Format de match inconnu.' using errcode = '22023';
	end case;

	-- Partido de torneo (R19) ----------------------------------------------------------
	if p_torneo is not null then
		-- Bloquea el torneo: si dos personas registran el mismo partido a la vez,
		-- la segunda espera y después ve que el partido ya existe.
		perform 1 from public.torneos where id = p_torneo for update;
		if not found then
			raise exception 'Ce tournoi n’existe pas.' using errcode = '22023';
		end if;

		if p_formato = 'libre' then
			raise exception 'Un match de tournoi se joue au meilleur des 3 ou des 5 jeux.'
				using errcode = '22023';
		end if;

		select c.ronda, c.cruce into v_ronda, v_cruce
		from public.cruce_en_cuadro(p_torneo, p_jugador_a, p_jugador_b) c;
		if not found then
			raise exception 'Ces joueurs ne s’affrontent pas dans le tableau de ce tournoi.'
				using errcode = '22023';
		end if;

		-- Un partido rechazado o anulado no cuenta: el cruce se puede volver a registrar.
		if exists (
			select 1 from public.partidos
			where torneo = p_torneo and estado not in ('rechazado', 'anulado')
				and ((jugador_a = p_jugador_a and jugador_b = p_jugador_b)
					or (jugador_a = p_jugador_b and jugador_b = p_jugador_a))
		) then
			raise exception 'Ce match du tableau est déjà enregistré.' using errcode = '22023';
		end if;
	end if;

	if p_juegos is null or jsonb_typeof(p_juegos) <> 'array'
		or jsonb_array_length(p_juegos) = 0 then
		raise exception 'Indique le score d’au moins un jeu.' using errcode = '22023';
	end if;
	if jsonb_array_length(p_juegos) > max_juegos then
		raise exception 'Trop de jeux pour ce format (% au maximum).', max_juegos
			using errcode = '22023';
	end if;

	for juego, v_numero in
		select valor, posicion from jsonb_array_elements(p_juegos) with ordinality as j (valor, posicion)
	loop
		-- Puntos: números enteros de 0 a 99 (ni negativos ni decimales).
		if jsonb_typeof(juego -> 'a') is distinct from 'number'
			or jsonb_typeof(juego -> 'b') is distinct from 'number'
			or (juego ->> 'a') !~ '^[0-9]{1,2}$'
			or (juego ->> 'b') !~ '^[0-9]{1,2}$' then
			raise exception 'Jeu %: les points doivent être des nombres entiers entre 0 et 99.', v_numero
				using errcode = '22023';
		end if;
		v_puntos_a := (juego ->> 'a')::integer;
		v_puntos_b := (juego ->> 'b')::integer;

		if v_puntos_a = v_puntos_b then
			raise exception 'Jeu %: il faut un gagnant (pas d’égalité).', v_numero using errcode = '22023';
		end if;
		if objetivo is not null and greatest(ganados_a, ganados_b) >= objetivo then
			raise exception 'Jeu %: le match était déjà terminé, ce jeu est en trop.', v_numero
				using errcode = '22023';
		end if;

		if v_puntos_a > v_puntos_b then
			ganados_a := ganados_a + 1;
		else
			ganados_b := ganados_b + 1;
		end if;
	end loop;

	if objetivo is not null and greatest(ganados_a, ganados_b) < objetivo then
		raise exception 'Le match n’est pas terminé : il faut gagner % jeux.', objetivo
			using errcode = '22023';
	end if;

	v_ganador := case
		when ganados_a > ganados_b then p_jugador_a
		when ganados_b > ganados_a then p_jugador_b
		else null -- empate, solo posible en formato libre (1-1)
	end;

	insert into public.partidos
		(fecha, tipo, torneo, formato, jugador_a, jugador_b, ganador, registrado_por)
	values (
		p_fecha,
		case when p_torneo is null then 'entrenamiento' else 'torneo' end,
		p_torneo, p_formato, p_jugador_a, p_jugador_b, v_ganador, p_registrado_por
	)
	returning id into nuevo_id;

	insert into public.juegos (partido, numero, puntos_a, puntos_b)
	select nuevo_id, posicion, (valor ->> 'a')::smallint, (valor ->> 'b')::smallint
	from jsonb_array_elements(p_juegos) with ordinality as j (valor, posicion);

	return nuevo_id;
end;
$$;

revoke all on function public.insertar_partido(uuid, uuid, uuid, date, text, jsonb, bigint)
	from public, anon, authenticated;

-- 5. Ni el borrado del cuadro (igual que en 0011, salvo esa comprobación) -------------------

create or replace function public.borrar_cuadro(p_torneo bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
	if not public.es_admin() then
		raise exception 'Seul l’administrateur peut supprimer le tableau.' using errcode = '42501';
	end if;

	perform 1 from public.torneos where id = p_torneo for update;
	if not found then
		raise exception 'Ce tournoi n’existe pas.' using errcode = '22023';
	end if;

	-- Un partido rechazado o anulado no cuenta: es como si no se hubiera jugado.
	if exists (
		select 1 from public.partidos where torneo = p_torneo and estado not in ('rechazado', 'anulado')
	) then
		raise exception 'Des matchs du tournoi sont déjà enregistrés : le tableau ne peut plus être supprimé.'
			using errcode = '22023';
	end if;

	delete from public.cuadros where torneo = p_torneo;
	if not found then
		raise exception 'Ce tournoi n’a pas encore de tableau.' using errcode = '22023';
	end if;
end;
$$;

revoke all on function public.borrar_cuadro(bigint) from public, anon;
grant execute on function public.borrar_cuadro(bigint) to authenticated;

commit;
