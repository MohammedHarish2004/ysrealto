import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { config } from './config/index.js';
import routes from './routes/index.js';
import { runMigrations } from './database/migrate.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientDistPath = path.resolve(__dirname, '..', 'client', 'dist');

// Prevent server crash on unhandled promise rejections / uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('[FATAL] Uncaught Exception — server staying alive:', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[FATAL] Unhandled Rejection — server staying alive:', reason);
});

const app = express();

// Middleware
app.use(cors({
  origin: '*', // Allow frontend dev server
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging in development
if (config.nodeEnv !== 'test') {
  app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    next();
  });
}

// API Routes
app.use('/api', routes);

// Serve built frontend statically
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({
    success: false,
    message: 'Internal server error occurred',
    error: config.nodeEnv === 'development' ? err.message : undefined,
  });
});

// Run migrations on start and listen on 0.0.0.0
const PORT = config.port || 5000;

const startServer = async () => {
  try {
    await runMigrations();
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`===============================================`);
      console.log(` ${config.appName} API Server `);
      console.log(` Running on port: http://0.0.0.0:${PORT} `);
      console.log(`===============================================`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

export { startServer };

// Start if executed directly
const isDirectExecution = process.argv[1] && (
  process.argv[1].endsWith('app.js') ||
  process.argv[1].endsWith('server') ||
  import.meta.url.endsWith(process.argv[1])
);

if (isDirectExecution) {
  startServer();
}

export default app;
