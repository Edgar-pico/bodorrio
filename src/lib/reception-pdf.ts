import { jsPDF } from 'jspdf';
import { autoTable, type UserOptions } from 'jspdf-autotable';
import fontUrl from '../assets/pdf/DejaVuSans.ttf?url';
import mapUrl from '../assets/salon-maria.webp?url';
import { initialPosition, salon } from './salon-layout';
import { confirmationDate, passKind, passName, reportRows, type ReceptionReport } from './reception';

async function fontData() {
  const response = await fetch(fontUrl);
  if (!response.ok) throw new Error('No pudimos cargar la fuente del reporte.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(binary);
}

async function mapData() {
  const image = new Image();
  image.src = mapUrl;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No pudimos dibujar el croquis.');
  ctx.drawImage(image, 0, 0);
  return canvas.toDataURL('image/png');
}

export async function downloadReceptionPdf(report: ReceptionReport) {
  const [font, map] = await Promise.all([fontData(), mapData()]);
  const doc = new jsPDF({ unit:'mm', format:'letter', compress:true, putOnlyUsedFonts:true });
  doc.addFileToVFS('DejaVuSans.ttf',font);
  doc.addFont('DejaVuSans.ttf','Invitados','normal');
  doc.setProperties({title:'Mesas e invitados · Edgar y Brenda',author:'Edgar y Brenda'});
  const rows = reportRows(report);
  const seated = rows.filter(r => r.pass.table !== null);
  const pending = rows.filter(r => r.pass.table === null);
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 16, inner = width - margin * 2;
  const date = new Date().toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'});
  function heading(title: string, subtitle: string) {
    doc.setTextColor('#65705D').setFont('helvetica','bold').setFontSize(9).text('EDGAR & BRENDA   /   RECEPCIÓN',margin,19);
    doc.setTextColor('#324536').setFont('times','normal').setFontSize(26).text(title,margin,34);
    doc.setFont('Invitados','normal').setTextColor('#58594F').setFontSize(9).text(subtitle,margin,43);
  }
  function listing(head: string[], body: string[][], widths: number[]) {
    const opts: UserOptions = {
      startY:51, margin:{left:margin,right:margin,top:21,bottom:18},
      theme:'grid', styles:{font:'Invitados',fontStyle:'normal',fontSize:8.5,overflow:'linebreak',valign:'middle',
        cellPadding:2.4,lineWidth:.12,lineColor:[218,218,208],textColor:[48,48,42]},
      headStyles:{font:'helvetica',fontStyle:'bold',fillColor:[62,82,65],textColor:255},
      alternateRowStyles:{fillColor:[248,247,240]},rowPageBreak:'avoid',showHead:'everyPage',
      head:[head],body,columnStyles:Object.fromEntries(widths.map((w,i)=>[i,{cellWidth:inner*w}]))
    };
    autoTable(doc,opts);
  }

  heading('Mesas e invitados','Salón María · Distribución al ' + date + ' (hora de México)');
  doc.setFontSize(11).text(report.tables.length + ' mesas   ·   ' + seated.length + ' lugares asignados   ·   ' + pending.length + ' por asignar',margin,57);
  const top=66, scale=inner/salon.width;
  doc.addImage(map,'PNG',margin,top,inner,salon.height*scale);
  for (const t of report.tables) {
    const p = t.position ?? initialPosition(t.number);
    const x=margin+p.x*scale, y=top+p.y*scale, radius=3.3;
    doc.setDrawColor('#53674F').setFillColor('#F5F1E4').setLineWidth(.3);
    if(t.shape==='round') doc.circle(x,y,radius,'FD');
    else doc.roundedRect(x-radius,y-radius,radius*2,radius*2,.6,.6,'FD');
    doc.setTextColor('#283C2B').setFont('helvetica','bold').setFontSize(9).text(String(t.number),x,y+1.05,{align:'center'});
  }
  doc.setFont('Invitados','normal').setFontSize(9).text('Entrada principal al pie del croquis.',margin,top+salon.height*scale+8);
  const adults=report.invitations.reduce((sum,p)=>sum+p.adults,0);
  const children=report.invitations.reduce((sum,p)=>sum+p.children,0);
  doc.setFontSize(12).text('Confirmaciones de recepción',margin,top+salon.height*scale+25);
  doc.setFontSize(10).text(adults+' adultos · '+children+' niños · '+report.invitations.length+' invitaciones',margin,top+salon.height*scale+34);

  const gridTop=top+salon.height*scale+44, colWidth=inner/4;
  doc.setFontSize(8).setTextColor('#4D5C4A');
  report.tables.forEach((t,i)=>{
    const used=seated.filter(r=>r.pass.table===t.number).length;
    const x=margin+i%4*colWidth, y=gridTop+Math.floor(i/4)*7;
    doc.text('M'+t.number+' · '+(t.shape==='round'?'Redonda':'Cuadrada')+' · '+used+'/'+t.chairs.length,x,y);
  });

  doc.addPage();
  heading('Lista por mesa','Nombres registrados, sillas y familias de las invitaciones confirmadas.');
  const body:string[][]=[];
  for (const t of report.tables) {
    const occupied=seated.filter(r=>r.pass.table===t.number).sort((a,b)=>a.pass.chair!-b.pass.chair!);
    for(const {party,pass} of occupied) body.push([String(t.number),String(pass.chair),passName(pass),party.name+'\n'+party.code,passKind(pass)]);
    const free=t.chairs.filter(n=>!occupied.some(r=>r.pass.chair===n));
    if(free.length || !t.chairs.length) body.push([String(t.number),'—',free.length ? 'Sillas libres: '+free.join(', ') : 'Sin sillas registradas','—','—']);
  }
  listing(['Mesa','Silla','Nombre del invitado','Invitación','Pase'],body,[.09,.08,.36,.34,.13]);

  if(pending.length) {
    doc.addPage();
    heading('Lugares por asignar','Pases de recepción confirmados que todavía están pendientes de mesa o silla.');
    listing(['Invitación','Código','Invitado o pase','Tipo'],pending.map(({party,pass})=>[party.name,party.code,passName(pass),passKind(pass)]),[.30,.17,.40,.13]);
  }
  doc.addPage();
  heading('Directorio de recepción','Contactos registrados, pases, fecha de confirmación y mensaje de cada invitación.');
  listing(['Invitación','Contactos y teléfonos','Pases','Confirmación y mensaje'],report.invitations.map(p=>[
    p.name+'\n'+p.code+' · '+(p.mode==='individual'?'Individual':'Familiar'),
    p.contacts.map(c=>c.name+'\n'+c.phone).join('\n'),
    'Confirmados: '+p.adults+' adultos, '+p.children+' niños\nOtorgados: '+p.allowedAdults+' adultos, '+p.allowedChildren+' niños',
    confirmationDate(p.confirmedAt)+(p.note?'\n'+p.note:'')
  ]),[.24,.27,.22,.27]);

  const pages=doc.getNumberOfPages();
  for(let i=1;i<=pages;i++) {
    doc.setPage(i);
    doc.setDrawColor('#CCD0C1').setLineWidth(.2).line(margin,height-14,width-margin,height-14);
    doc.setTextColor('#5A6658').setFont('Invitados','normal').setFontSize(8);
    doc.text('Coordinación de la boda · Uso privado',margin,height-9);
    doc.text(i+' / '+pages,width-margin,height-9,{align:'right'});
  }
  doc.save('Bodorrio_Mesas_e_Invitados.pdf');
}
