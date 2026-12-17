<script lang="ts">
  import { receptionRoomName } from '../lib/wedding-config';
  import { tick } from 'svelte';
  import mapUrl from '../assets/croquis-salon.webp?url';
  import type { Seat, SeatingTable } from '../lib/seating';
  import { boundPosition, initialPosition, salon, samePosition, seatPosition, type TablePosition } from '../lib/salon-layout';

  import { areaColors, boundServicePosition, serviceSizeFor, type AreaSize, type ServiceArea } from '../lib/service-areas';

  type Movable = SeatingTable | ServiceArea;
  type Drag = {
    id: string;
    size: AreaSize | null;
    rotation: number;
    pointerId: number;
    startX: number;
    startY: number;
    origin: TablePosition;
    previous: TablePosition | null;
    offset: TablePosition;
    current: TablePosition;
    moved: boolean;
  };
  type Props = {
    tables: SeatingTable[];
    areas: ServiceArea[];
    areaId: string;
    tableId: string;
    swapTargetId?: string;
    seatId: string;
    busy: boolean;
    occupantName: (seat: Seat) => string;
    onselect: (table: SeatingTable, seat: Seat | undefined, control: HTMLButtonElement) => void;
    onarea: (area: ServiceArea, control: HTMLButtonElement) => void;
    onmove: (item: Movable, position: TablePosition, previous: TablePosition | null) => Promise<void>;
  };

  let { tables, areas, areaId, tableId, swapTargetId, seatId, busy, occupantName, onselect, onarea, onmove }: Props = $props();
  let surface: HTMLDivElement;
  let viewport: HTMLDivElement;
  let drag = $state<Drag | null>(null);
  let pending = $state<{ id: string; position: TablePosition } | null>(null);
  let suppressClick = '';
  let lastMovedId = $state('');
  const zoomLevels = [100, 150, 200, 300, 400];
  let zoomIndex = $state(0);

  function point(event: PointerEvent): TablePosition {
    const box = surface.getBoundingClientRect();
    return {
      x: (event.clientX - box.left) * salon.width / box.width,
      y: (event.clientY - box.top) * salon.height / box.height
    };
  }

  function defaultPosition(item: Movable) {
    return 'home' in item ? item.home : initialPosition(item.number);
  }

  function currentPosition(item: Movable) {
    if (drag?.id === item.id) return drag.current;
    if (pending?.id === item.id) return pending.position;
    return item.position ?? defaultPosition(item);
  }

  function start(event: PointerEvent & { currentTarget: HTMLButtonElement }, item: Movable) {
    if (busy || drag || pending || event.button !== 0 || !event.isPrimary) return;
    suppressClick = '';
    const origin = item.position ?? defaultPosition(item);
    const pointer = point(event);
    drag = {
      id: item.id, pointerId: event.pointerId,
      size: 'home' in item ? serviceSizeFor(item) : null,
      rotation: 'home' in item ? item.position?.rotation ?? 0 : 0,
      startX: event.clientX, startY: event.clientY, origin, previous: item.position ?? null,
      offset: { x: origin.x - pointer.x, y: origin.y - pointer.y }, current: origin, moved: false
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function track(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4) return;
    const pointer = point(event);
    const x = pointer.x + drag.offset.x, y = pointer.y + drag.offset.y;
    drag.current = drag.size ? boundServicePosition(x, y, drag.rotation, drag.size) : boundPosition(x, y);
    drag.moved = true;
  }

  async function commit(item: Movable, position: TablePosition, previous: TablePosition | null) {
    lastMovedId = item.id;
    pending = { id: item.id, position };
    try {
      await onmove(item, position, previous);
    } finally {
      pending = null;
    }
  }

  function drop(event: PointerEvent & { currentTarget: HTMLButtonElement }, item: Movable) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    track(event);
    const finished = drag;
    drag = null;
    if (!finished.moved) {
      if (event.pointerType === 'touch') {
        suppressClick = item.id;
        if ('home' in item) onarea(item, event.currentTarget);
        else onselect(item, undefined, event.currentTarget);
      }
      return;
    }
    suppressClick = item.id;
    if (!samePosition(finished.origin, finished.current)) {
      void commit(item, finished.current, finished.previous);
    }
  }

  function cancel(event: PointerEvent) {
    if (drag?.pointerId === event.pointerId) drag = null;
  }

  function nudge(event: KeyboardEvent, item: Movable) {
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]
    };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    if (busy || pending || drag) return;
    const previous = item.position ?? null;
    const origin = previous ?? defaultPosition(item);
    const x = origin.x + step[0] * 5, y = origin.y + step[1] * 5;
    const position = 'home' in item
      ? boundServicePosition(x, y, item.position?.rotation ?? 0, serviceSizeFor(item)) : boundPosition(x, y);
    if (!samePosition(position, origin)) void commit(item, position, previous);
  }

  async function zoom(to: number) {
    const x = (viewport.scrollLeft + viewport.clientWidth / 2) / surface.offsetWidth;
    const y = (viewport.scrollTop + viewport.clientHeight / 2) / surface.offsetHeight;
    zoomIndex = to;
    await tick();
    viewport.scrollTo({ left: x * surface.offsetWidth - viewport.clientWidth / 2,
      top: y * surface.offsetHeight - viewport.clientHeight / 2, behavior: 'instant' });
  }
