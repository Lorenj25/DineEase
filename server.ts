import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  calculateOrderTotals,
  canTransitionOrderStatus,
  canTransitionReservationStatus,
  findConflictingReservation,
  formatPHP,
  generateReferenceCode,
  isPaymentMethodValidForOrderType,
  isValidImageUrl,
  maskEmail,
  type OrderStatus,
  type ReservationStatus,
} from './src/lib/domain.ts';
import {
  extractAuthOptional,
  hashPassword,
  requireAuth,
  requireRoles,
  sanitizeUser,
  signToken,
  verifyPassword,
  type AuthRequest,
} from './server/auth.ts';
import { dispatchEmailNotification, isEmailJsConfigured } from './server/emailjs.ts';
import { activePaymentAdapter, isPayMongoConfigured } from './server/payments.ts';
import { hydrateOrders, mutateDb, readDb } from './server/store.ts';

const PORT = Number(process.env['PORT'] || 3000);
const app = express();
app.use(express.json({ limit: '3mb' }));

// Disable client caching on API responses
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  password: z.string().min(6).max(128),
  phone: z.string().trim().max(30).optional().default(''),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(180),
  password: z.string().min(1).max(128),
});

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30),
});

const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(260).optional().default(''),
  sortOrder: z.number().int().min(0).max(999).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

const menuItemSchema = z.object({
  categoryId: z.number().int().positive(),
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().min(4).max(500),
  price: z.number().finite().positive().max(100000),
  imageUrl: z.string().trim().max(2_000_000).optional().default(''),
  prepMinutes: z.number().int().min(1).max(180).optional().default(15),
  isAvailable: z.boolean().optional().default(true),
  isFeatured: z.boolean().optional().default(false),
  isArchived: z.boolean().optional().default(false),
});

const tableSchema = z.object({
  tableCode: z.string().trim().min(2).max(20),
  capacity: z.number().int().min(1).max(24),
  zone: z.string().trim().min(2).max(60),
  isActive: z.boolean().optional().default(true),
  notes: z.string().trim().max(200).optional().default(''),
});

const createOrderSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerEmail: z.string().trim().email().max(180),
  customerPhone: z.string().trim().min(5).max(30),
  orderType: z.enum(['dine_in', 'takeout']),
  tableId: z.number().int().positive().nullable().optional().default(null),
  paymentMethod: z.enum(['cash_on_dine_in', 'cash_on_pickup']),
  specialNotes: z.string().trim().max(400).optional().default(''),
  items: z
    .array(
      z.object({
        menuItemId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(50),
      }),
    )
    .min(1)
    .max(40),
});

const createReservationSchema = z.object({
  tableId: z.number().int().positive(),
  guestName: z.string().trim().min(2).max(120),
  guestEmail: z.string().trim().email().max(180),
  guestPhone: z.string().trim().min(5).max(30),
  reservationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timeSlot: z.string().regex(/^\d{2}:\d{2}$/),
  partySize: z.number().int().min(1).max(24),
  occasionNotes: z.string().trim().max(300).optional().default(''),
});

function formatZodError(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ');
}

function parseIdParam(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

async function logNotification(input: {
  recipientEmail: string;
  recipientName: string;
  eventType: string;
  subject: string;
  referenceCode: string;
  messageBody: string;
  payloadSummary: Record<string, string | number | boolean>;
}) {
  const dispatch = await dispatchEmailNotification(input);
  return mutateDb((db) => {
    const id = db.meta.nextIds.notifications++;
    const record = {
      id,
      recipientEmail: input.recipientEmail,
      recipientName: input.recipientName,
      eventType: input.eventType,
      subject: input.subject,
      referenceCode: input.referenceCode,
      provider: dispatch.provider,
      status: dispatch.status,
      payloadSummary: input.payloadSummary,
      errorMessage: dispatch.errorMessage,
      createdAt: new Date().toISOString(),
    };
    db.notifications.unshift(record);
    return record;
  });
}

// --- HEALTH ---
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'DineEase API' });
});

// --- AUTHENTICATION ---
app.get('/api/auth/status', (_req, res) => {
  const db = readDb();
  const hasAdmin = db.users.some((u) => u.role === 'admin' && u.isActive);
  res.json({
    needsAdminSetup: !hasAdmin,
    emailJsConfigured: isEmailJsConfigured(),
    payMongoConfigured: isPayMongoConfigured(),
  });
});

