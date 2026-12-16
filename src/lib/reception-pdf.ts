import { receptionRoomName } from './wedding-config';
import { jsPDF } from 'jspdf';
import fontUrl from '../assets/pdf/DejaVuSans.ttf?url';
import mapUrl from '../assets/croquis-salon.webp?url';
import { initialPosition, salon } from './salon-layout';
import { areaColors, serviceSizeFor } from './service-areas';
import type { ReceptionReport } from './reception';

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

type InvitationEntry = { code: string; name: string; adults: number; children: number };

function invitationsByTable(report: ReceptionReport) {
  const sections = new Map<number | null, InvitationEntry[]>();
  for (const invitation of report.invitations) {
    const entries = new Map<number | null, InvitationEntry>();
    for (const pass of invitation.passes) {
      let entry = entries.get(pass.table);
      if (!entry) {
        entry = { code: invitation.code, name: invitation.name, adults: 0, children: 0 };
        entries.set(pass.table, entry);
        const section = sections.get(pass.table) ?? [];
        section.push(entry);
        sections.set(pass.table, section);
      }
      if (pass.kind === 'adult') entry.adults++;
      else entry.children++;
    }
  }
  return sections;
}

function passSummary({ adults, children }: InvitationEntry) {
  const labels: string[] = [];
  if (adults) labels.push(adults === 1 ? '1 adulto' : adults + ' adultos');
  if (children) labels.push(children === 1 ? '1 niño' : children + ' niños');
  return labels.join('  ·  ');
}

// PDF matrices use points and a bottom-left origin. Rotate the entire marker
// clockwise around the same center as the editor, including both lines of text.
function rotateMarker(doc: jsPDF, x: number, y: number, degrees: number) {
  if (!degrees) return;
  const scale = doc.internal.scaleFactor;
  const cx = x * scale, cy = (doc.internal.pageSize.getHeight() - y) * scale;
  const radians = degrees * Math.PI / 180;
  const c = Math.cos(radians), s = Math.sin(radians);
  doc.setCurrentTransformationMatrix(doc.Matrix(
    c, -s, s, c, (1 - c) * cx - s * cy, (1 - c) * cy + s * cx
  ));
}