</script>

<div class="map-tools">
  <p>Arrastra para mover. Toca un rectángulo para girarlo o una silla para asignarla.</p>
  <div class="zoom" aria-label="Escala del croquis" role="group">
    <button type="button" aria-label="Reducir croquis" disabled={zoomIndex === 0 || !!drag} onclick={() => zoom(zoomIndex - 1)}>−</button>
    <span>{zoomLevels[zoomIndex]}%</span>
    <button type="button" aria-label="Ampliar croquis" disabled={zoomIndex === zoomLevels.length - 1 || !!drag} onclick={() => zoom(zoomIndex + 1)}>+</button>
  </div>
</div>
<div class="viewport" bind:this={viewport}>
  <div class="map" bind:this={surface} style:width={zoomLevels[zoomIndex] + '%'}>
    <img src={mapUrl} width="2130" height="1320" draggable="false" alt="Croquis del {receptionRoomName}, con escenario al fondo, jardines a ambos lados y entrada principal al pie del plano." />
    {#each areas as area (area.id)}
      {@const pos = currentPosition(area)}
      {@const colors = areaColors(area)}
      {@const serviceSize = serviceSizeFor(area)}
      {@const angle = area.position?.rotation ?? 0}
      <button type="button" class="service" class:principal={area.isHeadTable} class:buffet={area.isBuffet} class:recent={lastMovedId === area.id}
        class:selected={areaId === area.id} class:held={drag?.id === area.id && drag.moved}
        id={'map-area-' + area.id} aria-label={area.isHeadTable || area.isBuffet ? area.name : 'Zona de servicio · ' + area.name}
        style:--area-fill={colors.fill} style:--area-edge={colors.border}
        style:--rotation={angle + 'deg'}
        title={area.name + ' · ' + angle + '° · Selecciona para girar. Arrastra para mover.'}
        aria-pressed={areaId === area.id} aria-disabled={busy}
        style:width={serviceSize.width / salon.width * 100 + '%'}
        style:aspect-ratio={serviceSize.width + ' / ' + serviceSize.height}
        style:left={100 * pos.x / salon.width + '%'} style:top={100 * pos.y / salon.height + '%'}
        onpointerdown={(event) => start(event, area)} onpointermove={track}
        onpointerup={(event) => drop(event, area)} onpointercancel={cancel} onlostpointercapture={cancel}
        onkeydown={(event) => nudge(event, area)}
        onclick={(event) => {
          if (busy || (event.detail > 0 && suppressClick === area.id)) return;
          onarea(area, event.currentTarget);
        }}>
        <span class:multiline={area.lines.length > 1}>{area.lines.join('\n')}</span>
      </button>
    {/each}
    {#each tables as table (table.id)}
      {@const held = drag?.id === table.id}
      {@const pos = currentPosition(table)}
      {@const occupied = table.seats.filter((seat) => seat.personId).length}
      <div class="map-table" class:swap-target={swapTargetId === table.id} class:recent={lastMovedId === table.id} class:selected={tableId === table.id} class:held={held && drag?.moved}
        role="group" aria-label={'Mesa ' + table.number}
        style:width={salon.tableSize / salon.width * 100 + '%'}
        style:left={100 * pos.x / salon.width + '%'} style:top={100 * pos.y / salon.height + '%'}>
        <button type="button" class="top" class:round={table.shape === 'round'}
          id={'map-table-' + table.id} aria-label={'Configurar mesa ' + table.number}
          title={'Mesa ' + table.number + ' · ' + occupied + '/' + table.seats.length + ' ocupadas. Arrastra o usa las flechas para mover.'}
          aria-pressed={tableId === table.id && !seatId}
          aria-disabled={busy}
          onpointerdown={(event) => start(event, table)} onpointermove={track}
          onpointerup={(event) => drop(event, table)} onpointercancel={cancel} onlostpointercapture={cancel}
          onkeydown={(event) => nudge(event, table)}
          onclick={(event) => {
            if (busy || (event.detail > 0 && suppressClick === table.id)) return;
            onselect(table, undefined, event.currentTarget);
          }}>{table.number}</button>
        {#each table.seats as seat, i (seat.id)}
          {@const p = seatPosition(table.shape, i, table.seats.length)}
          {@const label = 'Mesa ' + table.number + ', silla ' + seat.number + ', ' + (occupantName(seat) || 'libre')}
          <button class="chair" class:occupied={!!seat.personId} class:marked={seatId === seat.id}
            type="button" aria-label={label} title={label} aria-pressed={seatId === seat.id}
            style:left={p[0] + '%'} style:top={p[1] + '%'} disabled={busy}
            onclick={(event) => onselect(table, seat, event.currentTarget)}>{seat.number}</button>
        {/each}
      </div>
    {/each}
  </div>
</div>

<style>
  .map-tools, .zoom { display: flex; align-items: center; }
  .map-tools { justify-content: space-between; flex-wrap: wrap; gap: .5rem 1rem; margin: .65rem 0; }
  .map-tools p { color: var(--muted); font-size: .79rem; }
  .zoom { gap: .3rem; font-size: .78rem; font-variant-numeric: tabular-nums; color: var(--sage-dark); }
  .zoom span { min-width: 2.6rem; text-align: center; }
  .zoom button { border: 1px solid #d3d0c2; border-radius: .35rem; width: 2rem; height: 2rem; background: #fffdf8; font-size: 1.15rem; }
  button { cursor: pointer; }
  button:disabled { cursor: default; opacity: .55; }
  .viewport { overflow: auto; max-height: 72svh; border: 1px solid #d9d8cc; border-radius: .45rem; background: #fff; }
  .map { position: relative; aspect-ratio: 710 / 440; isolation: isolate; }
  .map img { display: block; width: 100%; height: 100%; pointer-events: none; user-select: none; }
  .map-table { display: block; pointer-events: none; position: absolute; aspect-ratio: 1; transform: translate(-50%,-50%); container-type: inline-size; user-select: none; }
  .service {
    position: absolute; display: grid; place-items: center; padding: 0; border: 0;
    transform: translate(-50%, -50%) rotate(var(--rotation)); container-type: inline-size; user-select: none; touch-action: none;
    background: var(--area-fill); color: white; border-radius: 5% / 13%; cursor: grab;
    box-shadow: inset 0 0 0 1px var(--area-edge), 0 1px 2px #112b2330;
  }
  .service span { font: 650 15cqi/1.15 var(--sans); white-space: pre; pointer-events: none; }
  .service span.multiline { font-size: 11.7cqi; }
  .service.principal span { font-size: 13.5cqi; }
  .service.buffet span { font-size: 13.3cqi; }
  .service:hover, .service.selected { background: var(--area-edge); outline: 2px solid #bf9347; outline-offset: 1px; }
  .service:active { cursor: grabbing; }
  .recent { z-index: 1; }
  .map-table:focus-within, .service:focus, .selected { z-index: 2; }
  .held { z-index: 3; filter: drop-shadow(0 2px 2px #24352555); }
  .top, .chair { pointer-events: auto; position: absolute; display: grid; place-items: center; padding: 0; line-height: 1; }
  .top { inset: 23%; background: #eee5cf; color: #433524; border: 1px solid #a18a66; border-radius: 14%;
    font-family: var(--serif); font-weight: 700; font-size: 27cqi; touch-action: none; cursor: grab; }
  .top.round { border-radius: 50%; }
  .swap-target { z-index: 1; }
  .swap-target .top { background: #335866; color: #fff; border-color: #213e4b; }
  .swap-target::after {
    content: ''; position: absolute; inset: -2%; outline: 2px dashed #335866;
    outline-offset: 1px; border-radius: 32%; pointer-events: none;
  }
  .top:active { cursor: grabbing; }
  .top:hover, .selected .top { background: #f0d69f; border-color: #856526; }
  .chair { transform: translate(-50%, -50%); width: 17%; height: 17%; border: 1px solid #a19680; border-radius: 30%;
    background: #fffdf8; color: #514b40; font: 600 10cqi/1 var(--sans); }
  .chair.occupied { color: white; background: #49634e; border-color: #304c37; }
  .chair.marked, .chair:hover { color: #492f0b; background: #e8cb91; border-color: #84652f; }
  button:focus-visible { z-index: 2; outline: 2px solid #806021; outline-offset: 2px; }
</style>
