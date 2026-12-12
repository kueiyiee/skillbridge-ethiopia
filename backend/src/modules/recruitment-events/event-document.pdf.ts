import PDFDocument from 'pdfkit';
import { resolve as resolvePath } from 'node:path';
import { drawReportQr } from '../report-verification/report-identity.pdf';

const latinFontPath = resolvePath(process.cwd(), 'node_modules/@fontsource/noto-sans-ethiopic/files/noto-sans-ethiopic-latin-400-normal.woff');
const latinBoldFontPath = resolvePath(process.cwd(), 'node_modules/@fontsource/noto-sans-ethiopic/files/noto-sans-ethiopic-latin-700-normal.woff');
const ethiopicFontPath = resolvePath(process.cwd(), 'node_modules/@fontsource/noto-sans-ethiopic/files/noto-sans-ethiopic-ethiopic-400-normal.woff');
const ethiopic = /[\u1200-\u137f\u1380-\u139f\u2d80-\u2ddf]/u;
const segments = (value: string) => value.match(/[\u1200-\u137f\u1380-\u139f\u2d80-\u2ddf]+|[^\u1200-\u137f\u1380-\u139f\u2d80-\u2ddf]+/gu) ?? [''];

function drawText(doc: PDFKit.PDFDocument, value: string, x: number, y: number, width: number, size: number, color: string, bold = false) {
  let cursorY = y;
  for (const segment of segments(value)) {
    doc.font(ethiopic.test(segment) ? 'Ethiopic' : bold ? 'LatinBold' : 'Latin').fontSize(size).fillColor(color);
    doc.text(segment, x, cursorY, { width, lineGap: 2 });
    cursorY = doc.y;
  }
  return cursorY;
}

export interface EventInvitationSnapshot {
  reference: string;
  verificationUrl: string;
  documentHash: string;
  version: number;
  eventType: 'INTERVIEW' | 'EXAMINATION';
  title: string;
  startsAt: string;
  endsAt: string | null;
  timeZone: string;
  location: string | null;
  instructions: string | null;
  candidateName: string;
  jobTitle: string;
  employerName: string;
  generatedAt: string;
}

export function createEventInvitationPdf(snapshot: EventInvitationSnapshot, logo?: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: { Title: snapshot.title, Author: snapshot.employerName, Subject: 'Recruitment event invitation' },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.registerFont('Latin', latinFontPath);
    doc.registerFont('LatinBold', latinBoldFontPath);
    doc.registerFont('Ethiopic', ethiopicFontPath);

    const left = 48;
    const width = doc.page.width - 96;
    doc.save().fillColor('#0B1727').rect(0, 0, doc.page.width, 110).fill().restore();
    drawText(doc, 'SKILLBRIDGE ETHIOPIA  /  RECRUITMENT', left, 30, width - 100, 9, '#67E8F9', true);
    drawText(doc, snapshot.eventType === 'INTERVIEW' ? 'Interview invitation' : 'Examination invitation', left, 52, width - 100, 21, '#FFFFFF', true);
    if (logo) {
      try {
        doc.image(logo, doc.page.width - 132, 22, { fit: [80, 68], align: 'right', valign: 'center' });
      } catch (error) {
        reject(error);
        return;
      }
    }

    let y = 142;
    const line = (label: string, value: string) => {
      const labelEnd = drawText(doc, label, left, y, 140, 9, '#0F2942', true);
      const valueEnd = drawText(doc, value || 'Details to be confirmed', left + 145, y, width - 145, 10, '#334155');
      y = Math.max(y + 24, labelEnd + 10, valueEnd + 10);
    };
    line('Candidate', snapshot.candidateName);
    line('Organization', snapshot.employerName);
    line('Position', snapshot.jobTitle);
    line('Event', snapshot.title);
    line('Date and time', new Intl.DateTimeFormat('en-ET', {
      dateStyle: 'full', timeStyle: 'short', timeZone: snapshot.timeZone,
    }).format(new Date(snapshot.startsAt)));
    if (snapshot.endsAt) {
      line('End time', new Intl.DateTimeFormat('en-ET', {
        dateStyle: 'full', timeStyle: 'short', timeZone: snapshot.timeZone,
      }).format(new Date(snapshot.endsAt)));
    }
    line('Time zone', snapshot.timeZone);
    line('Location', snapshot.location || 'The organization will provide details');
    y += 12;
    y = drawText(doc, 'Instructions', left, y, width, 10, '#0F2942', true) + 10;
    y = drawText(doc, snapshot.instructions || 'Please contact the organization through your application conversation if you need assistance.', left, y, width, 10, '#334155') + 18;
    let footerY = Math.max(610, y);
    if (footerY + 120 > doc.page.height - 36) {
      doc.addPage();
      footerY = 60;
    }
    doc.save().strokeColor('#CBD5E1').moveTo(left, footerY).lineTo(doc.page.width - left, footerY).stroke().restore();
    drawText(doc, 'VERIFY THIS INVITATION', left, footerY + 16, 200, 8, '#0E7490', true);
    drawText(doc, `Reference: ${snapshot.reference}  ·  Version ${snapshot.version}`, left, footerY + 34, 330, 8, '#475569');
    drawText(doc, `Issued ${new Date(snapshot.generatedAt).toISOString()} · SHA-256 ${snapshot.documentHash}`, left, footerY + 52, 330, 7, '#64748B');
    drawReportQr(doc, snapshot.verificationUrl, doc.page.width - 144, footerY + 12, 92);
    drawText(doc, 'This verifies issuance and the archived invitation data.', left, footerY + 72, 330, 7, '#64748B');
    doc.end();
  });
}