export async function downloadReceptionPdf(report: ReceptionReport) {
  const [font, map] = await Promise.all([fontData(), report.tables.length || report.areas.length ? mapData() : null]);
  const doc = new jsPDF({ unit: 'mm', format: 'letter', compress: true, putOnlyUsedFonts: true });
  doc.addFileToVFS('DejaVuSans.ttf', font);
  doc.addFont('DejaVuSans.ttf', 'Invitados', 'normal');
  doc.setProperties({ title: 'Invitaciones por mesa · Edgar y Brenda', author: 'Edgar y Brenda' });

  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 17, inner = width - 2 * margin, bottom = height - 20;
  const nameX = margin + 32;
  const sectionHeight = 9, lineHeight = 5;
  const date = new Date().toLocaleDateString('es-MX', {
    year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Mexico_City'
  });
  let y = 0;

  function heading(title: string) {
    doc.setFont('Invitados', 'normal').setFontSize(9).setTextColor('#58694F');
    doc.text('EDGAR & BRENDA', margin, 17);
    doc.setFont('Invitados', 'normal').setFontSize(8).text(date, width - margin, 17, { align: 'right' });
    doc.setFont('Invitados', 'normal').setFontSize(23).setTextColor('#314637').text(title, margin, 32);
    y = 40;
  }

  function tableHeading(title: string) {
    doc.setFillColor('#E9EEE6').roundedRect(margin, y, inner, sectionHeight, 1, 1, 'F');
    doc.setFont('Invitados', 'normal').setFontSize(11).setTextColor('#304835');
    doc.text(title, margin + 3, y + 6);
    y += sectionHeight;
  }

  heading('Invitaciones por mesa');
  const sections = invitationsByTable(report);
  const tableNumbers = [...sections.keys()].filter(n => n !== null).sort((a, b) => a - b);
  const order: (number | null)[] = tableNumbers;
  if (sections.has(null)) order.push(null);
  for (const table of order) {
    const title = table === null ? 'Pases por asignar' : 'Mesa ' + table;
    const entries = sections.get(table)!;
    for (const [i, entry] of entries.entries()) {
      doc.setFont('Invitados', 'normal').setFontSize(11);
      const lines: string[] = doc.splitTextToSize(entry.name, width - margin - nameX - 3);
      const rowHeight = 12 + lines.length * lineHeight;
      if (y + rowHeight + (i === 0 ? sectionHeight : 0) > bottom) {
        doc.addPage();
        heading('Invitaciones por mesa');
        tableHeading(i === 0 ? title : title + ' (continuación)');
      } else if (i === 0) {
        tableHeading(title);
      }
      doc.setFont('Invitados', 'normal').setFontSize(9).setTextColor('#56674D');
      doc.text(entry.code, margin + 3, y + 6.5);
      doc.setFont('Invitados', 'normal').setFontSize(11).setTextColor('#28392C');
      lines.forEach((line, index) => doc.text(line, nameX, y + 6.5 + index * lineHeight));
      doc.setFontSize(9).setTextColor('#50594F').text(passSummary(entry), nameX, y + 7 + lines.length * lineHeight);
      y += rowHeight;
      doc.setDrawColor('#DADFD6').setLineWidth(0.15).line(margin, y, width - margin, y);
    }
    y += 4;
  }
  if (!order.length) {
    doc.setFont('Invitados', 'normal').setFontSize(11).setTextColor('#50594F');
    doc.text('Todavía no hay pases de recepción confirmados.', margin, y + 6);
    y += 16;
  }

  if (map) {
    const scale = inner / salon.width, mapHeight = salon.height * scale;
    if (y + 16 + mapHeight > bottom) {
      doc.addPage();
      heading(`Croquis del ${receptionRoomName}`);
    } else {
      doc.setFont('Invitados', 'normal').setFontSize(17).setTextColor('#314637');
      doc.text(`Croquis del ${receptionRoomName}`, margin, y + 9);
      y += 15;
    }
    doc.addImage(map, 'PNG', margin, y, inner, mapHeight);
    for (const area of report.areas) {
      const serviceSize = serviceSizeFor(area);
      const areaWidth = serviceSize.width * scale, areaHeight = serviceSize.height * scale;
      const p = area.position ?? area.home;
      const x = margin + p.x * scale, cy = y + p.y * scale;
      const colors = areaColors(area);
      doc.saveGraphicsState();
      rotateMarker(doc, x, cy, area.position?.rotation ?? 0);
      doc.setDrawColor(colors.border).setFillColor(colors.fill).setLineWidth(0.25);
      doc.roundedRect(x - areaWidth / 2, cy - areaHeight / 2, areaWidth, areaHeight, 3 * scale, 3 * scale, 'FD');
      doc.setFont('Invitados', 'normal').setTextColor('#FFFFFF').setFontSize(7);
      const widest = Math.max(...area.lines.map(line => doc.getTextWidth(line)));
      const fontSize = area.isBuffet ? 6.1 : area.lines.length === 1 ? 7 : area.isHeadTable ? 6.3 : 5.8;
      const size = Math.min(fontSize, 7 * (areaWidth - 1.5) / widest);
      doc.setFontSize(size);
      area.lines.forEach((line, i) => {
        const offset = (i - (area.lines.length - 1) / 2) * 2.45;
        doc.text(line, x, cy + offset + size * 0.12, { align: 'center' });
      });
      doc.restoreGraphicsState();
    }
    for (const t of report.tables) {
      const p = t.position ?? initialPosition(t.number);
      const x = margin + p.x * scale, cy = y + p.y * scale, radius = 3.3;
      doc.setDrawColor('#53674F').setFillColor('#F5F1E4').setLineWidth(0.3);
      if (t.shape === 'round') doc.circle(x, cy, radius, 'FD');
      else doc.roundedRect(x - radius, cy - radius, radius * 2, radius * 2, 0.6, 0.6, 'FD');
      doc.setTextColor('#283C2B').setFont('Invitados', 'normal').setFontSize(9);
      doc.text(String(t.number), x, cy + 1.05, { align: 'center' });
    }
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor('#CCD0C1').setLineWidth(0.2).line(margin, height - 14, width - margin, height - 14);
    doc.setTextColor('#5A6658').setFont('Invitados', 'normal').setFontSize(8);
    doc.text(receptionRoomName, margin, height - 9);
    doc.text(i + ' / ' + pages, width - margin, height - 9, { align: 'right' });
  }
  doc.save('Bodorrio_Mesas_e_Invitados.pdf');
}
