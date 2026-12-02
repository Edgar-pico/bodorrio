<script lang="ts">
  import { receptionRoomName } from '../lib/wedding-config';
  import { tick } from 'svelte';
  import mapUrl from '../assets/croquis-salon.webp?url';
  import { initialPosition, salon } from '../lib/salon-layout';
  import type { FloorTable } from '../lib/reception';
  let { tables, selected = null }: { tables: FloorTable[]; selected?: number | null } = $props();
  let zoomed = $state(false);
  let pane: HTMLDivElement;
  const focus = $derived(tables.find(t => t.number === selected));
  const pos = $derived(focus ? (focus.position ?? initialPosition(focus.number)) : null);
  async function zoom() {
    zoomed = !zoomed;
    await tick();
    pane.scrollLeft = pane.scrollWidth * (pos ? pos.x / salon.width : .5) - pane.clientWidth / 2;
  }
</script>

<div class="map-pane" bind:this={pane}>
  <svg viewBox="0 0 710 440" class:zoomed role="img" aria-label={focus ? `Ubicación de la mesa ${focus.number} en el croquis del ${receptionRoomName}` : `Croquis de mesas del ${receptionRoomName}`}>
    <image href={mapUrl} width="710" height="440" />
    {#each tables.filter(t => t.number !== selected) as table}
      {@const p = table.position ?? initialPosition(table.number)}
      <g transform={'translate(' + p.x + ' ' + p.y + ')'}>
        <rect x="-12" y="-12" width="24" height="24" rx={table.shape === 'round' ? 12 : 3} fill="#f5eedc" stroke="#90846c" />
        <text y="4.5" font-size="13" fill="#493f32">{table.number}</text>
      </g>
    {/each}
    {#if focus && pos}
      {@const dir = pos.y < 64 ? 1 : -1}
      <g transform={'translate(' + pos.x + ' ' + pos.y + ')'}>
        <circle r="20" fill="#fffaf1" stroke="#3c5647" stroke-width="2.5" />
        <rect x="-15" y="-15" width="30" height="30" rx={focus.shape === 'round' ? 15 : 4} fill="#314c3c" />
        <text y="5" font-size="16" fill="white">{focus.number}</text>
        <g transform={'scale(1 ' + dir + ')'}>
          <path d="M -3 40 H 3 V 31 H 8 L 0 21 L -8 31 H -3 Z" fill="#8b5421" stroke="white" stroke-width="1.2" />
        </g>
        <rect x="-20" y={dir < 0 ? -58 : 39} width="40" height="20" rx="5" fill="#61401e"/>
        <text y={dir < 0 ? -44 : 53} font-size="12" fill="white">Aquí</text>
      </g>
    {/if}
  </svg>
</div>
<div class="map-footer"><span>Entrada principal al pie del croquis</span><button type="button" aria-pressed={zoomed} onclick={zoom}>{zoomed ? 'Ver completo' : 'Ampliar croquis'}</button></div>

<style>
  .map-pane { overflow-x: auto; border:1px solid #d9d5c7; border-radius:.65rem; background:white; }
  svg { display:block; width:100%; height:auto; }
  svg.zoomed { width:175%; }
  text { text-anchor:middle; font-family:system-ui,sans-serif; font-weight:650; }
  .map-footer { display:flex; align-items:center; justify-content:space-between; gap:.6rem; padding:.55rem .15rem; font-size:.77rem; color:#606452; text-align:left; }
  button { padding:.35rem .55rem; border:1px solid #c9c6b4; background:#fffcf6; border-radius:.35rem; color:#414d3e; cursor:pointer; }
</style>
