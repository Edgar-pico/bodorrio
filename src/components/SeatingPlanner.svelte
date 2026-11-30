
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { Seat, SeatingChange, SeatingPerson, SeatingPlan, SeatingTable, TableShape } from '../lib/seating';
  import { changeDemoSeatingPlan, getDemoSeatingPlan } from '../lib/seating-demo';

  let { demo = false }: { demo?: boolean } = $props();
  let plan = $state<SeatingPlan | null>(null);
  let loading = $state(true);
  let saving = $state(false);
  let error = $state('');
  let success = $state('');
  let tableId = $state('');
  let seatId = $state('');
  let choosingReplacement = $state(false);
  let query = $state('');
  let draftPersonId = $state('');
  let personName = $state('');
  let editorHeading = $state<HTMLHeadingElement>();
  let lastControl: HTMLButtonElement | undefined;

  const squareSeats = [
    [27, 14], [50, 14], [73, 14], [86, 39], [86, 61],
    [73, 86], [50, 86], [27, 86], [14, 61], [14, 39]
  ];

  const peopleById = $derived(new Map<string, SeatingPerson>(
    plan?.people.map((person) => [person.id, person])
  ));
  const allSeats = $derived(plan?.tables.flatMap((table) => table.seats) ?? []);
  const seatedPeople = $derived(new Set(allSeats.flatMap((seat) => seat.personId ? [seat.personId] : [])));
  const occupiedCount = $derived(allSeats.filter((seat) => seat.personId).length);
  const availablePeople = $derived((plan?.people ?? []).filter((person) => !seatedPeople.has(person.id)));
  const searchNeedle = $derived(searchText(query));
  const filteredPeople = $derived(availablePeople.filter((person) => (
    searchText(person.name + ' ' + person.invitationName + ' ' + person.invitationCode).includes(searchNeedle)
  )));
  const selectedTable = $derived(plan?.tables.find((table) => table.id === tableId));
  const selectedSeat = $derived(selectedTable?.seats.find((seat) => seat.id === seatId));
  const draftPerson = $derived(filteredPeople.find((person) => person.id === draftPersonId));

  class ApiError extends Error {
    readonly status: number;

    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  }

  function searchText(value: string) {
    return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLocaleLowerCase('es-MX');
  }

  function occupantName(seat: Seat) {
    if (!seat.personId) return '';
    return seat.personName || peopleById.get(seat.personId)?.name || 'Invitado asignado';
  }

  function invitationLabel(person: SeatingPerson) {
    return person.invitationCode + (person.invitationName === person.name ? '' : ' · ' + person.invitationName);
  }

  function seatPosition(shape: TableShape, index: number, total: number) {
    if (shape === 'square' && total === squareSeats.length) {
      return squareSeats[index];
    }
    const angle = (index / total) * Math.PI * 2 - Math.PI / 2;
    return [50 + 36 * Math.cos(angle), 50 + 36 * Math.sin(angle)];
  }

  async function requestPlan(change?: SeatingChange): Promise<SeatingPlan> {
    if (demo) {
      return change ? changeDemoSeatingPlan(change) : getDemoSeatingPlan();
    }

    let response: Response;
    try {
      response = await fetch('/api/admin/seating', {
        cache: 'no-store',
        ...(change && {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(change)
        })
      });
    } catch {
      throw new Error('No pudimos conectar con el panel de mesas. Intenta de nuevo.');
    }

    if (response.status === 401) {
      window.location.assign('/admin/login');
      throw new Error('La sesión venció.');
    }

    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload) {
      throw new ApiError(payload?.message ?? 'No pudimos completar la operación.', response.status);
    }
    return payload;
  }

  function resetPicker() {
    query = '';
    draftPersonId = '';
    personName = '';
    choosingReplacement = false;
  }

  async function loadPlan() {
    loading = true;
    error = '';
    success = '';
    try {
      plan = await requestPlan();
      resetPicker();
    } catch (reason) {
      error = reason instanceof Error ? reason.message : 'No pudimos cargar el plano.';
    } finally {
      loading = false;
    }
  }

  async function selectTable(table: SeatingTable, seat: Seat | undefined, control: HTMLButtonElement) {
    tableId = table.id;
    seatId = seat?.id ?? '';
    lastControl = control;
    error = '';
    success = '';
    resetPicker();
    await tick();
    editorHeading?.focus({ preventScroll: true });
    if (window.matchMedia('(max-width: 890px)').matches) {
      editorHeading?.closest('.editor')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    } else {
      editorHeading?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }

  async function returnToFloor() {
    tableId = '';
    seatId = '';
    error = '';
    success = '';
    resetPicker();
    await tick();
    lastControl?.focus({ preventScroll: true });
    lastControl?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }

  async function saveChange(change: SeatingChange, message: string) {
    if (saving || loading) return;
    saving = true;
    error = '';
    success = '';
    try {
      plan = await requestPlan(change);
      if (change.action !== 'shape') resetPicker();
      success = message;
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) {
        try {
          plan = await requestPlan();
          resetPicker();
        } catch {
          // Keep the original error visible if refreshing also fails.
        }
      }
      error = reason instanceof Error ? reason.message : 'No pudimos guardar el cambio.';
    } finally {
      saving = false;
    }
    if (success && change.action !== 'shape') {
      await tick();
      editorHeading?.focus({ preventScroll: true });
    }
  }

  function assignPerson(event: SubmitEvent) {
    event.preventDefault();
    if (!selectedSeat || !selectedTable || !draftPerson) return;
    const name = personName.trim();
    if (draftPerson.requiresName && name.length < 2) {
      error = 'Escribe un nombre de al menos dos caracteres.';
      return;
    }
    void saveChange({
      action: 'assign',
      seatId: selectedSeat.id,
      personId: draftPerson.id,
      personName: draftPerson.requiresName ? name : undefined,
      previousPersonId: selectedSeat.personId
    }, (name || draftPerson.name) + ' · Mesa ' + selectedTable.number + ', silla ' + selectedSeat.number + '.');
  }

  function releaseSeat(seat: Seat) {
    if (!seat.personId) return;
    void saveChange({
      action: 'release',
      seatId: seat.id,
      previousPersonId: seat.personId
    }, 'La silla ' + seat.number + ' quedó libre.');
  }

  function setShape(table: SeatingTable, shape: TableShape) {
    if (table.shape === shape) return;
    void saveChange({ action: 'shape', tableId: table.id, shape },
      'Mesa ' + table.number + ' actualizada a ' + (shape === 'round' ? 'redonda.' : 'cuadrada.'));
  }

  function selectPerson() {
    personName = '';
  }

  onMount(() => { void loadPlan(); });
