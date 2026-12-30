import { db } from '@/db/client';
import { workspaces } from '@/db/schema';
import { v4 as uuid } from 'uuid';

// Quick seed for development
const seedDb = () => {
  try {
    const existing = db.select().from(workspaces).where({ slug: 'default' }).get();
    if (existing) {
      console.log('Default workspace already exists');
      return;
    }

    const workspace = db.insert(workspaces).values({
      name: 'Default Workspace',
      slug: 'default',
      createdById: 'system',
    }).returning().get();

    console.log('Seeded default workspace:', workspace.id);
  } catch (err) {
    console.error('Seed error:', err);
  }
};

seedDb();
