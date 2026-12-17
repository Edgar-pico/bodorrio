
<script lang="ts">
  import { receptionRoomName } from '../lib/wedding-config';
  import { onMount, tick } from 'svelte';
  import ReceptionDownload from './ReceptionDownload.svelte';
  import SalonFloor from './SalonFloor.svelte';
  import { samePosition, type TablePosition } from '../lib/salon-layout';
  import { boundServicePosition, buffetColors, headTableColors, sameServicePosition, serviceSizeFor, type ServiceArea, type ServicePosition } from '../lib/service-areas';
  import type { RenumberChange, Seat, SeatingChange, SeatingPerson, SeatingPlan, SeatingTable, TableShape } from '../lib/seating';
  import { changeDemoSeatingPlan, getDemoSeatingPlan } from '../lib/seating-demo';

  let { demo = false }: { demo?: boolean } = $props();
  let plan = $state<SeatingPlan | null>(null);
  let loading = $state(true);
  let saving = $state(false);
  let error = $state('');
  let success = $state('');
  let moveNotice = $state(false);
  let rotationNotice = $state(false);
  let tableId = $state('');
  let areaId = $state('');
  let preview = $state<{ id: string; position: ServicePosition } | null>(null);
  let seatId = $state('');
  const tableNumbers = Array.from({ length: 20 }, (_, i) => i + 1);
  let numberDraft = $state<RenumberChange | null>(null);
  let numberNotice = $state(false);
  let choosingReplacement = $state(false);
  let query = $state('');
  let draftPersonId = $state('');
  let personName = $state('');
  let editorHeading = $state<HTMLHeadingElement>();
  let lastControl: HTMLButtonElement | undefined;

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
  const selectedArea = $derived(plan?.areas.find(area => area.id === areaId));
  const displayedAreas = $derived((plan?.areas ?? []).map(area =>
    preview?.id === area.id ? { ...area, position: preview.position } : area
  ));
  const floorLocked = $derived(loading || saving || preview !== null);
  const angle = $derived(preview?.position.rotation ?? selectedArea?.position?.rotation ?? 0);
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
    numberDraft = null;
    numberNotice = false;
    rotationNotice = false;
    preview = null;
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
    areaId = '';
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

  async function selectArea(area: ServiceArea, control: HTMLButtonElement) {
    areaId = area.id;
    tableId = '';
    seatId = '';
    error = '';
    success = '';
    resetPicker();
    lastControl = control;
    await tick();
    control.focus({ preventScroll: true });
    control.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    if (window.matchMedia('(max-width: 890px)').matches) {
      editorHeading?.closest('.editor')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }

  async function returnToFloor() {
    areaId = '';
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
    numberNotice = change.action === 'renumber';
    if (!numberNotice) numberDraft = null;
    rotationNotice = change.action === 'move-area' && preview?.id === change.areaId;
    moveNotice = !rotationNotice && (change.action === 'move' || change.action === 'move-area');
    error = '';
    success = '';
    try {
      const next = await requestPlan(change);
      if (change.action === 'move-area') {
        const saved = next.areas?.find(item => item.id === change.areaId)?.position;
        if (!saved || !sameServicePosition(saved, change.position)) {
          throw new Error('El servidor devolvió otra posición o ángulo. Verifica que se publicó la actualización completa y que Supabase tiene la columna rotation_deg.');
        }
        preview = null;
      }
      if (change.action === 'renumber') {
        const selected = next.tables.find(t => t.number === change.newNumber);
        const other = next.tables.find(t => t.number === change.expectedNumber);
        if (selected?.id !== change.tableId || (other?.id ?? null) !== change.otherTableId) {
          throw new ApiError('La numeración del plano ha cambiado. Revisa ambas mesas antes de volver a intentar.', 409);
        }
        numberDraft = null;
      }
      plan = next;
      if (change.action === 'assign' || change.action === 'release') resetPicker();
      success = message;
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) {
        try {
          plan = await requestPlan();
          if (rotationNotice && preview) {
            // Preserve the requested angle, never the other editor's old center.
            const current = plan.areas.find(item => item.id === preview?.id);
            if (current) previewAngle(current, preview.position.rotation);
            else resetPicker();
          } else {
            resetPicker();
          }
        } catch {
          // Keep the original error visible if refreshing also fails.
        }
      }
      numberNotice = change.action === 'renumber';
      error = reason instanceof Error ? reason.message : 'No pudimos guardar el cambio.';
    } finally {
      saving = false;
    }
    if (success && (change.action === 'assign' || change.action === 'release')) {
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

  function chooseNumber(newNumber: number) {
    if (!plan || !selectedTable || loading || saving) return;
    error = '';
    success = '';
    numberNotice = false;
    numberDraft = newNumber === selectedTable.number ? null : {
      action: 'renumber',
      tableId: selectedTable.id,
      expectedNumber: selectedTable.number,
      newNumber,
      otherTableId: plan.tables.find(item => item.number === newNumber)?.id ?? null
    };
  }

  function confirmNumber() {
    if (!numberDraft || numberDraft.tableId !== tableId) return;
    const { expectedNumber, newNumber, otherTableId } = numberDraft;
    void saveChange(numberDraft, otherTableId
      ? 'Listo. La mesa ' + expectedNumber + ' ahora es la ' + newNumber + ' y la ' + newNumber + ' ahora es la ' + expectedNumber + '.'
      : 'La mesa ' + expectedNumber + ' ahora es la ' + newNumber + '.');
  }

  function setShape(table: SeatingTable, shape: TableShape) {
    if (table.shape === shape) return;
    void saveChange({ action: 'shape', tableId: table.id, shape },
      'Mesa ' + table.number + ' actualizada a ' + (shape === 'round' ? 'redonda.' : 'cuadrada.'));
  }

  async function moveItem(item: SeatingTable | ServiceArea, position: TablePosition, previousPosition: TablePosition | null) {
    if ('home' in item) {
      const next = boundServicePosition(position.x, position.y, item.position?.rotation ?? 0, serviceSizeFor(item));
      await saveChange({ action: 'move-area', areaId: item.id, position: next, previousPosition: item.position },
        'Posición guardada · ' + item.name);
    } else {
      await saveChange({ action: 'move', tableId: item.id, position, previousPosition },
        'Posición guardada · Mesa ' + item.number);
    }
  }

  function shiftArea(area: ServiceArea, dx: number, dy: number) {
    const origin = area.position ?? area.home;
    const position = boundServicePosition(origin.x + dx, origin.y + dy, area.position?.rotation ?? 0, serviceSizeFor(area));
    if (!samePosition(position, origin)) void moveItem(area, position, area.position);
  }

  // Slider input is local. Persist only the final angle on release, with the center
  // adjusted just enough to stay on the map when rotating close to an edge.
  function previewAngle(area: ServiceArea, degrees: number) {
    error = '';
    success = '';
    moveNotice = false;
    rotationNotice = true;
    const center = area.position ?? area.home;
    const position = boundServicePosition(center.x, center.y, degrees, serviceSizeFor(area));
    preview = { id: area.id, position };
    return position;
  }

  function discardRotation() {
    preview = null;
    rotationNotice = false;
    error = '';
    success = '';
  }

  async function rotateArea(area: ServiceArea, degrees: number) {
    if (saving || loading || area.id !== areaId || !Number.isFinite(degrees)) return;
    const position = previewAngle(area, degrees);
    if (position.rotation === (area.position?.rotation ?? 0)) {
      discardRotation();
      return;
    }
    await saveChange({ action: 'move-area', areaId: area.id, position, previousPosition: area.position },
      'Giro guardado · ' + area.name + ' · ' + position.rotation + '°');
  }

  function finishSlider(area: ServiceArea) {
    // Some touch browsers finish without a change event. Give the native
    // event the first chance, then submit once if this preview is still active.
    const draft = preview;
    if (!draft) return;
    requestAnimationFrame(() => {
      if (!saving && preview === draft && !error) void rotateArea(area, draft.position.rotation);
    });
  }

  function selectPerson() {
    personName = '';
  }

  onMount(() => { void loadPlan(); });
</script>

<main class="seating">
  <header class="page-header">
    <a class="back-link" href="/admin">Invitaciones</a>
    {#if demo}<span class="demo-label">Prueba local</span>
    {:else}<div class="report-actions"><a class="back-link" href="/planner">Wedding planner</a><ReceptionDownload /></div>{/if}
  </header>

  <section class="intro" aria-labelledby="seating-title">
    <div>
      <h1 id="seating-title">Plano de mesas</h1>
      <p>Acomoda las mesas, gira los rectángulos y asigna los lugares de tus invitados confirmados.</p>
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
    {#if !selectedTable && error && !moveNotice && !rotationNotice}
      <p class="notice error" role="alert">{error}</p>
    {/if}
    <div class="workspace">
      <section class="floor" aria-labelledby="floor-heading">
        <div class="floor-header">
          <div>
            <h2 id="floor-heading">{receptionRoomName}</h2>
            <select class="table-picker" aria-label="Elegir mesa o zona de servicio" value={tableId || areaId}
              onchange={(event) => {
                const id = event.currentTarget.value;
                if (!id) { void returnToFloor(); return; }
                const area = plan?.areas.find(item => item.id === id);
                const control = document.getElementById((area ? 'map-area-' : 'map-table-') + id);
                if (!(control instanceof HTMLButtonElement)) return;
                if (area) { selectArea(area, control); return; }
                const table = plan?.tables.find(item => item.id === id);
                if (table) void selectTable(table, undefined, control);
              }} disabled={floorLocked}>
              <option value="">{plan.tables.length} mesas · {plan.areas.length} zonas</option>
              {#each plan.areas.filter(a => a.isHeadTable) as area (area.id)}
                <option value={area.id}>{area.name}</option>
              {/each}
              <optgroup label="Mesas de invitados">
                {#each plan.tables as table (table.id)}
                  <option value={table.id}>Mesa {table.number}</option>
                {/each}
              </optgroup>
              <optgroup label="Mesas de buffet">
                {#each plan.areas.filter(a => a.isBuffet) as area (area.id)}
                  <option value={area.id}>{area.name}</option>
                {/each}
              </optgroup>
              <optgroup label="Zonas de servicio">
                {#each plan.areas.filter(a => !a.isHeadTable && !a.isBuffet) as area (area.id)}
                  <option value={area.id}>{area.name}</option>
                {/each}
              </optgroup>
            </select>
          </div>
          <button class="quiet-button refresh" type="button" onclick={loadPlan} disabled={floorLocked}>
            {loading ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
        <ul class="legend" aria-label="Sillas y zonas del croquis">
          <li><span class="chair-figure" aria-hidden="true"></span> Libre</li>
          <li><span class="chair-figure occupied" aria-hidden="true"></span> Ocupada</li>
          <li><span class="chair-figure marked" aria-hidden="true"></span> Seleccionada</li>
          <li><span class="service-key" aria-hidden="true"></span> Zona de servicio</li>
          <li><span class="service-key buffet-key" style:background={buffetColors.fill} aria-hidden="true"></span> Buffetera</li>
          <li><span class="service-key" style:background={headTableColors.fill} aria-hidden="true"></span> Mesa principal</li>
        </ul>
        <SalonFloor tables={plan.tables} areas={displayedAreas} {areaId} {tableId} swapTargetId={numberDraft?.otherTableId ?? undefined} {seatId} busy={floorLocked}
          {occupantName} onselect={selectTable} onarea={selectArea} onmove={moveItem} />
        <div role="status">
          {#if moveNotice && saving}<p class="map-status">Guardando posición…</p>
          {:else if moveNotice && success}<p class="map-status">{success}</p>{/if}
        </div>
        {#if moveNotice && error}<p class="notice error" role="alert">{error}</p>{/if}
      </section>

      <aside class="editor" class:empty={!selectedTable && !selectedArea} aria-labelledby="editor-heading">
        {#if selectedTable || selectedArea}
          <div class="editor-top">
            <p id="seating-current-location">{#if selectedTable}Mesa {selectedTable.number}{selectedSeat ? ' · Silla ' + selectedSeat.number : ''}{:else if selectedArea?.isHeadTable}Mesa de honor{:else if selectedArea?.isBuffet}Mesa de buffet{:else}Zona de servicio{/if}</p>
            <button class="quiet-button return-button" type="button" onclick={returnToFloor} disabled={floorLocked}>Volver al plano</button>
          </div>
        {/if}
        <h2 id="editor-heading" aria-describedby={selectedTable || selectedArea ? 'seating-current-location' : undefined} tabindex="-1" bind:this={editorHeading}>
          {selectedArea ? selectedArea.name : selectedSeat ? 'Asignación de silla' : selectedTable ? 'Lugares de la mesa' : 'Asignación de lugares'}
        </h2>

        {#if selectedArea}
          {@const area = selectedArea}
          <section class="rotation" aria-label={'Girar ' + area.name}>
            <div class="rotation-header">
              <label for="angle-slider">Giro</label>
              <div class="angle-value">
                <input type="number" min="0" max="359" step="1" inputmode="numeric" value={angle}
                  aria-label="Ángulo en grados" disabled={saving || loading}
                  onkeydown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                  onchange={(event) => {
                    const field = event.currentTarget;
                    if (field.value === '' || !field.validity.valid) { field.value = String(angle); return; }
                    void rotateArea(area, field.valueAsNumber);
                  }} />
                <span aria-hidden="true">°</span>
              </div>
              <button type="button" class="reset-angle" disabled={saving || loading || angle === 0}
                onclick={() => rotateArea(area, 0)}>Volver a 0°</button>
            </div>
            <input id="angle-slider" type="range" min="0" max="359" step="1" value={angle}
              aria-valuetext={angle + ' grados'} disabled={saving || loading}
              oninput={(event) => previewAngle(area, event.currentTarget.valueAsNumber)}
              onpointerup={() => finishSlider(area)}
              onchange={(event) => rotateArea(area, event.currentTarget.valueAsNumber)} />
            <div class="turns">
              {#each [-90, -15, 15, 90] as turn}
                <button type="button" class="quiet-button" disabled={saving || loading}
                  aria-label={'Girar ' + Math.abs(turn) + ' grados a la ' + (turn < 0 ? 'izquierda' : 'derecha')}
                  onclick={() => rotateArea(area, angle + turn)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true" class:reverse={turn < 0}>
                    <path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7" />
                  </svg>
                  {Math.abs(turn)}°
                </button>
              {/each}
            </div>
            <div class="rotation-feedback" role="status">
              {#if rotationNotice && saving}
                Guardando giro de {angle}°…
              {:else if rotationNotice && success}
                {success}
              {:else if preview && !error}
                Vista previa · {angle}°
              {/if}
            </div>
            {#if preview && !saving}
              {#if error}
                <p class="rotation-error" role="alert"><strong>Giro de {angle}° pendiente.</strong> {error}</p>
              {/if}
              <div class="rotation-actions">
                <button type="button" class="quiet-button" onclick={() => rotateArea(area, angle)}>
                  {error ? 'Reintentar' : 'Guardar giro'}
                </button>
                <button type="button" class="quiet-button" onclick={discardRotation}>Descartar</button>
              </div>
            {/if}
          </section>
          <p class="position-label">Posición</p>
          <div class="area-controls" role="group" aria-label={'Mover ' + area.name}>
            <button class="quiet-button" type="button" aria-label="Mover a la izquierda" disabled={floorLocked} onclick={() => shiftArea(area, -5, 0)}>←</button>
            <button class="quiet-button" type="button" aria-label="Mover hacia arriba" disabled={floorLocked} onclick={() => shiftArea(area, 0, -5)}>↑</button>
            <button class="quiet-button" type="button" aria-label="Mover hacia abajo" disabled={floorLocked} onclick={() => shiftArea(area, 0, 5)}>↓</button>
            <button class="quiet-button" type="button" aria-label="Mover a la derecha" disabled={floorLocked} onclick={() => shiftArea(area, 5, 0)}>→</button>
          </div>
          <button class="quiet-button" type="button" disabled={floorLocked || samePosition(area.position ?? area.home, area.home)}
            onclick={() => moveItem(area, area.home, area.position)}>Restablecer posición inicial</button>
        {:else if selectedTable}
          <section class="renumber" aria-label="Numeración de la mesa">
            <div class="number-row">
              <label for="table-number">Cambiar número</label>
              <select id="table-number" disabled={saving || loading}
                value={numberDraft?.newNumber ?? selectedTable.number}
                onchange={(event) => chooseNumber(Number(event.currentTarget.value))}>
                {#each tableNumbers as number}
                  <option value={number}>Mesa {number}</option>
                {/each}
              </select>
            </div>
            {#if numberDraft}
              <div class="number-preview" aria-live="polite">
                <strong>Mesa {numberDraft.expectedNumber}</strong>
                <span aria-hidden="true">{numberDraft.otherTableId ? '⇄' : '→'}</span>
                <strong class="new-number">Mesa {numberDraft.newNumber}</strong>
              </div>
              <p>{numberDraft.otherTableId
                ? 'Se intercambian los números. Ambas mesas y sus invitados se quedan en su lugar.'
                : 'Solo cambia el número. La mesa y sus invitados se quedan en su lugar.'}</p>
              <div class="number-actions">
                <button type="button" class="save-button" disabled={loading || saving} onclick={confirmNumber}>
                  {saving ? 'Guardando…' : numberDraft.otherTableId ? 'Intercambiar números' : 'Guardar número'}
                </button>
                <button type="button" class="quiet-button" disabled={loading || saving}
                  onclick={() => chooseNumber(selectedTable!.number)}>Cancelar</button>
              </div>
            {/if}
            {#if numberNotice && error}<p class="notice error" role="alert">{error}</p>{/if}
            {#if numberNotice && success}<p class="notice success" role="status">{success}</p>{/if}
          </section>
          <div class="seat-list" role="group" aria-label={'Sillas de la mesa ' + selectedTable.number}>
            {#each selectedTable.seats as seat (seat.id)}
              <button type="button" class:occupied={!!seat.personId} class:marked={seatId === seat.id}
                aria-label={'Silla ' + seat.number + ', ' + (occupantName(seat) || 'libre')}
                aria-pressed={seatId === seat.id} title={occupantName(seat) || 'Libre'}
                disabled={loading || saving} onclick={() => {
                  seatId = seat.id;
                  resetPicker();
                  error = '';
                  success = '';
                }}>{seat.number}</button>
            {/each}
          </div>
          {#if selectedSeat}
            {#if selectedSeat.personId}
              {@const occupant = peopleById.get(selectedSeat.personId)}
              <div class="occupant">
                <strong>{occupantName(selectedSeat)}</strong>
                {#if occupant}<small>{invitationLabel(occupant)}</small>{/if}
              </div>
              {#if occupant?.requiresName}
                {#key selectedSeat.id + ':' + (selectedSeat.personName || '')}
                  <form class="guest-picker" onsubmit={(event) => {
                    event.preventDefault();
                    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim();
                    if (name.length < 2 || !selectedSeat?.personId) return;
                    void saveChange({action:'assign',seatId:selectedSeat.id,personId:selectedSeat.personId,
                      previousPersonId:selectedSeat.personId,personName:name}, 'Nombre de la silla actualizado.');
                  }}>
                    <label for="seat-name">Nombre del invitado en esta silla</label>
                    <input id="seat-name" name="name" value={selectedSeat.personName ?? ''} minlength="2" maxlength="120" required disabled={saving} />
                    <button class="quiet-button" type="submit" disabled={saving || loading}>Guardar nombre</button>
                  </form>
                {/key}
              {/if}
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
            <legend>Forma de la mesa</legend>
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
          <p class="muted">Selecciona una mesa para cambiar su número, ajustar su forma o asignar sillas. Elige la mesa principal, una buffetera o una zona de servicio para moverla o girarla.</p>
        {/if}

        {#if selectedTable && error && !moveNotice && !numberNotice}<p class="notice error" role="alert">{error}</p>{/if}
        <div role="status">{#if success && !moveNotice && !numberNotice && !rotationNotice}<p class="notice success">{success}</p>{/if}</div>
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

  .page-header, .floor-header, .editor-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: .65rem;
  }

  .report-actions { display:flex; flex-wrap:wrap; align-items:center; gap:.8rem; }
  .page-header {
    flex-wrap:wrap;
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

  .floor-header { padding: .2rem .15rem 0; flex-wrap: wrap; }
  .floor-header > div { min-width: 0; }
  .service-key { width: 24px; height: 11px; border-radius: 2px; background: #315a55; }
  .buffet-key { height: 7px; }
  .rotation { margin: .9rem 0 .8rem; padding: .7rem; background: #f3f5ee; border: 1px solid #d8dfd0; border-radius: .55rem; }
  .rotation-header, .angle-value { display: flex; align-items: center; gap: .5rem; }
  .angle-value { gap: .1rem; font-weight: 650; color: var(--sage-dark); }
  .angle-value input { width: 3.6rem; min-height: 32px; padding: .15rem .2rem; color: var(--sage-dark); text-align: center;
    background: #fffefb; border: 1px solid #cccdbf; border-radius: .35rem; font: 650 .9rem var(--sans); }
  .rotation label, .position-label { color: var(--sage-dark); font-size: .8rem; font-weight: 700; }
  .reset-angle { margin-left: auto; color: var(--sage-dark); font-size: .75rem; font-weight: 650; padding: .4rem .1rem; }
  .reset-angle:hover:enabled { text-decoration: underline; }
  .rotation input[type=range] { display: block; margin: .15rem 0 .35rem; width: 100%; height: 32px; accent-color: #315a55; cursor: pointer; touch-action: none; }
  .rotation-feedback, .rotation-error { color: var(--sage-dark); font-size: .78rem; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; }
  .rotation-feedback:not(:empty), .rotation-actions, .rotation-error { margin-top: .65rem; }
  .rotation-error { color: #803622; font-weight: 450; }
  .rotation-error strong { display: block; }
  .rotation-actions { display: flex; flex-wrap: wrap; gap: .45rem; }
  .rotation-actions button:first-child { background: #315a55; color: white; border-color: #315a55; }
  .area-controls, .turns { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .35rem; }
  .turns button { padding: .25rem; min-height: 38px; gap: .22rem; background: #fffefb; font-variant-numeric: tabular-nums; }
  .turns svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 2; }
  .turns .reverse { transform: scaleX(-1); }
  .area-controls { margin: .4rem 0 .8rem; }
  .area-controls button { font-size: 1.1rem; min-height: 40px; }
  .table-picker { max-width: 100%; margin-top: .3rem; color: var(--sage-dark); font-size: .78rem; padding: .3rem .35rem; background: #fffdf8; border: 1px solid var(--line); border-radius: .3rem; }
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

  .occupied { --seat-fill: #49634e; --seat-edge: #304c37; --seat-ink: #fff; }
  .marked { --seat-fill: var(--selected-fill); --seat-edge: var(--selected-edge); --seat-ink: var(--selected-ink); }
  .map-status { margin-top: .5rem; color: #35543c; font-size: .8rem; }
  .seat-list { display: grid; grid-template-columns: repeat(5, 1fr); gap: .35rem; margin: .85rem 0; }
  .seat-list button { min-height: 40px; border: 1px solid var(--seat-edge); border-radius: .4rem;
    background: var(--seat-fill); color: var(--seat-ink); font-size: .85rem; font-weight: 650; }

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

  .renumber {
    margin-top: .85rem; padding: .6rem .7rem; border-radius: .55rem;
    border: 1px solid #d8dfd0; background: #f3f5ee; color: var(--sage-dark);
  }
  .number-row, .number-actions, .number-preview {
    display: flex; align-items: center; gap: .45rem; flex-wrap: wrap;
  }
  .number-row { justify-content: space-between; }
  .number-row label { font-size: .8rem; font-weight: 700; }
  .number-row select {
    font-size: .8rem; font-weight: 650; padding: .35rem .5rem; color: var(--sage-dark);
    border: 1px solid #c2ccbd; border-radius: .35rem; background: #fffefb; min-height: 36px;
  }
  .number-row select:focus-visible { outline: 2px solid #866127; outline-offset: 2px; }
  .number-preview { margin-top: .7rem; text-align: center; font-size: .82rem; }
  .number-preview strong { flex: 1; padding: .35rem .2rem; border-radius: .35rem; background: #f0d69f; color: #433524; }
  .number-preview .new-number { background: #335866; color: white; }
  .number-preview span { font-size: 1.3rem; line-height: 1; }
  .renumber p { font-size: .78rem; line-height: 1.43; margin-top: .55rem; overflow-wrap: anywhere; }
  .number-actions { margin-top: .65rem; }
  .number-actions .save-button { flex: 1; margin-top: 0; font-size: .76rem; }
  .number-actions .quiet-button { min-height: 39px; }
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
    .floor-header h2 { font-size: 1.3rem; }
  }
</style>
