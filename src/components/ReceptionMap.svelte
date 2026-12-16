<script lang="ts">
  import { receptionRoomName } from '../lib/wedding-config';
  import { tick } from 'svelte';
  import mapUrl from '../assets/croquis-salon.webp?url';
  import { initialPosition, salon, type TablePosition } from '../lib/salon-layout';
  import { areaColors, serviceBounds, serviceSizeFor, type ServiceArea } from '../lib/service-areas';
  import type { FloorTable } from '../lib/reception';
  let { tables, areas, selected = null }: { tables: FloorTable[]; areas: ServiceArea[]; selected?: number | null } = $props();
  let zoomed = $state(false);
  let pane: HTMLDivElement;
  const focus = $derived(tables.find(t => t.number === selected));
  const pos = $derived(focus ? (focus.position ?? initialPosition(focus.number)) : null);
  // Try each side of the selected table without covering a service or another table.
  function placePointer(origin: TablePosition) {
    const obstacles = [
      ...areas.map(area => ({
        ...(area.position ?? area.home), ...serviceBounds(area.position?.rotation ?? 0, serviceSizeFor(area))
      })),
      ...tables.filter(t => t.number !== selected).map(t => ({
        ...(t.position ?? initialPosition(t.number)), width: 24, height: 24
      }))
    ];
    const sides = [
      { x: 0, y: -49, rotation: 180 }, { x: 0, y: 49, rotation: 0 },
      { x: -59, y: 0, rotation: 90 }, { x: 59, y: 0, rotation: -90 }
    ];
    return sides.find(side => {
      const x = origin.x + side.x, y = origin.y + side.y;
      if (x < 20 || x > salon.width - 20 || y < 10 || y > salon.height - 10) return false;
      // The 40 × 20 label and the arrow stem occupy one continuous strip.
      const cx = x - Math.sign(side.x) * 9, cy = y - Math.sign(side.y) * 9;
      return !obstacles.some(o => Math.abs(o.x - cx) < o.width / 2 + (side.x ? 30 : 21)
        && Math.abs(o.y - cy) < o.height / 2 + (side.y ? 20 : 11));
    });
  }

  async function zoom() {
    zoomed = !zoomed;
    await tick();
    pane.scrollLeft = pane.scrollWidth * (pos ? pos.x / salon.width : .5) - pane.clientWidth / 2;
  }
</script>

<div class="map-pane" bind:this={pane}>
  <svg viewBox="0 0 710 440" class:zoomed role="img" aria-label={focus ? `Ubicación de la mesa ${focus.number} en el croquis del ${receptionRoomName}` : `Croquis de mesas del ${receptionRoomName}`}>
    <image href={mapUrl} width="710" height="440" />
    {#each areas as area (area.id)}
      {@const p = area.position ?? area.home}
      {@const colors = areaColors(area)}
      {@const serviceSize = serviceSizeFor(area)}
      {@const fontSize = area.isBuffet ? 8.3 : area.lines.length === 1 ? 9.5 : area.isHeadTable ? 8.4 : 7.3}
      <g transform={`translate(${p.x} ${p.y}) rotate(${area.position?.rotation ?? 0})`}>
        <title>{area.name}</title>
        <rect x={-serviceSize.width / 2} y={-serviceSize.height / 2} width={serviceSize.width} height={serviceSize.height}
          rx="3" fill={colors.fill} stroke={colors.border} />
        {#each area.lines as line, i}
          <text fill="white" y={area.lines.length === 1 ? fontSize * 0.35 : i * 9 - 2} font-size={fontSize}
            textLength={line.length > 12 ? serviceSize.width - 6 : undefined} lengthAdjust="spacingAndGlyphs">{line}</text>
        {/each}
      </g>
    {/each}
    {#each tables.filter(t => t.number !== selected) as table}
      {@const p = table.position ?? initialPosition(table.number)}
      <g transform={'translate(' + p.x + ' ' + p.y + ')'}>
        <rect x="-12" y="-12" width="24" height="24" rx={table.shape === 'round' ? 12 : 3} fill="#f5eedc" stroke="#90846c" />
        <text y="4.5" font-size="13" fill="#493f32">{table.number}</text>
      </g>
    {/each}
    {#if focus && pos}
      {@const pointer = placePointer(pos)}
      <g transform={'translate(' + pos.x + ' ' + pos.y + ')'}>
        <circle r="20" fill="#fffaf1" stroke="#3c5647" stroke-width="2.5" />
        <rect x="-15" y="-15" width="30" height="30" rx={focus.shape === 'round' ? 15 : 4} fill="#314c3c" />
        <text y="5" font-size="16" fill="white">{focus.number}</text>
        {#if pointer}
          <path transform={'rotate(' + pointer.rotation + ')'} d="M -3 40 H 3 V 31 H 8 L 0 21 L -8 31 H -3 Z"
            fill="#8b5421" stroke="white" stroke-width="1.2" />
          <rect x={pointer.x - 20} y={pointer.y - 10} width="40" height="20" rx="5" fill="#61401e"/>
          <text x={pointer.x} y={pointer.y + 4} font-size="12" fill="white">Aquí</text>
        {:else}
          <path transform={pos.y < 32 ? 'rotate(180)' : undefined}
            d="M -7 -28 H 7 L 0 -17 Z" fill="#8b5421" stroke="white" stroke-width="1.2" />
        {/if}
      </g>
    {/if}
  </svg>
</div>
<div class="map-footer"><span>Entrada principal al pie del croquis</span><button type="button" aria-pressed={zoomed} onclick={zoom}>{zoomed ? 'Ver completo' : 'Ampliar croquis'}</button></div>

<style>
  .map-pane { overflow-x: auto; border:1px solid #d9d5c7; border-radius:.65rem; background:white; }
  svg { display:block; width:100%; height:auto; }
  svg.zoomed { width:175%; min-width:900px; }
  text { text-anchor:middle; font-family:system-ui,sans-serif; font-weight:650; }
  .map-footer { display:flex; align-items:center; justify-content:space-between; gap:.6rem; padding:.55rem .15rem; font-size:.77rem; color:#606452; text-align:left; }
  button { padding:.35rem .55rem; border:1px solid #c9c6b4; background:#fffcf6; border-radius:.35rem; color:#414d3e; cursor:pointer; }
</style>