app.post('/api/auth/setup-admin', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  try {
    const adminPasscode = process.env['ADMIN_PASSCODE'];
    if (adminPasscode && parsed.data.password !== adminPasscode) {
      res.status(403).json({
        error: 'Initial admin setup must match the configured ADMIN_PASSCODE secret.',
      });
      return;
    }

    const user = mutateDb((db) => {
      if (db.users.some((u) => u.role === 'admin')) {
        throw new Error('ADMIN_EXISTS');
      }
      const normalizedEmail = parsed.data.email.toLowerCase();
      if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        throw new Error('EMAIL_EXISTS');
      }
      const id = db.meta.nextIds.users++;
      const created = {
        id,
        fullName: parsed.data.fullName,
        email: normalizedEmail,
        phone: parsed.data.phone,
        role: 'admin' as const,
        isActive: true,
        passwordHash: hashPassword(parsed.data.password),
        createdAt: new Date().toISOString(),
      };
      db.users.push(created);
      return sanitizeUser(created);
    });

    const token = signToken(user);
    res.status(201).json({ token, user });
  } catch (error) {
    if (error instanceof Error && error.message === 'ADMIN_EXISTS') {
      res.status(409).json({ error: 'An administrator account has already been configured.' });
      return;
    }
    if (error instanceof Error && error.message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    console.error('Admin setup failed:', error);
    res.status(500).json({ error: 'Could not initialize administrator account.' });
  }
});

app.post('/api/auth/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  try {
    const user = mutateDb((db) => {
      const normalizedEmail = parsed.data.email.toLowerCase();
      if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        throw new Error('EMAIL_EXISTS');
      }
      const id = db.meta.nextIds.users++;
      const created = {
        id,
        fullName: parsed.data.fullName,
        email: normalizedEmail,
        phone: parsed.data.phone,
        role: 'customer' as const,
        isActive: true,
        passwordHash: hashPassword(parsed.data.password),
        createdAt: new Date().toISOString(),
      };
      db.users.push(created);
      return sanitizeUser(created);
    });

    const token = signToken(user);
    res.status(201).json({ token, user });
  } catch (error) {
    if (error instanceof Error && error.message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'An account with that email already exists.' });
      return;
    }
    console.error('Registration failed:', error);
    res.status(500).json({ error: 'Could not register account.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const db = readDb();
  const normalizedEmail = parsed.data.email.toLowerCase();
  const found = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
  if (!found || !verifyPassword(parsed.data.password, found.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (!found.isActive) {
    res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
    return;
  }

  const user = sanitizeUser(found);
  const token = signToken(user);
  res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  const db = readDb();
  const found = db.users.find((u) => u.id === req.auth!.sub);
  if (!found) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  res.json({ user: sanitizeUser(found) });
});

app.put('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const updated = mutateDb((db) => {
    const found = db.users.find((u) => u.id === req.auth!.sub);
    if (!found) return null;
    found.fullName = parsed.data.fullName;
    found.phone = parsed.data.phone;
    return sanitizeUser(found);
  });
  if (!updated) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  res.json({ user: updated });
});

// --- USERS (ADMIN ONLY) ---
app.get('/api/users', requireAuth, requireRoles('admin'), (_req, res) => {
  const db = readDb();
  res.json({ users: db.users.map(sanitizeUser) });
});

app.post('/api/users', requireAuth, requireRoles('admin'), (req, res) => {
  const schema = registerSchema.extend({
    role: z.enum(['admin', 'staff', 'customer']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  try {
    const user = mutateDb((db) => {
      const normalizedEmail = parsed.data.email.toLowerCase();
      if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        throw new Error('EMAIL_EXISTS');
      }
      const id = db.meta.nextIds.users++;
      const created = {
        id,
        fullName: parsed.data.fullName,
        email: normalizedEmail,
        phone: parsed.data.phone,
        role: parsed.data.role,
        isActive: true,
        passwordHash: hashPassword(parsed.data.password),
        createdAt: new Date().toISOString(),
      };
      db.users.push(created);
      return sanitizeUser(created);
    });
    res.status(201).json({ user });
  } catch (error) {
    if (error instanceof Error && error.message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'Email is already registered.' });
      return;
    }
    res.status(500).json({ error: 'Could not create user.' });
  }
});

app.patch('/api/users/:id', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const id = parseIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid user ID.' });
    return;
  }
  const parsed = z
    .object({
      role: z.enum(['admin', 'staff', 'customer']).optional(),
      isActive: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  try {
    const updated = mutateDb((db) => {
      const target = db.users.find((u) => u.id === id);
      if (!target) return null;
      if (target.id === req.auth!.sub && parsed.data.isActive === false) {
        throw new Error('SELF_LOCKOUT');
      }
      if (parsed.data.role !== undefined) target.role = parsed.data.role;
      if (parsed.data.isActive !== undefined) target.isActive = parsed.data.isActive;
      return sanitizeUser(target);
    });

    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: updated });
  } catch (error) {
    if (error instanceof Error && error.message === 'SELF_LOCKOUT') {
      res.status(400).json({ error: 'You cannot deactivate your own administrator account.' });
      return;
    }
    res.status(500).json({ error: 'Could not update user.' });
  }
});

