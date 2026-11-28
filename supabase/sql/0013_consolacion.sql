-- Tarea 2.4: cuadro de consolación (plate), regla R20.
-- Ejecutar una vez en el SQL Editor, después de 0012_partidos_torneo.sql.
--
-- - Los perdedores de primera ronda del cuadro principal juegan la consolación. El
--   perdedor del cruce p (posiciones 2p-1 y 2p) entra en la posición p de la ronda 2
--   de la consolación: la consolación empieza en cuartos (8 plazas) y su ganador
--   ocupa la ronda 5, con las mismas reglas que el cuadro principal.
-- - Un cruce de primera ronda con un exento no tiene perdedor: su plaza de
--   consolación es un exento (jugador `null`).
-- - La consolación solo existe con al menos 2 partidos de verdad en primera ronda
--   (10 inscritos o más): con un solo perdedor no hay nada que jugar.
-- - Un partido no guarda de qué cuadro es: se deduce de las plazas. Dos jugadores se
--   cruzan como mucho una vez en todo el torneo (los dos de un cruce de consolación
--   perdieron en primera ronda, así que no se enfrentaron en el principal).
-- - Glicko-2 no cambia: cuenta cualquier partido confirmado. Los puntos de la
--   clasificación general (tarea 2.5) solo mirarán el cuadro principal.

begin;

-- 1. ¿Dónde se enfrentan dos jugadores? Ahora en cualquiera de los dos cuadros -----------
-- Cambia lo que devuelve (añade `cuadro`), así que hay que borrarla y crearla otra vez.
-- `registrar_partido` (0012) la sigue usando igual: solo lee `ronda` y `cruce`.

drop function if exists public.cruce_en_cuadro(bigint, uuid, uuid);

create function public.cruce_en_cuadro(p_torneo bigint, p_uno uuid, p_otro uuid)
returns table (cuadro text, ronda smallint, cruce integer)
language sql
stable
security definer
set search_path = ''
as $$
	select c1.cuadro, c1.ronda, (c1.posicion + 1) / 2
	from public.cuadros c1
	join public.cuadros c2
		on c2.torneo = c1.torneo and c2.cuadro = c1.cuadro and c2.ronda = c1.ronda
		and c2.posicion <> c1.posicion
		and (c2.posicion + 1) / 2 = (c1.posicion + 1) / 2
	where c1.torneo = p_torneo and c1.ronda <= 4
		and c1.jugador = p_uno and c2.jugador = p_otro;
$$;

revoke all on function public.cruce_en_cuadro(bigint, uuid, uuid)
	from public, anon, authenticated;

-- 2. Resolver los exentos de un cuadro ----------------------------------------------------
-- Ronda a ronda, cada cruce con sus dos plazas decididas y al menos una vacía se
-- resuelve solo: un jugador contra una plaza vacía pasa; dos plazas vacías dejan vacía
-- la siguiente. Antes (0011) solo se hacía al generar el cuadro, porque en el principal
-- todos los exentos se conocen desde el principio. En la consolación no: un exento
-- puede esperar a un perdedor que todavía no se conoce, así que esta función se llama
-- cada vez que se decide una plaza. `on conflict do nothing` la hace repetible: una
-- plaza ya decidida no se toca. Interna: la app no la llama.

