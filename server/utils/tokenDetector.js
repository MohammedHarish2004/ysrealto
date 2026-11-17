import { exec } from 'child_process';
import util from 'util';
import path from 'path';
import { fileURLToPath } from 'url';

const execAsync = util.promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const scriptPath = path.resolve(__dirname, '..', 'scripts', 'universal_token_check.ps1');

/**
 * Universal USB Token Detector for any Windows laptop / desktop
 * Checks:
 * 1. PnP entities (SmartCardReader class, Watchdata, WDIND, PROXKey, ePass, mToken)
 * 2. Hardware IDs (VID_163C Watchdata, VID_096E ePass/Feitian, VID_0529 SafeNet)
 * 3. Active background utilities (WDAdmintool, SP_CertMND, PROXKey)
 * 4. Registered Windows Cryptographic Service Providers (CSP)
 * 
 * @returns {Promise<{ connected: boolean, details?: string }>}
 */
export const checkUsbTokenPresentDetailed = async () => {
  try {
    const cmd = `powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}"`;
    const { stdout } = await execAsync(cmd, { timeout: 4000 });
    if (stdout && stdout.trim()) {
      const parsed = JSON.parse(stdout.trim());
      return parsed;
    }
    return { connected: false };
  } catch (err) {
    console.error('Error checking USB token:', err.message);
    return { connected: false };
  }
};

/**
 * Checks if the USB token hardware is currently connected to the PC
 * @returns {Promise<boolean>}
 */
export const checkUsbTokenPresent = async () => {
  const result = await checkUsbTokenPresentDetailed();
  return !!result.connected;
};