// --- CATEGORIES ---
app.get('/api/categories', (_req, res) => {
  const db = readDb();
  const categories = [...db.categories].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  res.json({ categories });
});

app.post('/api/categories', requireAuth, requireRoles('admin'), (req, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  try {
    const category = mutateDb((db) => {
      if (
        db.categories.some((c) => c.name.toLowerCase() === parsed.data.name.toLowerCase())
      ) {
        throw new Error('DUP_CATEGORY');
      }
      const created = {
        id: db.meta.nextIds.categories++,
        name: parsed.data.name,
        description: parsed.data.description,
        sortOrder: parsed.data.sortOrder,
        isActive: parsed.data.isActive,
        createdAt: new Date().toISOString(),
      };
      db.categories.push(created);
      return created;
    });
    res.status(201).json({ category });
  } catch (error) {
    if (error instanceof Error && error.message === 'DUP_CATEGORY') {
      res.status(409).json({ error: 'A category with this name already exists.' });
      return;
    }
    res.status(500).json({ error: 'Could not create category.' });
  }
});

app.put('/api/categories/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = parseIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid category ID.' });
    return;
  }
  const parsed = categorySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const updated = mutateDb((db) => {
    const found = db.categories.find((c) => c.id === id);
    if (!found) return null;
    if (parsed.data.name !== undefined) found.name = parsed.data.name;
    if (parsed.data.description !== undefined) found.description = parsed.data.description;
    if (parsed.data.sortOrder !== undefined) found.sortOrder = parsed.data.sortOrder;
    if (parsed.data.isActive !== undefined) found.isActive = parsed.data.isActive;
    return found;
  });
  if (!updated) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  res.json({ category: updated });
});

app.delete('/api/categories/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = parseIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid category ID.' });
    return;
  }
  try {
    const deleted = mutateDb((db) => {
      if (db.menuItems.some((m) => m.categoryId === id && !m.isArchived)) {
        throw new Error('CATEGORY_IN_USE');
      }
      const idx = db.categories.findIndex((c) => c.id === id);
      if (idx === -1) return false;
      db.categories.splice(idx, 1);
      return true;
    });
    if (!deleted) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === 'CATEGORY_IN_USE') {
      res
        .status(409)
        .json({ error: 'Move or archive menu items in this category before deleting it.' });
      return;
    }
    res.status(500).json({ error: 'Could not delete category.' });
  }
});

