import fs from 'fs';
import path from 'path';
import { signPdfWithProxKey } from '../utils/cryptoPdfSigner.js';

async function run() {
  const inputPdf = path.resolve('storage', 'invoices', '2026', '10', '301_H_October_2026.pdf');
  const outputPdf = path.resolve('storage', 'invoices', '2026', '10', '301_H_October_2026_signed.pdf');

  console.log('Reading input PDF:', inputPdf);
  const pdfBuffer = fs.readFileSync(inputPdf);

  console.log('Starting cryptographic signature with WD PROXKey token...');
  console.log('>>> A WD PROXKey PIN prompt will appear on your screen! Please enter your PIN and click OK. <<<');

  const signedBuffer = await signPdfWithProxKey(pdfBuffer, {
    name: 'MOHAMMED MAAZIN YASER',
    location: 'Kannur, Kerala, India',
    reason: 'Rental Invoice Authentication',
  });

  fs.writeFileSync(outputPdf, signedBuffer);
  console.log('SUCCESS: Cryptographically signed PDF written to:', outputPdf);
  console.log('Signed file size:', signedBuffer.length);
}

run().catch((err) => {
  console.error('Signing failed:', err.message);
  process.exit(1);
});
