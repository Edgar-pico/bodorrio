<script lang="ts">
  import { loadReception } from '../lib/load-reception';
  let busy = $state(false);
  let error = $state('');
  async function download() {
    if (busy) return;
    busy=true; error='';
    try {
      const [report,{downloadReceptionPdf}] = await Promise.all([loadReception(),import('../lib/reception-pdf')]);
      await downloadReceptionPdf(report);
    } catch(e) {error=e instanceof Error?e.message:'No pudimos descargar el PDF.';}
    finally {busy=false;}
  }
</script>
<div class="download">
  <button type="button" disabled={busy} onclick={download}>{busy ? 'Preparando PDF…' : 'Descargar PDF de mesas'}</button>
  {#if error}<p role="alert">{error}</p>{/if}
</div>
<style>
  button { background:#405441; border:1px solid #354a3a; border-radius:.4rem; color:#fff; padding:.65rem .9rem; cursor:pointer; font-weight:650; font-size:.85rem; }
  button:disabled { opacity:.7; cursor:wait; }
  p { font-size:.8rem; color:#813d32; max-width:23rem; margin-top:.4rem; }
</style>
