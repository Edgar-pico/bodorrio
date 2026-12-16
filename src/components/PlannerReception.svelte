<script lang="ts">
  import { receptionRoomName } from '../lib/wedding-config';
  import { onMount, tick } from 'svelte';
  import ReceptionMap from './ReceptionMap.svelte';
  import ReceptionDownload from './ReceptionDownload.svelte';
  import { loadReception } from '../lib/load-reception';
  import { passName, passKind, confirmationDate, reportRows, type Party, type ReceptionReport } from '../lib/reception';
  let { admin = false }: {admin?: boolean} = $props();
  let report = $state<ReceptionReport|null>(null);
  let busy = $state(true);
  let error = $state('');
  let search = $state('');
  let tableNumber = $state(0);
  let list = $state<HTMLElement>();
  const rows=$derived(report ? reportRows(report) : []);
  const pending=$derived(rows.filter(r=>r.pass.table===null));
  const table=$derived(report?.tables.find(t=>t.number===tableNumber));
  const seated=$derived(rows.filter(r=>r.pass.table===tableNumber).sort((a,b)=>a.pass.chair!-b.pass.chair!));
  const parties=$derived([...new Set(seated.map(r=>r.party))]);
  function clean(value:string){return value.normalize('NFD').replace(/\p{Diacritic}/gu,'').trim().toLocaleLowerCase('es-MX');}
  const needle=$derived(clean(search));
  const matches=$derived(needle ? rows.filter(({party,pass})=>clean([party.name,party.code,pass.name??'',...party.contacts.map(c=>c.name)].join(' ')).includes(needle)) : []);
  async function reload(){
    busy=true; error='';
    try {report=await loadReception(); if(!report.tables.some(t=>t.number===tableNumber)) tableNumber=report.tables[0]?.number??0;}
    catch(e){error=e instanceof Error?e.message:'Error al cargar los lugares.';}
    finally{busy=false;}
  }
  async function go(n:number) {
    tableNumber=n; search=''; await tick(); list?.scrollIntoView({block:'nearest'}); list?.focus({preventScroll:true});
  }
  async function logout(){
    try {const r=await fetch('/api/admin/logout',{method:'POST'}); if(!r.ok) throw new Error(); window.location.assign('/admin/login');}
    catch {error='No pudimos cerrar la sesión. Intenta de nuevo.';}
  }
  onMount(()=>{void reload();});
</script>

