-- Tarea 2.8: arbitraje en directo (regla R23).
-- Ejecutar una vez en el SQL Editor, después de 0013_consolacion.sql.
--
-- Hasta ahora solo uno de los dos jugadores podía registrar un partido, y solo el
-- otro (el jugador B) podía confirmarlo. Con el arbitraje, quien registra puede ser
-- un tercero (el árbitro):
--
-- - Desaparece la restricción `registra_un_participante`.
-- - Las comprobaciones del marcador pasan a una función interna, `insertar_partido`,
--   que comparten `registrar_partido` (lo de siempre) y la nueva
--   `registrar_partido_arbitrado`. Así no hay dos copias que se desincronicen.
-- - `registrar_partido_arbitrado` exige además las reglas de un juego arbitrado:
--   se gana a 11 con 2 puntos de ventaja (con 10-10 se sigue hasta 12-10, 13-11...).
-- - `responder_partido`: puede confirmar o rechazar cualquiera de los dos jugadores
--   que no haya registrado el partido. En un partido normal es el jugador B (como
--   antes); si arbitra un tercero, cualquiera de los dos (R2, R23).

begin;

-- 1. Quien registra ya no tiene que jugar el partido ------------------------------------

alter table public.partidos drop constraint if exists registra_un_participante;

-- 2. Función interna: comprueba y guarda un partido ---------------------------------------
-- Es el cuerpo de `registrar_partido` de la tarea 2.3, con los dos jugadores y quien
-- registra como parámetros en lugar de `auth.uid()`. La app no puede llamarla: solo
-- las dos funciones de registro, que deciden antes quién es quién.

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

		-- Un partido rechazado no cuenta: el cruce se puede volver a registrar.
		if exists (
			select 1 from public.partidos
			where torneo = p_torneo and estado <> 'rechazado'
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

-- Interna: ni los visitantes ni los conectados pueden llamarla directamente.
revoke all on function public.insertar_partido(uuid, uuid, uuid, date, text, jsonb, bigint)
	from public, anon, authenticated;

-- 3. Registrar un partido propio (como hasta ahora) ---------------------------------------
-- Misma firma y mismo comportamiento: yo soy el jugador A y quien registra.

create or replace function public.registrar_partido(
	p_rival uuid,
	p_fecha date,
	p_formato text,
	p_juegos jsonb,
	p_torneo bigint default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
	yo uuid := auth.uid();
begin
	if yo is null then
		raise exception 'Tu dois être connecté pour enregistrer un match.' using errcode = '42501';
	end if;

	if p_rival is null or p_rival = yo then
		raise exception 'Choisis un adversaire (autre que toi).' using errcode = '22023';
	end if;
	if not exists (select 1 from public.jugadores where id = p_rival) then
		raise exception 'Cet adversaire n’existe pas.' using errcode = '22023';
	end if;

	return public.insertar_partido(yo, p_rival, yo, p_fecha, p_formato, p_juegos, p_torneo);
end;
$$;

revoke all on function public.registrar_partido(uuid, date, text, jsonb, bigint) from public, anon;
grant execute on function public.registrar_partido(uuid, date, text, jsonb, bigint)
	to authenticated;

-- 4. Registrar un partido arbitrado (R23) --------------------------------------------------
-- Cualquier conectado puede arbitrar, juegue o no el partido. La fecha es la de hoy:
-- el partido se acaba de jugar delante del árbitro. `p_torneo` queda listo para
-- arbitrar partidos de un cuadro (tarea aparte); sin él, es un entrenamiento.

create or replace function public.registrar_partido_arbitrado(
	p_jugador_a uuid,
	p_jugador_b uuid,
	p_formato text,
	p_juegos jsonb,
	p_torneo bigint default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
	yo uuid := auth.uid();
	juego jsonb;
	v_numero integer;
	v_ganador integer;
	v_perdedor integer;
begin
	if yo is null then
		raise exception 'Tu dois être connecté pour arbitrer un match.' using errcode = '42501';
	end if;

	-- Reglas de un juego arbitrado: 11 puntos y 2 de ventaja. Ganador 11 y perdedor
	-- 9 o menos, o bien (desde 10-10) exactamente 2 puntos de diferencia.
	-- Si los puntos no son números enteros, `insertar_partido` da el error claro.
	if jsonb_typeof(p_juegos) = 'array' then
		for juego, v_numero in
			select valor, posicion from jsonb_array_elements(p_juegos) with ordinality as j (valor, posicion)
		loop
			if (juego ->> 'a') ~ '^[0-9]{1,2}$' and (juego ->> 'b') ~ '^[0-9]{1,2}$' then
				v_ganador := greatest((juego ->> 'a')::integer, (juego ->> 'b')::integer);
				v_perdedor := least((juego ->> 'a')::integer, (juego ->> 'b')::integer);
				if not ((v_ganador = 11 and v_perdedor <= 9)
					or (v_perdedor >= 10 and v_ganador = v_perdedor + 2)) then
					raise exception 'Jeu %: un jeu arbitré se gagne à 11 points avec 2 points d’écart.',
						v_numero using errcode = '22023';
				end if;
			end if;
		end loop;
	end if;

	return public.insertar_partido(
		p_jugador_a, p_jugador_b, yo,
		(now() at time zone 'Europe/Paris')::date,
		p_formato, p_juegos, p_torneo
	);
end;
$$;

revoke all on function public.registrar_partido_arbitrado(uuid, uuid, text, jsonb, bigint)
	from public, anon;
grant execute on function public.registrar_partido_arbitrado(uuid, uuid, text, jsonb, bigint)
	to authenticated;

-- 5. Confirmar o rechazar: cualquiera de los dos jugadores que no lo registró -------------
-- Igual que en 0008_glicko2.sql salvo la comprobación de quién puede responder.

create or replace function public.responder_partido(p_partido bigint, p_respuesta text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	yo uuid := auth.uid();
	v_partido public.partidos;
begin
	if yo is null then
		raise exception 'Tu dois être connecté pour répondre à un match.' using errcode = '42501';
	end if;

	if p_respuesta is null or p_respuesta not in ('confirmado', 'rechazado') then
		raise exception 'Réponse inconnue.' using errcode = '22023';
	end if;

	select * into v_partido from public.partidos where id = p_partido;
	if not found then
		raise exception 'Ce match n’existe pas.' using errcode = '22023';
	end if;

	-- Quien registró no puede confirmar su propio partido (R2), y nadie de fuera
	-- puede responder por otros. Si arbitró un tercero, vale cualquiera de los dos (R23).
	if yo not in (v_partido.jugador_a, v_partido.jugador_b) then
		raise exception 'Seuls les joueurs du match peuvent le confirmer ou le refuser.'
			using errcode = '42501';
	end if;
	if yo = v_partido.registrado_por then
		raise exception 'Seul ton adversaire peut confirmer ou refuser ce match.'
			using errcode = '42501';
	end if;

	update public.partidos
	set estado = p_respuesta, respondido_en = now()
	where id = p_partido and estado = 'pendiente';

	if not found then
		raise exception 'Ce match a déjà reçu une réponse.' using errcode = '22023';
	end if;

	-- Un partido solo cuenta cuando está confirmado (R1).
	if p_respuesta = 'confirmado' then
		perform public.aplicar_glicko2(p_partido);
	end if;
end;
$$;

revoke all on function public.responder_partido(bigint, text) from public, anon;
grant execute on function public.responder_partido(bigint, text) to authenticated;

commit;
