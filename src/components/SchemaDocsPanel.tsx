import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { api } from '../lib/api';

const ERD_ENTITIES: Array<{
  table: string;
  pk: string;
  fks: string[];
  columns: string[];
  relation: string;
}> = [
  {
    table: 'users',
    pk: 'id (SERIAL)',
    fks: [],
    columns: ['full_name', 'email (UNIQUE)', 'password_hash', 'phone', 'role', 'is_active'],
    relation: '1:N → orders, 1:N → reservations, 1:N → payments.recorded_by',
  },
  {
    table: 'categories',
    pk: 'id (SERIAL)',
    fks: [],
    columns: ['name (UNIQUE)', 'description', 'sort_order', 'is_active'],
    relation: '1:N → menu_items (ON DELETE RESTRICT)',
  },
  {
    table: 'menu_items',
    pk: 'id (SERIAL)',
    fks: ['category_id → categories.id'],
    columns: ['name', 'description', 'price NUMERIC(10,2)', 'image_url', 'prep_minutes', 'is_available', 'is_archived'],
    relation: '1:N → order_items (preserves historical unit_price)',
  },
  {
    table: 'restaurant_tables',
    pk: 'id (SERIAL)',
    fks: [],
    columns: ['table_code (UNIQUE)', 'capacity', 'zone', 'is_active', 'notes'],
    relation: '1:N → orders, 1:N → reservations',
  },
  {
    table: 'orders',
    pk: 'id (SERIAL)',
    fks: ['customer_id → users.id', 'table_id → restaurant_tables.id'],
    columns: ['order_number (UNIQUE)', 'order_type', 'status', 'subtotal', 'service_fee', 'total_amount'],
    relation: '1:N → order_items (CASCADE), 1:1 → payments',
  },
  {
    table: 'order_items',
    pk: 'id (SERIAL)',
    fks: ['order_id → orders.id', 'menu_item_id → menu_items.id'],
    columns: ['item_name', 'unit_price NUMERIC(10,2)', 'quantity', 'line_total'],
    relation: 'Child line-item snapshot for order receipts',
  },
  {
    table: 'reservations',
    pk: 'id (SERIAL)',
    fks: ['customer_id → users.id', 'table_id → restaurant_tables.id'],
    columns: ['reservation_code (UNIQUE)', 'reservation_date', 'time_slot', 'duration_minutes', 'party_size', 'status'],
    relation: 'Partial UNIQUE index blocks overlapping approved slots',
  },
  {
    table: 'payments',
    pk: 'id (SERIAL)',
    fks: ['order_id → orders.id (UNIQUE)', 'recorded_by → users.id'],
    columns: ['amount NUMERIC(10,2)', 'method', 'status', 'provider', 'provider_reference', 'paid_at'],
    relation: 'Manual Cash on Dine-in / Pickup; provider-ready for PayMongo later',
  },
  {
    table: 'notifications',
    pk: 'id (SERIAL)',
    fks: [],
    columns: ['recipient_email', 'event_type', 'reference_code', 'provider', 'status', 'payload_summary JSONB'],
    relation: 'Audit log of post-commit EmailJS dispatches',
  },
];

const API_ENDPOINTS = [
  { method: 'POST', path: '/api/auth/setup-admin', access: 'First-run only', module: 'Authentication' },
  { method: 'POST', path: '/api/auth/register', access: 'Public', module: 'Authentication' },
  { method: 'POST', path: '/api/auth/login', access: 'Public', module: 'Authentication' },
  { method: 'GET / PUT', path: '/api/auth/me', access: 'Authenticated', module: 'Profile' },
  { method: 'GET / POST', path: '/api/users', access: 'Admin', module: 'Users' },
  { method: 'GET / POST', path: '/api/categories', access: 'Public GET · Admin POST', module: 'Categories' },
  { method: 'PUT / DELETE', path: '/api/categories/:id', access: 'Admin', module: 'Categories' },
  { method: 'GET / POST', path: '/api/menu', access: 'Public GET · Admin POST', module: 'Menu' },
  { method: 'PUT / DELETE', path: '/api/menu/:id', access: 'Admin', module: 'Menu' },
  { method: 'GET', path: '/api/tables/availability', access: 'Public', module: 'Tables' },
  { method: 'GET / POST', path: '/api/tables', access: 'Public GET · Admin POST', module: 'Tables' },
  { method: 'GET / POST', path: '/api/orders', access: 'Role-scoped GET · Public/Auth POST', module: 'Orders' },
  { method: 'GET', path: '/api/orders/lookup/:orderNumber', access: 'Public (masked)', module: 'Orders' },
  { method: 'PATCH', path: '/api/orders/:id/status', access: 'Staff / Admin', module: 'Orders' },
  { method: 'GET / POST', path: '/api/reservations', access: 'Role-scoped GET · Public/Auth POST', module: 'Reservations' },
  { method: 'PATCH', path: '/api/reservations/:id/status', access: 'Owner Cancel · Staff/Admin', module: 'Reservations' },
  { method: 'GET / PATCH', path: '/api/payments', access: 'Staff / Admin', module: 'Payments' },
  { method: 'GET / POST', path: '/api/notifications', access: 'Admin', module: 'EmailJS' },
  { method: 'GET', path: '/api/reports/summary', access: 'Staff / Admin', module: 'Reports' },
  { method: 'GET', path: '/api/docs/schema.sql', access: 'Public', module: 'Schema SQL' },
];

