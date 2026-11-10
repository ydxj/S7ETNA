import { config } from '../src/config/env';

// Tests always run against the isolated test database, never the development one.
process.env.NODE_ENV = 'test';
config();
if (!process.env.TEST_DATABASE_URL) throw new Error('TEST_DATABASE_URL must be set for tests');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.DEMO_MODE = 'true';
process.env.AI_PROVIDER = 'mock';
process.env.DOCUMENT_STORAGE_DIR = './storage/test-documents';
