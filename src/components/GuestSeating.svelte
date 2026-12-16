<script lang="ts">
  import { receptionRoomName } from '../lib/wedding-config';
  import { onMount } from 'svelte';
  import ReceptionMap from './ReceptionMap.svelte';
  import { seatPosition } from '../lib/salon-layout';
  import { passKind, type GuestLocation } from '../lib/reception';
  let { token }: { token: string } = $props();
  let location = $state<GuestLocation | null>(null);
  let selected = $state<number | null>(null);
  let busy = $state(true);
  let error = $state('');
  const assigned = $derived(location?.passes.filter(p => p.table !== null) ?? []);
  const numbers = $derived([...new Set(assigned.map(p => p.table!))].sort((a,b) => a-b));
  const table = $derived(location?.tables.find(t => t.number === selected));
  const places = $derived(assigned.filter(p => p.table === selected).sort((a,b) => a.chair! - b.chair!));
  const pending = $derived((location?.passes.length ?? 0) - assigned.length);
  let controller: AbortController | undefined;
  async function load() {
    controller?.abort();
    const active = new AbortController();
    controller = active;
    busy = true;
    error = '';
    try {
      const res = await fetch('/api/invitations/location', { method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ token }), signal: active.signal, cache:'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      location = data;
      if (!numbers.includes(selected!)) selected = numbers[0] ?? null;
    } catch (e) {
      if (!active.signal.aborted) { location = null; error = e instanceof Error ? e.message : 'No pudimos cargar tu mesa.'; }
    } finally { if (!active.signal.aborted) busy = false; }
  }
  onMount(() => { void load(); return () => controller?.abort(); });
</script>

<section class="guest-seating" aria-labelledby="guest-seat-title">
  <header><div><p class="kicker">Recepción · {receptionRoomName}</p><h3 id="guest-seat-title">{numbers.length > 1 ? 'Sus mesas en el salón' : 'Tu mesa en el salón'}</h3></div>
    <button class="refresh" type="button" disabled={busy} onclick={load}>{busy ? 'Consultando…' : 'Actualizar'}</button></header>
  {#if error}<p role="alert">{error}</p>
  {:else if !location}<p role="status">Consultando los lugares de tu invitación…</p>
  {:else if !numbers.length}<p>Estamos preparando los lugares. Cuando tu mesa esté asignada, podrás verla aquí al volver a abrir tu invitación.</p>
  {:else}
    {#if numbers.length > 1}<div class="tabs" aria-label="Mesas de tu invitación" role="group">
      {#each numbers as n}<button type="button" aria-pressed={selected === n} onclick={() => selected = n}>Mesa {n}</button>{/each}
    </div>{/if}
    {#if table}
      <div class="places">
        <div class="mini" aria-hidden="true">
          <span class="tabletop" class:round={table.shape==='round'}>{table.number}</span>
          {#each table.chairs as chair,i}
            {@const p = seatPosition(table.shape,i,table.chairs.length)}
            <span class="chair" class:mine={places.some(seat => seat.chair === chair)} style:left={p[0]+'%'} style:top={p[1]+'%'}>{chair}</span>
          {/each}
        </div>
        <div><h4>Mesa {table.number}</h4><ol>{#each places as seat}<li><strong>Silla {seat.chair}</strong> · {seat.name || (passKind(seat) + ' ' + seat.ordinal)}</li>{/each}</ol></div>
      </div>
      <ReceptionMap tables={location.tables} areas={location.areas} selected={table.number} />
    {/if}
    {#if pending > 0}<p class="pending">{pending === 1 ? 'Queda un pase por asignar.' : 'Quedan ' + pending + ' pases por asignar.'}</p>{/if}
  {/if}
</section>

<style>
  .guest-seating { max-width:760px; margin:1.2rem auto 0; padding:clamp(1rem,4vw,2rem); border:1px solid #d7d3c6; border-top:3px solid #738068; background:#fffdf8; text-align:left; }
  header,.tabs,.places { display:flex; gap:1rem; align-items:center; }
  header { justify-content:space-between; }
  .kicker { margin:0 0 .35rem; font:700 .68rem/1.4 var(--sans); letter-spacing:.12em; text-transform:uppercase; color:#65715d; }
  h3,h4 { margin:0; font:400 clamp(1.7rem,5vw,2.6rem)/1.1 var(--serif); color:#3d503e; }
  h4 { font-size:1.65rem; }
  section>p { margin:.9rem 0 0; font-size:.9rem; color:#59584e; }
  button { color:#43523e; font-size:.8rem; font-weight:650; cursor:pointer; }
  .refresh,.tabs button { min-height:2.5rem; padding:.4rem .7rem; border:1px solid #cbc8b9; border-radius:.35rem; background:white; }
  .tabs { flex-wrap:wrap; gap:.5rem; margin-top:1rem; }
  .tabs button[aria-pressed="true"] { background:#405441; color:white; }
  .places { margin:.9rem 0; padding:.6rem .8rem; background:#f5f1e6; border-radius:.5rem; }
  .mini { width:clamp(94px,20vw,130px); flex:none; position:relative; aspect-ratio:1; }
  .tabletop,.chair { display:grid; place-items:center; position:absolute; }
  .tabletop { inset:26%; color:#fff; background:#405641; border-radius:10%; font:600 1.35rem var(--serif); }
  .round { border-radius:50%; }
  .chair { transform:translate(-50%,-50%); width:18%; height:16%; background:#fffdf7; color:#68665c; border:1px solid #c4beae; border-radius:26%; font:600 .65rem/1 var(--sans); }
  .mine { background:#8a5a23; color:white; border-color:#80511d; }
  ol { list-style:none; padding:0; margin:.4rem 0 0; }
  li { font:.85rem/1.5 var(--sans); overflow-wrap:anywhere; }
  .pending { margin:.4rem 0; }
</style>