create or replace function public.resolver_exentos(p_torneo bigint, p_cuadro text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	r integer;
	p integer;
	filas integer;
	con_jugador integer;
	quien uuid;
begin
	for r in 1..4 loop
		for p in 1..(8 >> (r - 1)) loop
			select count(*), count(jugador), max(jugador::text)::uuid
			into filas, con_jugador, quien
			from public.cuadros
			where torneo = p_torneo and cuadro = p_cuadro and ronda = r
				and posicion in (2 * p - 1, 2 * p);

			if filas = 2 and con_jugador <= 1 then
				insert into public.cuadros (torneo, cuadro, ronda, posicion, jugador)
				values (p_torneo, p_cuadro, r + 1, p, quien)
				on conflict (torneo, cuadro, ronda, posicion) do nothing;
			end if;
		end loop;
	end loop;
end;
$$;

revoke all on function public.resolver_exentos(bigint, text) from public, anon, authenticated;

-- 3. Colocar las plazas de la consolación -------------------------------------------------
-- Mira la primera ronda del principal y decide las plazas de la ronda 2 de la
-- consolación que ya se pueden decidir:
--   - cruce con un exento         → plaza vacía (exento);
--   - cruce con partido confirmado → el perdedor;
--   - cruce aún por jugar          → sin fila todavía.
-- Repetible: las plazas ya decididas no se tocan. Interna: la app no la llama.

create or replace function public.colocar_consolacion(p_torneo bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	reales integer;
begin
	-- Cruces de primera ronda entre dos jugadores (partidos de verdad).
	select count(*) into reales
	from public.cuadros c1
	join public.cuadros c2
		on c2.torneo = c1.torneo and c2.cuadro = c1.cuadro and c2.ronda = c1.ronda
		and c2.posicion = c1.posicion + 1
	where c1.torneo = p_torneo and c1.cuadro = 'principal' and c1.ronda = 1
		and c1.posicion % 2 = 1
		and c1.jugador is not null and c2.jugador is not null;

	-- Con menos de 2 perdedores no hay consolación (R20).
	if reales < 2 then
		return;
	end if;

	insert into public.cuadros (torneo, cuadro, ronda, posicion, jugador)
	select p_torneo, 'consolacion', 2, (c1.posicion + 1) / 2,
		case
			when c1.jugador is null or c2.jugador is null then null
			when pa.ganador = c1.jugador then c2.jugador
			else c1.jugador
		end
	from public.cuadros c1
	join public.cuadros c2
		on c2.torneo = c1.torneo and c2.cuadro = c1.cuadro and c2.ronda = c1.ronda
		and c2.posicion = c1.posicion + 1
	-- El partido confirmado del cruce, si lo hay (solo puede haber uno).
	left join public.partidos pa
		on pa.torneo = c1.torneo and pa.estado = 'confirmado'
		and ((pa.jugador_a = c1.jugador and pa.jugador_b = c2.jugador)
			or (pa.jugador_a = c2.jugador and pa.jugador_b = c1.jugador))
	where c1.torneo = p_torneo and c1.cuadro = 'principal' and c1.ronda = 1
		and c1.posicion % 2 = 1
		and (c1.jugador is null or c2.jugador is null or pa.id is not null)
	on conflict (torneo, cuadro, ronda, posicion) do nothing;

	perform public.resolver_exentos(p_torneo, 'consolacion');
end;
$$;

revoke all on function public.colocar_consolacion(bigint) from public, anon, authenticated;

-- 4. Generar el cuadro: igual que en 0011, y además prepara la consolación ------------------

create or replace function public.generar_cuadro(p_torneo bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	-- Orden clásico de un cuadro de 16 (ver 0011 y src/lib/cuadro.ts, ORDEN_CABEZAS).
	orden constant smallint[] := array[1, 16, 8, 9, 5, 12, 4, 13, 3, 14, 6, 11, 7, 10, 2, 15];
	inscritos integer;
begin
	if not public.es_admin() then
		raise exception 'Seul l’administrateur peut générer le tableau.' using errcode = '42501';
	end if;

	-- Bloquea el torneo: mientras se genera, nadie inscribe ni desinscribe.
	perform 1 from public.torneos where id = p_torneo for update;
	if not found then
		raise exception 'Ce tournoi n’existe pas.' using errcode = '22023';
	end if;

	if exists (select 1 from public.cuadros where torneo = p_torneo and cuadro = 'principal') then
		raise exception 'Le tableau est déjà généré.' using errcode = '22023';
	end if;

	select count(*) into inscritos from public.inscripciones where torneo = p_torneo;
	if inscritos < 2 then
		raise exception 'Il faut au moins 2 inscrits pour générer le tableau.' using errcode = '22023';
	end if;

	-- Ronda 1: cabezas de serie por rating, RD y nombre (R16); los que faltan son
	-- exentos (R18).
	insert into public.cuadros (torneo, cuadro, ronda, posicion, jugador)
	select p_torneo, 'principal', 1, o.posicion, c.jugador
	from unnest(orden) with ordinality as o (cabeza, posicion)
	left join (
		select i.jugador,
			row_number() over (order by j.rating desc, j.rd asc, j.nombre, j.id) as cabeza
		from public.inscripciones i
		join public.jugadores j on j.id = i.jugador
		where i.torneo = p_torneo
	) c on c.cabeza = o.cabeza;

	perform public.resolver_exentos(p_torneo, 'principal');
	-- Los exentos de la consolación ya se conocen; los perdedores llegarán con los
	-- partidos de primera ronda.
	perform public.colocar_consolacion(p_torneo);
end;
$$;

-- 5. Al confirmarse, el ganador avanza en su cuadro y el perdedor de 1.ª ronda va a la -----
--    consolación (mismo trigger que en 0012)

create or replace function public.avanzar_ganador()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_cuadro text;
	v_ronda smallint;
	v_cruce integer;
begin
	select c.cuadro, c.ronda, c.cruce into v_cuadro, v_ronda, v_cruce
	from public.cruce_en_cuadro(new.torneo, new.jugador_a, new.jugador_b) c;
	if not found then
		raise exception 'Ce match ne correspond à aucun match du tableau.' using errcode = '22023';
	end if;

	-- `plaza_unica` impide que se decida dos veces la misma plaza.
	insert into public.cuadros (torneo, cuadro, ronda, posicion, jugador)
	values (new.torneo, v_cuadro, v_ronda + 1, v_cruce, new.ganador);

	-- En la consolación, el ganador puede llegar frente a un exento y pasar solo.
	perform public.resolver_exentos(new.torneo, v_cuadro);

	if v_cuadro = 'principal' and v_ronda = 1 then
		perform public.colocar_consolacion(new.torneo);
	end if;
	return new;
end;
$$;

-- 6. Torneos que ya tienen cuadro: crear su consolación ------------------------------------
-- Coloca los exentos y a los perdedores de los partidos de primera ronda ya confirmados.

do $$
declare
	t bigint;
begin
	for t in select distinct torneo from public.cuadros where cuadro = 'principal' loop
		perform public.colocar_consolacion(t);
	end loop;
end;
$$;

commit;
