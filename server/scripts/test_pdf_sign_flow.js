import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PDFDocument } from 'pdf-lib';
import pkgPlaceholder from '@signpdf/placeholder-pdf-lib';
const { pdflibAddPlaceholder } = pkgPlaceholder;
import pkgUtils from '@signpdf/utils';
const { SUBFILTER_ADBE_PKCS7_DETACHED } = pkgUtils;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function test() {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]);
  page.drawText('Test Invoice for Digital Signing', { x: 50, y: 800, size: 16 });

  const widgetRect = [380, 50, 530, 135];
  
  pdflibAddPlaceholder({
    pdfDoc,
    pdfPage: page,
    reason: 'Rental Invoice Authentication',
    contactInfo: 'rental@ysrealto.com',
    name: 'MOHAMMED MAAZIN YASER',
    location: 'Kannur, Kerala, India',
    subFilter: SUBFILTER_ADBE_PKCS7_DETACHED,
    signatureLength: 8192,
    widgetRect,
    appName: "Y's Rialto Managing System",
  });

  const pdfWithPlaceholder = await pdfDoc.save({ useObjectStreams: false });
  const placeholderPath = path.resolve(__dirname, 'test_widget_placeholder.pdf');
  fs.writeFileSync(placeholderPath, pdfWithPlaceholder);
  console.log('Created placeholder PDF with widget, size:', pdfWithPlaceholder.length);

  const str = Buffer.from(pdfWithPlaceholder).toString('binary');
  const byteRangeMatch = str.match(/\/ByteRange\s*\[[^\]]+\]/);
  console.log('ByteRange string:', byteRangeMatch ? byteRangeMatch[0] : 'None');
}

test().catch(console.error);