export function SchemaDocsPanel() {
  const [subTab, setSubTab] = useState<'erd' | 'sql' | 'api'>('erd');
  const [sqlText, setSqlText] = useState('');
  const [loadingSql, setLoadingSql] = useState(false);

  useEffect(() => {
    if (subTab === 'sql' && !sqlText) {
      setLoadingSql(true);
      api
        .getSchemaSql()
        .then((text) => setSqlText(text))
        .catch(() => setSqlText('-- Could not load database/dineease.sql'))
        .finally(() => setLoadingSql(false));
    }
  }, [subTab, sqlText]);

  const handleDownloadSql = () => {
    const link = document.createElement('a');
    link.href = '/api/docs/schema.sql';
    link.download = 'dineease.sql';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6DDD0] pb-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#2C1E16]">
            PostgreSQL Schema, ERD & API Reference
          </h2>
          <p className="mt-1 text-sm text-[#6E5A4C]">
            Normalized IT 109 relational blueprint matching DineEase live modules and REST routes.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadSql}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#2C1E16] px-4 py-2 text-xs font-medium text-[#FAF8F4] hover:bg-[#4A372B]"
        >
          <Download className="h-3.5 w-3.5" />
          Download dineease.sql
        </button>
      </div>

      <div className="inline-flex gap-1 rounded-lg bg-[#F2ECE2] p-1">
        {[
          { id: 'erd', label: 'ERD & Tables (9)' },
          { id: 'sql', label: 'PostgreSQL Script' },
          { id: 'api', label: 'REST API Reference' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id as 'erd' | 'sql' | 'api')}
            className={`cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              subTab === tab.id ? 'bg-white text-[#2C1E16] shadow-xs' : 'text-[#6E5A4C]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'erd' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {ERD_ENTITIES.map((entity) => (
            <div
              key={entity.table}
              className="rounded-lg border border-[#E6DDD0] bg-white p-4"
            >
              <div className="flex items-center justify-between border-b border-[#E6DDD0] pb-2">
                <h3 className="font-mono text-sm font-semibold text-[#2C1E16]">{entity.table}</h3>
                <span className="font-mono text-[11px] text-[#C86026]">PK: {entity.pk}</span>
              </div>
              {entity.fks.length > 0 && (
                <div className="mt-2 space-y-0.5">
                  {entity.fks.map((fk) => (
                    <p key={fk} className="font-mono text-[11px] text-[#6E5A4C]">
                      FK {fk}
                    </p>
                  ))}
                </div>
              )}
              <p className="mt-2.5 text-xs leading-relaxed text-[#4A372B]">
                {entity.columns.join(' · ')}
              </p>
              <p className="mt-2.5 border-t border-[#E6DDD0]/70 pt-2 text-[11px] text-[#8F7C6E]">
                {entity.relation}
              </p>
            </div>
          ))}
        </div>
      )}

      {subTab === 'sql' && (
        <div className="overflow-hidden rounded-lg border border-[#E6DDD0] bg-[#2C1E16] text-[#F2ECE2]">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-xs text-[#D6C7B6]">
            <span className="font-mono">database/dineease.sql</span>
            <span>PostgreSQL 15+ · pgAdmin 4 Ready</span>
          </div>
          <pre className="max-h-[520px] overflow-auto p-4 font-mono text-xs leading-relaxed">
            {loadingSql ? 'Loading PostgreSQL script…' : sqlText}
          </pre>
        </div>
      )}

      {subTab === 'api' && (
        <div className="overflow-x-auto rounded-lg border border-[#E6DDD0] bg-white">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead className="border-b border-[#E6DDD0] bg-[#FAF8F4] text-xs font-medium text-[#6E5A4C]">
              <tr>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Endpoint</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Access Level</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6DDD0]">
              {API_ENDPOINTS.map((ep) => (
                <tr key={`${ep.method}-${ep.path}`} className="hover:bg-[#FAF8F4]/70">
                  <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[#C86026]">
                    {ep.method}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-[#2C1E16]">{ep.path}</td>
                  <td className="px-4 py-2.5 text-xs text-[#4A372B]">{ep.module}</td>
                  <td className="px-4 py-2.5 text-xs text-[#6E5A4C]">{ep.access}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