{#snippet contacts(p:Party)}
  <details><summary>{p.name} · {p.code}</summary>
    <div class="contact-info">
      <p>{p.adults} adultos · {p.children} niños · Confirmación {confirmationDate(p.confirmedAt)}</p>
      {#each p.contacts as c}<p><strong>{c.name}</strong> · {c.phone}</p>{/each}
      {#if p.note}<p class="note">{p.note}</p>{/if}
    </div>
  </details>
{/snippet}

<main class="reception">
  <nav><a href="/" class="monogram" aria-label="Invitación Edgar y Brenda">E <i>&</i> B</a>
    <div>{#if admin}<a href="/admin/mesas">Editar mesas</a>{/if}<button type="button" onclick={logout}>Cerrar sesión</button></div>
  </nav>
  <header><div><p class="kicker">Wedding planner · {receptionRoomName}</p><h1>Recepción de invitados</h1></div>
    <div class="actions"><button type="button" disabled={busy} onclick={reload}>{busy?'Cargando…':'Actualizar'}</button><ReceptionDownload /></div>
  </header>
  {#if error}<p role="alert">{error}</p>{/if}
  {#if report}
    <div class="stats"><span><b>{rows.length}</b> confirmados</span><span><b>{rows.length-pending.length}</b> con silla</span><span><b>{pending.length}</b> por asignar</span></div>
    <div class="search"><label for="reception-search">Buscar invitado o familia</label>
      <input type="search" id="reception-search" placeholder="Nombre o código de invitación" bind:value={search}/>
      {#if needle}
        <ul class="results">{#each matches as row}<li><span><b>{passName(row.pass)}</b><small>{row.party.name} · {row.party.code}</small></span>
          {#if row.pass.table !== null}<button type="button" onclick={()=>go(row.pass.table!)}>Mesa {row.pass.table} · Silla {row.pass.chair}</button>{:else}<small>Por asignar</small>{/if}</li>{:else}<li>Sin coincidencias.</li>{/each}</ul>
      {/if}
    </div>
    <div class="workspace">
      <section class="card"><h2>Croquis del salón</h2><ReceptionMap tables={report.tables} areas={report.areas} selected={table?.number} /></section>
      <section class="card roster" bind:this={list} tabindex="-1" aria-label="Detalle de la mesa">
        <div class="row"><h2>Lugares por mesa</h2>
          <select aria-label="Elegir mesa" bind:value={tableNumber}>{#each report.tables as t}<option value={t.number}>Mesa {t.number}</option>{/each}</select></div>
        {#if table}
          <p class="sub">{table.shape==='round'?'Redonda':'Cuadrada'} · {seated.length} de {table.chairs.length} sillas ocupadas</p>
          <ol class="seats">{#each table.chairs as chair}
            {@const row = seated.find(r=>r.pass.chair===chair)}
            <li><span class="num" class:taken={!!row}>{chair}</span><span>
              {#if row}<strong>{passName(row.pass)}</strong><small>{row.party.name} · {passKind(row.pass)}</small>{:else}<span class="free">Libre</span>{/if}
            </span></li>
          {/each}</ol>
          {#if parties.length}<h3>Contactos de la mesa</h3>{#each parties as p}{@render contacts(p)}{/each}{/if}
        {:else}<p>El croquis todavía no tiene mesas.</p>{/if}
      </section>
    </div>
    {#if pending.length}<details class="card pending"><summary>Pases por asignar ({pending.length})</summary><ul>
      {#each pending as row}<li>{passName(row.pass)} · {row.party.name} · {row.party.code}</li>{/each}
    </ul></details>{/if}
  {:else if busy}<p role="status">Cargando el croquis y los invitados…</p>{/if}
</main>

<style>
  .reception { max-width:1320px; margin:auto; padding:1.2rem clamp(1rem,3vw,2.8rem) 4rem; color:#383a31; }
  nav,nav>div,header,.actions,.stats,.row,.results li,.seats li { display:flex; align-items:center; gap:.7rem; }
  nav,header,.row,.results li { justify-content:space-between; }
  nav { border-bottom:1px solid #d9d3c4; padding-bottom:.7rem; }
  nav a { font-size:.84rem; color:#435340; font-weight:650; }
  .monogram { font:1.65rem var(--serif); color:#977744; text-decoration:none; }
  .monogram i { font-size:.8em; }
  header { margin:2rem 0 1.2rem; flex-wrap:wrap; }
  .kicker { font-weight:700; font-size:.7rem; letter-spacing:.14em; text-transform:uppercase; color:#687761; }
  h1,h2,h3 { font-family:var(--serif); font-weight:400; color:#394d3d; }
  h1 { font-size:clamp(2.2rem,5vw,3.8rem); line-height:1.08; margin:.4rem 0; }
  h2 { font-size:1.6rem; line-height:1.2; margin:0 0 1rem; }
  h3 { font-size:1.2rem; margin:1.1rem 0 .4rem; }
  .actions,.stats { flex-wrap:wrap; }
  button,select { border:1px solid #c9c9b8; border-radius:.4rem; padding:.55rem .8rem; color:#415441; font-size:.82rem; font-weight:650; background:#fffcf6; cursor:pointer; }
  .stats { gap:1.5rem; padding:1rem 0; border-block:1px solid #d7d4c6; color:#525b4b; font-size:.85rem; }
  .stats b { font:1.5rem var(--serif); margin-right:.2rem; }
  .search { margin:1.3rem 0; } label { display:block; font-size:.8rem; font-weight:700; margin-bottom:.35rem; }
  input { width:min(100%,32rem); border:1px solid #bfc4b7; background:white; padding:.6rem .8rem; border-radius:.4rem; }
  .results,.seats,.pending ul { list-style:none; padding:0; margin:.5rem 0; }
  .results { max-height:18rem; overflow:auto; background:#fffdf8; border:1px solid #d8d6c9; }
  .results li,.seats li { padding:.48rem .5rem; border-bottom:1px solid #e8e4d9; overflow-wrap:anywhere; }
  small { display:block; color:#67695e; font-size:.74rem; margin-top:.12rem; }
  .workspace { display:grid;grid-template-columns:minmax(0,1.5fr) minmax(300px,1fr);gap:1rem;align-items:start; }
  .card { background:#fffdf8; border:1px solid #d7d3c5; border-radius:.65rem; padding:clamp(.85rem,2vw,1.4rem); }
  .row h2 { margin:0; } .sub,.free { font-size:.8rem; color:#6b6a5e; }
  .sub { margin:.45rem 0; } .num { width:1.8rem; height:1.8rem; flex:none; display:grid;place-items:center;border:1px solid #d7d4c6;border-radius:.3rem;font-size:.78rem; }
  .num.taken { background:#435a47;color:white; } .seats strong,.results b { font-size:.9rem; }
  summary { cursor:pointer; color:#405441; font-size:.88rem; font-weight:650; }
  details { margin-top:.65rem; } .contact-info,.pending li { font-size:.82rem; line-height:1.6; padding:.25rem; overflow-wrap:anywhere; }
  .note { white-space:pre-line; } .pending { margin-top:1rem; }
  [role="alert"] { padding:.6rem; color:#813d32; }
  @media(max-width:800px){.workspace{grid-template-columns:minmax(0,1fr);}header{gap:1rem;}}
</style>