// --- MENU ITEMS ---
app.get('/api/menu', (req, res) => {
  const db = readDb();
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
  const includeArchived = req.query.includeArchived === '1';

  const items = db.menuItems.filter((item) => {
    if (!includeArchived && item.isArchived) return false;
    if (categoryId && item.categoryId !== categoryId) return false;
    if (search) {
      const cat = db.categories.find((c) => c.id === item.categoryId);
      const haystack = `${item.name} ${item.description} ${cat?.name ?? ''}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  res.json({ items });
});

app.post('/api/menu', requireAuth, requireRoles('admin'), (req, res) => {
  const parsed = menuItemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  if (!isValidImageUrl(parsed.data.imageUrl)) {
    res.status(400).json({ error: 'Image URL must be an https/http URL or PNG/JPEG/WebP data URI.' });
    return;
  }
  try {
    const item = mutateDb((db) => {
      if (!db.categories.some((c) => c.id === parsed.data.categoryId)) {
        throw new Error('CATEGORY_MISSING');
      }
      const now = new Date().toISOString();
      const created = {
        id: db.meta.nextIds.menuItems++,
        ...parsed.data,
        createdAt: now,
        updatedAt: now,
      };
      db.menuItems.push(created);
      return created;
    });
    res.status(201).json({ item });
  } catch (error) {
    if (error instanceof Error && error.message === 'CATEGORY_MISSING') {
      res.status(400).json({ error: 'Selected category does not exist.' });
      return;
    }
    res.status(500).json({ error: 'Could not create menu item.' });
  }
});

app.put('/api/menu/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = parseIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid menu item ID.' });
    return;
  }
  const parsed = menuItemSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  if (parsed.data.imageUrl !== undefined && !isValidImageUrl(parsed.data.imageUrl)) {
    res.status(400).json({ error: 'Image URL must be an https/http URL or PNG/JPEG/WebP data URI.' });
    return;
  }
  try {
    const updated = mutateDb((db) => {
      const found = db.menuItems.find((m) => m.id === id);
      if (!found) return null;
      if (
        parsed.data.categoryId !== undefined &&
        !db.categories.some((c) => c.id === parsed.data.categoryId)
      ) {
        throw new Error('CATEGORY_MISSING');
      }
      Object.assign(found, parsed.data, { updatedAt: new Date().toISOString() });
      return found;
    });
    if (!updated) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }
    res.json({ item: updated });
  } catch (error) {
    if (error instanceof Error && error.message === 'CATEGORY_MISSING') {
      res.status(400).json({ error: 'Selected category does not exist.' });
      return;
    }
    res.status(500).json({ error: 'Could not update menu item.' });
  }
});

app.delete('/api/menu/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = parseIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid menu item ID.' });
    return;
  }
  const ok = mutateDb((db) => {
    const found = db.menuItems.find((m) => m.id === id);
    if (!found) return false;
    // Archive safely to preserve historical order item references
    found.isArchived = true;
    found.isAvailable = false;
    found.updatedAt = new Date().toISOString();
    return true;
  });
  if (!ok) {
    res.status(404).json({ error: 'Menu item not found.' });
    return;
  }
  res.json({ ok: true });
});

// --- TABLES ---
app.get('/api/tables', (_req, res) => {
  const db = readDb();
  res.json({ tables: db.tables });
});

app.get('/api/tables/availability', (req, res) => {
  const date = typeof req.query.date === 'string' ? req.query.date : '';
  const timeSlot = typeof req.query.timeSlot === 'string' ? req.query.timeSlot : '';
  const partySize = Number(req.query.partySize || 2);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(timeSlot)) {
    res.status(400).json({ error: 'Provide a valid reservation date and time slot.' });
    return;
  }

  const db = readDb();
  const tables = db.tables.map((table) => {
    if (!table.isActive) {
      return { ...table, available: false, reason: 'Temporarily closed' };
    }
    if (table.capacity < partySize) {
      return { ...table, available: false, reason: `Seats up to ${table.capacity}` };
    }
    const conflict = findConflictingReservation(db.reservations, {
      tableId: table.id,
      reservationDate: date,
      timeSlot,
      durationMinutes: 90,
    });
    if (conflict) {
      return { ...table, available: false, reason: 'Reserved at this time' };
    }
    return { ...table, available: true, reason: 'Available' };
  });

  res.json({ tables });
});

app.post('/api/tables', requireAuth, requireRoles('admin'), (req, res) => {
  const parsed = tableSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  try {
    const table = mutateDb((db) => {
      if (
        db.tables.some((t) => t.tableCode.toLowerCase() === parsed.data.tableCode.toLowerCase())
      ) {
        throw new Error('DUP_TABLE');
      }
      const created = { id: db.meta.nextIds.tables++, ...parsed.data };
      db.tables.push(created);
      return created;
    });
    res.status(201).json({ table });
  } catch (error) {
    if (error instanceof Error && error.message === 'DUP_TABLE') {
      res.status(409).json({ error: 'A table with this code already exists.' });
      return;
    }
    res.status(500).json({ error: 'Could not create table.' });
  }
});

app.put('/api/tables/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = parseIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid table ID.' });
    return;
  }
  const parsed = tableSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const updated = mutateDb((db) => {
    const found = db.tables.find((t) => t.id === id);
    if (!found) return null;
    Object.assign(found, parsed.data);
    return found;
  });
  if (!updated) {
    res.status(404).json({ error: 'Table not found.' });
    return;
  }
  res.json({ table: updated });
});

app.delete('/api/tables/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = parseIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid table ID.' });
    return;
  }
  try {
    const ok = mutateDb((db) => {
      if (
        db.reservations.some(
          (r) => r.tableId === id && (r.status === 'pending' || r.status === 'approved'),
        )
      ) {
        throw new Error('TABLE_RESERVED');
      }
      const idx = db.tables.findIndex((t) => t.id === id);
      if (idx === -1) return false;
      db.tables.splice(idx, 1);
      return true;
    });
    if (!ok) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === 'TABLE_RESERVED') {
      res.status(409).json({ error: 'Cannot delete a table with active reservations.' });
      return;
    }
    res.status(500).json({ error: 'Could not delete table.' });
  }
});

// --- ORDERS ---
app.get('/api/orders', requireAuth, (req: AuthRequest, res) => {
  const db = readDb();
  const isPrivileged = req.auth!.role === 'admin' || req.auth!.role === 'staff';
  const filtered = isPrivileged
    ? db.orders
    : db.orders.filter((o) => o.customerId === req.auth!.sub);
  const hydrated = hydrateOrders(
    db,
    [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  );
  res.json({ orders: hydrated });
});

app.get('/api/orders/lookup/:orderNumber', (req, res) => {
  const orderNumber = req.params.orderNumber.trim().toUpperCase();
  const db = readDb();
  const found = db.orders.find((o) => o.orderNumber.toUpperCase() === orderNumber);
  if (!found) {
    res.status(404).json({ error: 'No order found with that order number.' });
    return;
  }
  const [hydrated] = hydrateOrders(db, [found]);
  res.json({
    order: {
      ...hydrated,
      customerEmail: maskEmail(hydrated.customerEmail),
      customerPhone: '',
      maskedEmail: maskEmail(hydrated.customerEmail),
    },
  });
});

app.post('/api/orders', extractAuthOptional, async (req: AuthRequest, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  try {
    const dbSnapshot = readDb();
    const pricedItems = parsed.data.items.map((entry) => {
      const dish = dbSnapshot.menuItems.find(
        (m) => m.id === entry.menuItemId && !m.isArchived && m.isAvailable,
      );
      if (!dish) {
        throw new Error(`ITEM_UNAVAILABLE:${entry.menuItemId}`);
      }
      return {
        menuItemId: dish.id,
        itemName: dish.name,
        unitPrice: dish.price,
        quantity: entry.quantity,
        lineTotal: Math.round(dish.price * entry.quantity * 100) / 100,
      };
    });

    const totals = calculateOrderTotals(pricedItems, parsed.data.orderType);

    if (parsed.data.orderType === 'dine_in' && parsed.data.tableId) {
      const table = dbSnapshot.tables.find((t) => t.id === parsed.data.tableId && t.isActive);
      if (!table) {
        res.status(400).json({ error: 'Selected table is not available.' });
        return;
      }
    }

    if (!isPaymentMethodValidForOrderType(parsed.data.orderType, parsed.data.paymentMethod)) {
      res.status(400).json({
        error:
          parsed.data.orderType === 'dine_in'
            ? 'Dine-in orders must use Cash on Dine-in.'
            : 'Takeout orders must use Cash on Pickup.',
      });
      return;
    }

    const now = new Date().toISOString();
    const nextOrderSeq = dbSnapshot.meta.nextIds.orders;
    const orderNumber = generateReferenceCode('ORD', now, nextOrderSeq);

    const preparedPayment = await activePaymentAdapter.preparePayment({
      orderNumber,
      orderType: parsed.data.orderType,
      amount: totals.totalAmount,
      method: parsed.data.paymentMethod,
    });

    // Atomic transaction creating order, order items, and payment record together
    const createdOrder = mutateDb((db) => {
      const orderId = db.meta.nextIds.orders++;
      const orderRow = {
        id: orderId,
        orderNumber: generateReferenceCode('ORD', now, orderId),
        customerId: req.auth?.sub ?? null,
        customerName: parsed.data.customerName,
        customerEmail: parsed.data.customerEmail.toLowerCase(),
        customerPhone: parsed.data.customerPhone,
        orderType: parsed.data.orderType,
        tableId: parsed.data.orderType === 'dine_in' ? parsed.data.tableId : null,
        status: 'pending' as OrderStatus,
        subtotal: totals.subtotal,
        serviceFee: totals.serviceFee,
        totalAmount: totals.totalAmount,
        specialNotes: parsed.data.specialNotes,
        createdAt: now,
        updatedAt: now,
      };
      db.orders.unshift(orderRow);

      for (const item of pricedItems) {
        db.orderItems.push({
          id: db.meta.nextIds.orderItems++,
          orderId,
          ...item,
        });
      }

      db.payments.push({
        id: db.meta.nextIds.payments++,
        orderId,
        amount: totals.totalAmount,
        method: parsed.data.paymentMethod,
        status: preparedPayment.status,
        provider: preparedPayment.provider,
        providerReference: preparedPayment.providerReference,
        recordedBy: null,
        paidAt: null,
        createdAt: now,
      });

      return hydrateOrders(db, [orderRow])[0];
    });

    // Send notification strictly AFTER the database transaction commits
    const notification = await logNotification({
      recipientEmail: createdOrder.customerEmail,
      recipientName: createdOrder.customerName,
      eventType: 'order_submitted',
      subject: `Order Received — ${createdOrder.orderNumber}`,
      referenceCode: createdOrder.orderNumber,
      messageBody: `Hi ${createdOrder.customerName}, your DineEase ${createdOrder.orderType === 'dine_in' ? 'dine-in' : 'takeout'} order ${createdOrder.orderNumber} (${formatPHP(createdOrder.totalAmount)}) has been received and sent to our kitchen.`,
      payloadSummary: {
        order_number: createdOrder.orderNumber,
        order_type: createdOrder.orderType,
        total_amount: createdOrder.totalAmount,
        payment_method: parsed.data.paymentMethod,
        item_count: pricedItems.reduce((sum, i) => sum + i.quantity, 0),
      },
    });

    res.status(201).json({ order: createdOrder, notification });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('ITEM_UNAVAILABLE:')) {
      res.status(400).json({ error: 'One or more dishes in your cart are currently unavailable.' });
      return;
    }
    console.error('Order creation failed:', error);
    res.status(500).json({ error: 'Could not place order. Please try again.' });
  }
});

app.patch(
  '/api/orders/:id/status',
  requireAuth,
  requireRoles('admin', 'staff'),
  async (req: AuthRequest, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }
    const parsed = z
      .object({
        status: z.enum(['pending', 'preparing', 'ready', 'completed', 'cancelled']),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    try {
      const updated = mutateDb((db) => {
        const order = db.orders.find((o) => o.id === id);
        if (!order) return null;
        if (!canTransitionOrderStatus(order.status, parsed.data.status)) {
          throw new Error(`INVALID_TRANSITION:${order.status}->${parsed.data.status}`);
        }
        order.status = parsed.data.status;
        order.updatedAt = new Date().toISOString();
        return hydrateOrders(db, [order])[0];
      });

      if (!updated) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const notification = await logNotification({
        recipientEmail: updated.customerEmail,
        recipientName: updated.customerName,
        eventType: 'order_status_updated',
        subject: `Order ${updated.orderNumber} is now ${updated.status}`,
        referenceCode: updated.orderNumber,
        messageBody: `Hi ${updated.customerName}, your order ${updated.orderNumber} status has been updated to ${updated.status}.`,
        payloadSummary: {
          order_number: updated.orderNumber,
          status: updated.status,
          total_amount: updated.totalAmount,
        },
      });

      res.json({ order: updated, notification });
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('INVALID_TRANSITION:')) {
        res.status(400).json({ error: 'That status change is not allowed for the current order state.' });
        return;
      }
      console.error('Order status update failed:', error);
      res.status(500).json({ error: 'Could not update order status.' });
    }
  },
);

// --- RESERVATIONS ---
app.get('/api/reservations', requireAuth, (req: AuthRequest, res) => {
  const db = readDb();
  const isPrivileged = req.auth!.role === 'admin' || req.auth!.role === 'staff';
  const rows = isPrivileged
    ? db.reservations
    : db.reservations.filter((r) => r.customerId === req.auth!.sub);
  const sorted = [...rows].sort((a, b) =>
    `${b.reservationDate} ${b.timeSlot}`.localeCompare(`${a.reservationDate} ${a.timeSlot}`),
  );
  res.json({ reservations: sorted });
});

app.post('/api/reservations', extractAuthOptional, async (req: AuthRequest, res) => {
  const parsed = createReservationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  try {
    const now = new Date().toISOString();
    const reservation = mutateDb((db) => {
      const table = db.tables.find((t) => t.id === parsed.data.tableId && t.isActive);
      if (!table) throw new Error('TABLE_MISSING');
      if (table.capacity < parsed.data.partySize) throw new Error('CAPACITY_EXCEEDED');

      const conflict = findConflictingReservation(db.reservations, {
        tableId: parsed.data.tableId,
        reservationDate: parsed.data.reservationDate,
        timeSlot: parsed.data.timeSlot,
        durationMinutes: 90,
      });
      if (conflict) throw new Error('SLOT_CONFLICT');

      const id = db.meta.nextIds.reservations++;
      const created = {
        id,
        reservationCode: generateReferenceCode('RSV', parsed.data.reservationDate, id),
        customerId: req.auth?.sub ?? null,
        tableId: parsed.data.tableId,
        guestName: parsed.data.guestName,
        guestEmail: parsed.data.guestEmail.toLowerCase(),
        guestPhone: parsed.data.guestPhone,
        reservationDate: parsed.data.reservationDate,
        timeSlot: parsed.data.timeSlot,
        durationMinutes: 90,
        partySize: parsed.data.partySize,
        status: 'pending' as ReservationStatus,
        occasionNotes: parsed.data.occasionNotes,
        createdAt: now,
        updatedAt: now,
      };
      db.reservations.unshift(created);
      return created;
    });

    const notification = await logNotification({
      recipientEmail: reservation.guestEmail,
      recipientName: reservation.guestName,
      eventType: 'reservation_submitted',
      subject: `Reservation Request Received — ${reservation.reservationCode}`,
      referenceCode: reservation.reservationCode,
      messageBody: `Hi ${reservation.guestName}, we received your table request (${reservation.reservationCode}) for ${reservation.partySize} guests on ${reservation.reservationDate} at ${reservation.timeSlot}. Our team will confirm shortly.`,
      payloadSummary: {
        reservation_code: reservation.reservationCode,
        reservation_date: reservation.reservationDate,
        time_slot: reservation.timeSlot,
        party_size: reservation.partySize,
        status: 'pending',
      },
    });

    res.status(201).json({ reservation, notification });
  } catch (error) {
    if (error instanceof Error && error.message === 'TABLE_MISSING') {
      res.status(400).json({ error: 'Selected table is not available.' });
      return;
    }
    if (error instanceof Error && error.message === 'CAPACITY_EXCEEDED') {
      res.status(400).json({ error: 'That table cannot accommodate the selected number of guests.' });
      return;
    }
    if (error instanceof Error && error.message === 'SLOT_CONFLICT') {
      res.status(409).json({
        error: 'This table already has an approved reservation overlapping that time slot.',
      });
      return;
    }
    console.error('Reservation creation failed:', error);
    res.status(500).json({ error: 'Could not submit reservation.' });
  }
});

app.patch('/api/reservations/:id/status', requireAuth, async (req: AuthRequest, res) => {
  const id = parseIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid reservation ID.' });
    return;
  }
  const parsed = z
    .object({
      status: z.enum(['pending', 'approved', 'rejected', 'cancelled', 'completed']),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  try {
    const updated = mutateDb((db) => {
      const target = db.reservations.find((r) => r.id === id);
      if (!target) return null;

      const isPrivileged = req.auth!.role === 'admin' || req.auth!.role === 'staff';
      if (!isPrivileged) {
        if (target.customerId !== req.auth!.sub || parsed.data.status !== 'cancelled') {
          throw new Error('FORBIDDEN');
        }
      }

      if (!canTransitionReservationStatus(target.status, parsed.data.status)) {
        throw new Error('INVALID_TRANSITION');
      }

      if (parsed.data.status === 'approved') {
        const conflict = findConflictingReservation(db.reservations, {
          tableId: target.tableId,
          reservationDate: target.reservationDate,
          timeSlot: target.timeSlot,
          durationMinutes: target.durationMinutes,
          excludeReservationId: target.id,
        });
        if (conflict) throw new Error('SLOT_CONFLICT');
      }

      target.status = parsed.data.status;
      target.updatedAt = new Date().toISOString();
      return target;
    });

    if (!updated) {
      res.status(404).json({ error: 'Reservation not found.' });
      return;
    }

    const eventMap: Record<ReservationStatus, string> = {
      pending: 'reservation_submitted',
      approved: 'reservation_approved',
      rejected: 'reservation_rejected',
      cancelled: 'reservation_cancelled',
      completed: 'reservation_completed',
    };

    const notification = await logNotification({
      recipientEmail: updated.guestEmail,
      recipientName: updated.guestName,
      eventType: eventMap[updated.status],
      subject: `Reservation ${updated.status.charAt(0).toUpperCase() + updated.status.slice(1)} — ${updated.reservationCode}`,
      referenceCode: updated.reservationCode,
      messageBody: `Hi ${updated.guestName}, your reservation ${updated.reservationCode} for ${updated.reservationDate} at ${updated.timeSlot} has been marked as ${updated.status}.`,
      payloadSummary: {
        reservation_code: updated.reservationCode,
        reservation_date: updated.reservationDate,
        time_slot: updated.timeSlot,
        party_size: updated.partySize,
        status: updated.status,
      },
    });

    res.json({ reservation: updated, notification });
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      res.status(403).json({ error: 'Only staff or administrators can perform that update.' });
      return;
    }
    if (error instanceof Error && error.message === 'INVALID_TRANSITION') {
      res.status(400).json({ error: 'Invalid reservation status transition.' });
      return;
    }
    if (error instanceof Error && error.message === 'SLOT_CONFLICT') {
      res.status(409).json({
        error: 'Cannot approve: another approved reservation already occupies this table and time slot.',
      });
      return;
    }
    console.error('Reservation update failed:', error);
    res.status(500).json({ error: 'Could not update reservation.' });
  }
});

// --- PAYMENTS (ADMIN & STAFF) ---
app.get('/api/payments', requireAuth, requireRoles('admin', 'staff'), (_req, res) => {
  const db = readDb();
  const sorted = [...db.payments].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ payments: sorted });
});

app.patch(
  '/api/payments/:id',
  requireAuth,
  requireRoles('admin', 'staff'),
  (req: AuthRequest, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid payment ID.' });
      return;
    }
    const parsed = z
      .object({
        status: z.enum(['unpaid', 'paid', 'refunded']),
        method: z.enum(['cash_on_dine_in', 'cash_on_pickup']).optional(),
        providerReference: z.string().trim().max(120).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    if (parsed.data.status === 'refunded' && req.auth!.role !== 'admin') {
      res.status(403).json({ error: 'Only administrators can mark payments as refunded.' });
      return;
    }

    const updated = mutateDb((db) => {
      const payment = db.payments.find((p) => p.id === id);
      if (!payment) return null;
      payment.status = parsed.data.status;
      if (parsed.data.method) payment.method = parsed.data.method;
      if (parsed.data.providerReference !== undefined) {
        payment.providerReference = parsed.data.providerReference;
      }
      payment.recordedBy = req.auth!.sub;
      payment.paidAt = parsed.data.status === 'paid' ? new Date().toISOString() : payment.paidAt;
      return payment;
    });

    if (!updated) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }
    res.json({ payment: updated });
  },
);

// --- NOTIFICATIONS (ADMIN ONLY) ---
app.get('/api/notifications', requireAuth, requireRoles('admin'), (_req, res) => {
  const db = readDb();
  res.json({ notifications: db.notifications });
});

app.post('/api/notifications/test', requireAuth, requireRoles('admin'), async (req, res) => {
  const parsed = z
    .object({
      recipientEmail: z.string().trim().email().max(180),
      recipientName: z.string().trim().min(2).max(120),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const notification = await logNotification({
    recipientEmail: parsed.data.recipientEmail,
    recipientName: parsed.data.recipientName,
    eventType: 'emailjs_test',
    subject: 'DineEase Third-Party Email Integration Test',
    referenceCode: `TEST-${Date.now().toString().slice(-6)}`,
    messageBody: `Hi ${parsed.data.recipientName}, this confirms DineEase EmailJS notification routing is wired to your backend service.`,
    payloadSummary: {
      test_dispatch: true,
      emailjs_configured: isEmailJsConfigured(),
    },
  });

  res.status(201).json({ notification });
});

// --- REPORTS SUMMARY (ADMIN & STAFF) ---
app.get('/api/reports/summary', requireAuth, requireRoles('admin', 'staff'), (_req, res) => {
  const db = readDb();
  const validOrders = db.orders.filter((o) => o.status !== 'cancelled');
  const totalSales = Math.round(
    validOrders.reduce((sum, o) => sum + o.totalAmount, 0) * 100,
  ) / 100;

  const dailyMap = new Map<string, { sales: number; orders: number }>();
  const monthlyMap = new Map<string, { sales: number; orders: number }>();
  for (const order of validOrders) {
    const dayKey = order.createdAt.slice(0, 10);
    const monthKey = order.createdAt.slice(0, 7);
    const d = dailyMap.get(dayKey) || { sales: 0, orders: 0 };
    d.sales = Math.round((d.sales + order.totalAmount) * 100) / 100;
    d.orders += 1;
    dailyMap.set(dayKey, d);

    const m = monthlyMap.get(monthKey) || { sales: 0, orders: 0 };
    m.sales = Math.round((m.sales + order.totalAmount) * 100) / 100;
    m.orders += 1;
    monthlyMap.set(monthKey, m);
  }

  const dailySales = [...dailyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, stats]) => ({ date, ...stats }));

  const monthlySales = [...monthlyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, stats]) => ({ month, ...stats }));

  const itemTotals = new Map<string, { name: string; quantity: number; revenue: number }>();
  const activeOrderIds = new Set(validOrders.map((o) => o.id));
  for (const line of db.orderItems) {
    if (!activeOrderIds.has(line.orderId)) continue;
    const prev = itemTotals.get(line.itemName) || { name: line.itemName, quantity: 0, revenue: 0 };
    prev.quantity += line.quantity;
    prev.revenue = Math.round((prev.revenue + line.lineTotal) * 100) / 100;
    itemTotals.set(line.itemName, prev);
  }
  const bestSellingItems = [...itemTotals.values()]
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, 6);

  const orderStatuses: OrderStatus[] = ['pending', 'preparing', 'ready', 'completed', 'cancelled'];
  const reservationStatuses: ReservationStatus[] = [
    'pending',
    'approved',
    'rejected',
    'cancelled',
    'completed',
  ];

  const registeredCustomers = db.users.filter((u) => u.role === 'customer').length;
  const guestOrderEmails = new Set(
    db.orders.filter((o) => o.customerId === null).map((o) => o.customerEmail.toLowerCase()),
  ).size;

  res.json({
    totalOrders: db.orders.length,
    totalReservations: db.reservations.length,
    totalCustomers: registeredCustomers + guestOrderEmails,
    totalSales,
    pendingOrders: db.orders.filter((o) => o.status === 'pending').length,
    completedOrders: db.orders.filter((o) => o.status === 'completed').length,
    approvedReservations: db.reservations.filter((r) => r.status === 'approved').length,
    dailySales,
    monthlySales,
    bestSellingItems,
    orderStatusBreakdown: orderStatuses.map((status) => ({
      status,
      count: db.orders.filter((o) => o.status === status).length,
    })),
    reservationStatusBreakdown: reservationStatuses.map((status) => ({
      status,
      count: db.reservations.filter((r) => r.status === status).length,
    })),
    integrationStatus: {
      emailJsConfigured: isEmailJsConfigured(),
      payMongoConfigured: isPayMongoConfigured(),
    },
  });
});

// --- IT 109 DOCUMENTATION / SQL DOWNLOAD ---
app.get('/api/docs/schema.sql', (_req, res) => {
  const sqlPath = path.resolve(process.cwd(), 'database', 'dineease.sql');
  if (!fs.existsSync(sqlPath)) {
    res.status(404).json({ error: 'SQL schema file not found.' });
    return;
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', 'inline; filename="dineease.sql"');
  res.sendFile(sqlPath);
});

// 404 fallback for unknown /api routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DineEase server running at http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start DineEase server:', error);
  process.exit(1);
});