</script>

<main class="seating">
  <header class="page-header">
    <a class="back-link" href="/admin">Invitaciones</a>
    {#if demo}<span class="demo-label">Prueba local</span>{/if}
  </header>

  <section class="intro" aria-labelledby="seating-title">
    <div>
      <h1 id="seating-title">Plano de mesas</h1>
      <p>Selecciona una silla para asignarla a un invitado confirmado a la recepción.</p>
      {#if demo}<p class="demo-note">Invitados ficticios. Los cambios se guardan en este navegador.</p>{/if}
    </div>
    {#if plan}
      <dl class="stats">
        <div><dt>Sillas</dt><dd>{allSeats.length}</dd></div>
        <div><dt>Ocupadas</dt><dd>{occupiedCount}</dd></div>
        <div><dt>Libres</dt><dd>{allSeats.length - occupiedCount}</dd></div>
        <div><dt>Por sentar</dt><dd>{availablePeople.length}</dd></div>
      </dl>
    {/if}
  </section>

  {#if plan}
    {#if !selectedTable && error}
      <p class="notice error" role="alert">{error}</p>
    {/if}
    <div class="workspace">
      <section class="floor" aria-labelledby="floor-heading">
        <div class="floor-header">
          <div>
            <h2 id="floor-heading">Mesas de recepción</h2>
            <p>{plan.tables.length} mesas</p>
          </div>
          <button class="quiet-button refresh" type="button" onclick={loadPlan} disabled={loading || saving}>
            {loading ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
        <ul class="legend" aria-label="Estados de las sillas">
          <li><span class="chair-figure" aria-hidden="true"></span> Libre</li>
          <li><span class="chair-figure occupied" aria-hidden="true"></span> Ocupada</li>
          <li><span class="chair-figure marked" aria-hidden="true"></span> Seleccionada</li>
        </ul>
        <div class="floor-grid">
          {#each plan.tables as table (table.id)}
            {@const tableOccupied = table.seats.filter((seat) => seat.personId).length}
            {@const shapeName = table.shape === 'round' ? 'Redonda' : 'Cuadrada'}
            <div class="table-card" class:active={table.id === tableId} role="group" aria-label={'Mesa ' + table.number + ', ' + shapeName.toLowerCase()}>
              <div class="table-diagram">
                <button
                  class="table-top"
                  class:round={table.shape === 'round'}
                  type="button"
                  aria-label={'Configurar mesa ' + table.number}
                  aria-pressed={table.id === tableId && !seatId}
                  disabled={saving}
                  onclick={(event) => selectTable(table, undefined, event.currentTarget)}
                >
                  <span>Mesa</span>
                  <strong>{table.number}</strong>
                </button>
                {#each table.seats as seat, index (seat.id)}
                  {@const position = seatPosition(table.shape, index, table.seats.length)}
                  {@const name = occupantName(seat)}
                  {@const label = 'Mesa ' + table.number + ', silla ' + seat.number + ', ' + (name || 'libre')}
                  <button
                    class="chair"
                    class:occupied={!!seat.personId}
                    class:marked={seat.id === seatId}
                    type="button"
                    style:left={position[0] + '%'}
                    style:top={position[1] + '%'}
                    aria-label={label}
                    aria-pressed={seat.id === seatId}
                    title={label}
                    disabled={saving}
                    onclick={(event) => selectTable(table, seat, event.currentTarget)}
                  >
                    <span class="chair-figure" aria-hidden="true">{seat.number}</span>
                  </button>
                {/each}
              </div>
              <div class="table-summary">
                <span>{shapeName}</span>
                <span aria-label={tableOccupied + ' de ' + table.seats.length + ' sillas ocupadas'}>{tableOccupied}/{table.seats.length}</span>
              </div>
            </div>
          {/each}
        </div>
      </section>

      <aside class="editor" class:empty={!selectedTable} aria-labelledby="editor-heading">
        {#if selectedTable}
          <div class="editor-top">
            <p id="seating-current-location">Mesa {selectedTable.number}{selectedSeat ? ' · Silla ' + selectedSeat.number : ''}</p>
            <button class="quiet-button return-button" type="button" onclick={returnToFloor} disabled={saving}>Volver al plano</button>
          </div>
        {/if}
        <h2 id="editor-heading" aria-describedby={selectedTable ? 'seating-current-location' : undefined} tabindex="-1" bind:this={editorHeading}>
          {selectedSeat ? 'Asignación de silla' : selectedTable ? 'Forma de la mesa' : 'Elige una silla'}
        </h2>

        {#if selectedTable}
          {#if selectedSeat}
            {#if selectedSeat.personId}
              {@const occupant = peopleById.get(selectedSeat.personId)}
              <div class="occupant">
                <strong>{occupantName(selectedSeat)}</strong>
                {#if occupant}<small>{invitationLabel(occupant)}</small>{/if}
              </div>
              <div class="occupant-actions">
                <button
                  class="quiet-button"
                  type="button"
                  aria-expanded={choosingReplacement}
                  disabled={saving}
                  onclick={() => {
                    if (choosingReplacement) resetPicker();
                    else choosingReplacement = true;
                  }}
                >{choosingReplacement ? 'Cancelar cambio' : 'Cambiar invitado'}</button>
                <button class="quiet-button release-button" type="button" disabled={saving || loading} onclick={() => releaseSeat(selectedSeat!)}>Liberar silla</button>
              </div>
            {/if}

            {#if !selectedSeat.personId || choosingReplacement}
              {#if availablePeople.length}
                <form class="guest-picker" onsubmit={assignPerson}>
                  <label for="seating-search">Buscar invitados confirmados</label>
                  <input
                    id="seating-search"
                    type="search"
                    placeholder="Nombre o código de invitación"
                    bind:value={query}
                    disabled={saving}
                    oninput={() => {
                      draftPersonId = '';
                      personName = '';
                    }}
                  />
                  <fieldset class="guest-results" disabled={saving}>
                    <legend>Invitados disponibles</legend>
                    {#if filteredPeople.length}
                      <div class="guest-options">
                        {#each filteredPeople as person (person.id)}
                          <label class="guest-option" class:chosen={person.id === draftPersonId}>
                            <input type="radio" name="seating-person" value={person.id} bind:group={draftPersonId} onchange={selectPerson} />
                            <span>
                              <strong>{person.name}</strong>
                              <small>{invitationLabel(person)}</small>
                            </span>
                          </label>
                        {/each}
                      </div>
                    {:else}
                      <p class="muted">No hay resultados para esta búsqueda.</p>
                    {/if}
                  </fieldset>
                  {#if draftPerson?.requiresName}
                    <label for="seating-person-name">Nombre de la persona</label>
                    <input id="seating-person-name" name="personName" type="text" autocomplete="off" bind:value={personName} minlength="2" maxlength="120" required disabled={saving} />
                  {/if}
                  <button class="save-button" type="submit" disabled={loading || saving || !draftPerson || (draftPerson.requiresName && personName.trim().length < 2)}>
                    {saving ? 'Guardando…' : selectedSeat.personId ? 'Confirmar cambio' : 'Asignar silla'}
                  </button>
                </form>
              {:else}
                <p class="muted">No hay invitados confirmados pendientes de asignar.</p>
              {/if}
            {/if}
          {/if}

          <fieldset class="shape-settings" disabled={saving || loading}>
            {#if selectedSeat}<legend>Forma de la mesa</legend>{/if}
            <div>
              <button class="quiet-button" type="button" aria-pressed={selectedTable.shape === 'round'} onclick={() => setShape(selectedTable!, 'round')}>
                <span class="shape-preview shape-round" aria-hidden="true"></span> Redonda
              </button>
              <button class="quiet-button" type="button" aria-pressed={selectedTable.shape === 'square'} onclick={() => setShape(selectedTable!, 'square')}>
                <span class="shape-preview" aria-hidden="true"></span> Cuadrada
              </button>
            </div>
          </fieldset>
        {:else}
          <p class="muted">Haz clic en una silla numerada para ver su asignación o en el centro de una mesa para cambiar su forma.</p>
        {/if}

        {#if selectedTable && error}<p class="notice error" role="alert">{error}</p>{/if}
        <div role="status">{#if success}<p class="notice success">{success}</p>{/if}</div>
      </aside>
    </div>
  {:else if loading}
    <p class="notice" role="status">Cargando plano de mesas…</p>
  {:else}
    <div class="load-error">
      <p class="notice error" role="alert">{error}</p>
      <button class="quiet-button" type="button" onclick={loadPlan}>Reintentar</button>
    </div>
  {/if}
</main>

<style>
  .seating {
    --line: #ddd8cb;
    --surface: #fffdf8;
    --seat-fill: #fffcf5;
    --seat-edge: #8b897b;
    --seat-ink: #514f45;
    --selected-fill: #e8cb91;
    --selected-edge: #8a642a;
    --selected-ink: #472f13;
    width: min(1440px, 100%);
    margin-inline: auto;
    padding: 1.5rem clamp(.75rem, 2.5vw, 2.75rem) 3rem;
    color: var(--ink);
  }

  .page-header, .floor-header, .editor-top, .table-summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: .65rem;
  }

  .page-header {
    padding-bottom: 1rem;
    border-bottom: 1px solid #d4cdbd;
  }

  .back-link, .demo-label {
    font-size: .8rem;
    font-weight: 700;
  }

  .back-link {
    display: inline-flex;
    align-items: center;
    gap: .45rem;
    min-height: 32px;
    color: var(--sage-dark);
    text-decoration: none;
  }

  .back-link:hover { text-decoration: underline; }
  .demo-label {
    padding: .32rem .6rem;
    border: 1px solid #d3bf96;
    border-radius: .3rem;
    background: #f6ebd1;
    color: #624a25;
  }

  .intro {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: end;
    gap: 1.25rem 2rem;
    padding: clamp(1.4rem, 3.6vw, 2.8rem) 0 1.5rem;
  }

  h1, h2 { margin: 0; color: var(--sage-dark); font-family: var(--serif); font-weight: 400; line-height: 1.08; }
  h1 { font-size: clamp(2.6rem, 5.3vw, 4.3rem); letter-spacing: -.045em; }
  h2 { font-size: 1.6rem; letter-spacing: -.025em; }

  .intro p { margin-top: .65rem; color: var(--muted); font-size: .92rem; line-height: 1.55; }
  .intro .demo-note { margin-top: .24rem; color: #624a25; font-size: .78rem; }

  .stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    min-width: min(360px, 100%);
    border: 1px solid var(--line);
    border-radius: .5rem;
    background: var(--surface);
  }

  .stats > div {
    display: flex;
    flex-direction: column-reverse;
    gap: .15rem;
    padding: .7rem .5rem;
    text-align: center;
  }

  .stats > div + div { border-left: 1px solid var(--line); }
  .stats dd { color: var(--sage-dark); font-family: var(--serif); font-size: 1.8rem; font-variant-numeric: tabular-nums; line-height: 1; }
  .stats dt { color: var(--muted); font-size: .7rem; font-weight: 650; }

  .workspace {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(285px, 325px);
    grid-template-areas: "floor editor";
    align-items: start;
    gap: 1rem;
  }

  .floor, .editor {
    min-width: 0;
    border: 1px solid var(--line);
    border-radius: .7rem;
    background: var(--surface);
    box-shadow: 0 4px 18px rgba(47, 44, 31, .05);
  }

  .floor { grid-area: floor; padding: clamp(.55rem, 1.5vw, 1.2rem); }

  .floor-header { padding: .2rem .15rem 0; }
  .floor-header p { margin-top: .3rem; color: var(--muted); font-size: .78rem; }
  .quiet-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: .35rem;
    min-height: 36px;
    padding: .38rem .65rem;
    border: 1px solid #cfcabd;
    border-radius: .35rem;
    background: transparent;
    color: var(--sage-dark);
    font-size: .75rem;
    font-weight: 700;
    text-align: center;
  }
  .quiet-button:hover:enabled { border-color: #8b946f; background: #f0f1e9; }
  button { cursor: pointer; }
  button:disabled { cursor: default; opacity: .58; }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: .5rem 1rem;
    align-items: center;
    margin: .8rem 0 1rem;
    padding: .65rem .15rem .1rem;
    border-top: 1px solid var(--line);
    list-style: none;
  }

  .legend li { display: inline-flex; align-items: center; gap: .4rem; color: var(--muted); font-size: .7rem; }
  .legend .chair-figure { width: 15px; height: 13px; margin-top: -2px; }

  .floor-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(151px, 1fr));
    gap: .65rem;
  }

  .table-card {
    min-width: 0;
    padding: .15rem .35rem .55rem;
    border: 1px solid #e8e2d6;
    border-radius: .55rem;
    background: #f8f5ee;
  }

  .table-card.active { border-color: #a58146; background: #fff7e6; }
  .table-diagram { position: relative; width: min(100%, 162px); aspect-ratio: 1; margin-inline: auto; }

  .table-top {
    position: absolute;
    inset: 28%;
    display: grid;
    place-content: center;
    padding: 0;
    border: 1px solid #a59473;
    border-radius: .5rem;
    background: #e8deca;
    box-shadow: inset 0 0 0 3px rgba(255, 255, 255, .43), 0 2px 2px #54452415;
    color: #564529;
    text-align: center;
  }

  .table-top.round { border-radius: 50%; }
  .table-top:hover:enabled, .table-top[aria-pressed="true"] {
    border-color: #9a7438;
    background: #ead3a7;
  }
  .table-top span { font-size: .59rem; font-weight: 650; line-height: 1.2; }
  .table-top strong { font-family: var(--serif); font-weight: 400; font-size: clamp(1.25rem, 2.4vw, 1.7rem); line-height: 1.1; }

  .chair {
    position: absolute;
    z-index: 1;
    display: grid;
    width: 34px;
    height: 34px;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: .25rem;
    background: transparent;
    transform: translate(-50%, -50%);
  }

  .chair-figure {
    position: relative;
    display: grid;
    width: 23px;
    height: 20px;
    place-items: center;
    margin-top: -3px;
    border: 1px solid var(--seat-edge);
    border-radius: 5px 5px 2px 2px;
    background: var(--seat-fill);
    color: var(--seat-ink);
    font-size: .65rem;
    font-weight: 750;
    line-height: 1;
  }

  .chair-figure::after {
    position: absolute;
    inset: auto -2px -3px;
    height: 4px;
    border: 1px solid var(--seat-edge);
    border-radius: 2px;
    background: var(--seat-fill);
    content: "";
  }

  .chair:is(.occupied, .marked, :hover) { z-index: 2; }
  .occupied { --seat-fill: #49634e; --seat-edge: #304c37; --seat-ink: #fff; }
  .marked, .chair:not(.occupied):hover:enabled {
    --seat-fill: var(--selected-fill);
    --seat-edge: var(--selected-edge);
    --seat-ink: var(--selected-ink);
  }
  .chair.occupied:hover:enabled { filter: brightness(1.15); }
  .chair.marked .chair-figure { box-shadow: 0 0 0 2px #8a642a26; }

  .table-summary {
    gap: .2rem;
    padding: 0 .3rem;
    color: var(--muted);
    font-size: .7rem;
    line-height: 1.3;
  }
  .table-summary span + span { color: var(--sage-dark); font-weight: 750; font-variant-numeric: tabular-nums; }

  .editor {
    position: sticky;
    top: .8rem;
    grid-area: editor;
    max-height: calc(100dvh - 1.6rem);
    overflow-y: auto;
    scroll-margin-top: .8rem;
    padding: 1rem;
    border-top: 3px solid #829075;
  }

  .editor h2 { scroll-margin-top: 1rem; }
  .editor h2:focus { outline: none; }
  .editor-top { margin-bottom: .5rem; }
  .editor-top p { color: #74572b; font-size: .78rem; font-weight: 750; }
  .return-button { min-height: 30px; font-size: .69rem; }
  .muted { margin-top: .65rem; color: var(--muted); font-size: .82rem; line-height: 1.55; }
  .occupant {
    display: grid;
    gap: .2rem;
    margin-top: .8rem;
    padding: .65rem .75rem;
    border: 1px solid #d1dfcf;
    border-radius: .4rem;
    background: #eef4eb;
    color: #35543c;
    overflow-wrap: anywhere;
  }
  .occupant strong { font-size: .9rem; }
  .occupant small, .guest-option small { font-size: .7rem; line-height: 1.35; }
  .occupant-actions { display: flex; flex-wrap: wrap; gap: .4rem; margin-top: .55rem; }
  .release-button { color: #743b32; }

  .guest-picker { display: grid; gap: .48rem; margin-top: .85rem; }
  .guest-picker > label, .guest-results legend, .shape-settings legend {
    color: var(--sage-dark);
    font-size: .75rem;
    font-weight: 750;
  }

  .guest-picker input:not([type="radio"]) {
    width: 100%;
    min-width: 0;
    min-height: 39px;
    padding: .5rem .65rem;
    border: 1px solid #cfcabd;
    border-radius: .35rem;
    background: #fff;
    font-size: .82rem;
  }
  .guest-picker input::placeholder { color: #6c685d; }
  fieldset { min-width: 0; }
  .guest-results legend { margin: .2rem 0 .35rem; }
  .guest-results .muted { margin: 0; }

  .guest-options {
    max-height: 11rem;
    overflow-y: auto;
    border: 1px solid var(--line);
    border-radius: .35rem;
    overscroll-behavior: contain;
  }
  .guest-option {
    display: flex;
    align-items: start;
    gap: .55rem;
    padding: .53rem .58rem;
    color: var(--sage-dark);
    cursor: pointer;
  }
  .guest-option + .guest-option { border-top: 1px solid var(--line); }
  .guest-option:hover { background: #f5f2e9; }
  .guest-option.chosen { background: #e9efe4; }
  .guest-option:focus-within { outline: 2px solid #8a642a; outline-offset: -2px; }
  .guest-option input { flex: none; margin: .13rem 0 0; accent-color: var(--sage-dark); }
  .guest-option > span { display: grid; gap: .12rem; min-width: 0; overflow-wrap: anywhere; }
  .guest-option strong { font-size: .79rem; line-height: 1.25; }
  .guest-option small { color: var(--muted); }

  .save-button {
    min-height: 39px;
    margin-top: .15rem;
    padding: .5rem .7rem;
    border: 1px solid #3c493b;
    border-radius: .35rem;
    background: var(--sage-dark);
    color: white;
    font-size: .82rem;
    font-weight: 750;
  }
  .save-button:hover:enabled { background: #354036; }

  .shape-settings { margin-top: .8rem; }
  .shape-settings legend { margin-bottom: .38rem; }
  .shape-settings > div { display: grid; grid-template-columns: 1fr 1fr; gap: .4rem; }
  .shape-settings button[aria-pressed="true"] { border-color: #7f906f; background: #eaf0e4; }
  .shape-preview { width: 12px; height: 12px; border: 1px solid; border-radius: 2px; }
  .shape-round { border-radius: 50%; }

  .notice { margin: .65rem 0 0; padding: .65rem .75rem; border: 1px solid var(--line); border-radius: .35rem; background: var(--surface); font-size: .8rem; line-height: 1.45; }
  .notice.error { border-color: #dec0b8; background: #fbefe9; color: #743b32; }
  .notice.success { border-color: #cadac7; background: #edf4e9; color: #35543c; }
  .seating > .notice.error { margin: 0 0 .8rem; }
  .load-error button { margin-top: .65rem; }

  :is(a, button, input):focus-visible { outline: 2px solid #866127; outline-offset: 2px; }

  @media (max-width: 890px) {
    .intro { grid-template-columns: 1fr; gap: .9rem; }
    .stats { max-width: 420px; }
    .workspace { grid-template-columns: minmax(0, 1fr); grid-template-areas: "editor" "floor"; }
    .editor { position: relative; top: auto; max-height: none; overflow-y: visible; }
    .editor.empty { display: none; }
  }

  @media (max-width: 480px) {
    .seating { padding-top: .8rem; }
    .floor-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .38rem; }
    .table-card { padding-inline: .17rem; }
    .table-summary { padding-inline: .23rem; }
    .floor-header h2 { font-size: 1.3rem; }
  }
</style>
