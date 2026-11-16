import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

export const config = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  dbPath: process.env.DB_PATH || path.resolve(rootDir, 'database', 'ys_rialto.db'),
  storageDir: path.resolve(rootDir, 'storage'),
  appName: "Y's Rialto Managing System",
  defaultCurrency: 'INR',
  currencySymbol: '₹',
};
