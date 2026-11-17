import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import pkgUtils from '@signpdf/utils';
const { Signer, SignPdfError } = pkgUtils;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class ProxKeySigner extends Signer {
  constructor(options = {}) {
    super();
    this.thumbprint = options.thumbprint || '';
    this.signerName = options.name || '';
    this.pin = options.pin || '';
    const candidatePaths = [
      path.resolve(__dirname, '..', 'scripts', 'sign_pdf_proxkey.ps1'),
      path.resolve(process.cwd(), 'server', 'scripts', 'sign_pdf_proxkey.ps1'),
      path.resolve(process.cwd(), 'scripts', 'sign_pdf_proxkey.ps1'),
    ];
    this.scriptPath = candidatePaths.find((p) => fs.existsSync(p)) || candidatePaths[0];
  }

  async sign(pdfBuffer) {
    const tmpDir = os.tmpdir();
    const id = Date.now() + '_' + Math.random().toString(36).substring(2, 8);
    const inputFile = path.join(tmpDir, `sign_in_${id}.bin`);
    const outputFile = path.join(tmpDir, `sign_out_${id}.bin`);

    try {
      fs.writeFileSync(inputFile, pdfBuffer);

      const psArgs = [
        '-NoProfile',
        '-ExecutionPolicy', 'Bypass',
        '-File', this.scriptPath,
        '-InputFile', inputFile,
        '-OutputFile', outputFile,
      ];
      if (this.thumbprint) {
        psArgs.push('-Thumbprint', this.thumbprint);
      }
      if (this.signerName) {
        psArgs.push('-SignerName', this.signerName);
      }
      if (this.pin) {
        psArgs.push('-Pin', this.pin);
      }
      if (process.env.NODE_ENV === 'test') {
        psArgs.push('-Silent');
      }

      await new Promise((resolve, reject) => {
        const ps = spawn('powershell.exe', psArgs);

        let stderr = '';
        let stdout = '';

        ps.stdout.on('data', (d) => { stdout += d.toString(); });
        ps.stderr.on('data', (d) => { stderr += d.toString(); });

        ps.on('close', (code) => {
          if (code === 0 && fs.existsSync(outputFile)) {
            resolve();
          } else {
            reject(new Error(`WD PROXKey signing failed (code ${code}): ${stderr || stdout}`));
          }
        });

        ps.on('error', reject);
      });

      const signature = fs.readFileSync(outputFile);
      return signature;
    } finally {
      try { if (fs.existsSync(inputFile)) fs.unlinkSync(inputFile); } catch (e) {}
      try { if (fs.existsSync(outputFile)) fs.unlinkSync(outputFile); } catch (e) {}
    }
  }
}
