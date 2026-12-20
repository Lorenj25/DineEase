-- =============================================================================
-- DineEase: Restaurant Ordering, Reservation, and Management System
-- IT 109 – System Integration and Architecture
-- Database Engine: PostgreSQL 15+ (compatible with pgAdmin 4)
-- =============================================================================

-- Optional: Run these two lines in pgAdmin Query Tool if creating a fresh DB:
-- CREATE DATABASE dineease_db;
-- \c dineease_db;

BEGIN;

-- Drop existing tables in dependency-safe order (for clean re-initialization)
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS payments CASCADE;
DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS reservations CASCADE;
DROP TABLE IF EXISTS menu_items CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS restaurant_tables CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- Enum types for strict domain integrity
DROP TYPE IF EXISTS user_role CASCADE;
DROP TYPE IF EXISTS order_type CASCADE;
DROP TYPE IF EXISTS order_status CASCADE;
DROP TYPE IF EXISTS reservation_status CASCADE;
DROP TYPE IF EXISTS payment_method CASCADE;
DROP TYPE IF EXISTS payment_status CASCADE;
DROP TYPE IF EXISTS notification_status CASCADE;

CREATE TYPE user_role AS ENUM ('admin', 'staff', 'customer');
CREATE TYPE order_type AS ENUM ('dine_in', 'takeout');
CREATE TYPE order_status AS ENUM ('pending', 'preparing', 'ready', 'completed', 'cancelled');
CREATE TYPE reservation_status AS ENUM ('pending', 'approved', 'rejected', 'cancelled', 'completed');
CREATE TYPE payment_method AS ENUM ('cash_on_dine_in', 'cash_on_pickup');
CREATE TYPE payment_status AS ENUM ('unpaid', 'paid', 'refunded');
CREATE TYPE notification_status AS ENUM ('sent', 'logged', 'failed');

-- 1. USERS TABLE
CREATE TABLE users (
    id              SERIAL PRIMARY KEY,
    full_name       VARCHAR(120) NOT NULL,
    email           VARCHAR(180) NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    phone           VARCHAR(30),
    role            user_role NOT NULL DEFAULT 'customer',
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. CATEGORIES TABLE
CREATE TABLE categories (
    id              SERIAL PRIMARY KEY,
    name            VARCHAR(80) NOT NULL UNIQUE,
    description     TEXT,
    sort_order      INT NOT NULL DEFAULT 0,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. MENU ITEMS TABLE
CREATE TABLE menu_items (
    id              SERIAL PRIMARY KEY,
    category_id     INT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    name            VARCHAR(140) NOT NULL,
    description     TEXT NOT NULL,
    price           NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    image_url       TEXT,
    prep_minutes    INT NOT NULL DEFAULT 15 CHECK (prep_minutes > 0),
    is_available    BOOLEAN NOT NULL DEFAULT TRUE,
    is_featured     BOOLEAN NOT NULL DEFAULT FALSE,
    is_archived     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. RESTAURANT TABLES TABLE
CREATE TABLE restaurant_tables (
    id              SERIAL PRIMARY KEY,
    table_code      VARCHAR(20) NOT NULL UNIQUE,
    capacity        INT NOT NULL CHECK (capacity BETWEEN 1 AND 24),
    zone            VARCHAR(60) NOT NULL DEFAULT 'Main Dining',
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    notes           TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. ORDERS TABLE
CREATE TABLE orders (
    id              SERIAL PRIMARY KEY,
    order_number    VARCHAR(30) NOT NULL UNIQUE,
    customer_id     INT REFERENCES users(id) ON DELETE SET NULL,
    customer_name   VARCHAR(120) NOT NULL,
    customer_email  VARCHAR(180) NOT NULL,
    customer_phone  VARCHAR(30),
    order_type      order_type NOT NULL DEFAULT 'dine_in',
    table_id        INT REFERENCES restaurant_tables(id) ON DELETE SET NULL,
    status          order_status NOT NULL DEFAULT 'pending',
    subtotal        NUMERIC(10, 2) NOT NULL CHECK (subtotal >= 0),
    service_fee     NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (service_fee >= 0),
    total_amount    NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
    special_notes   TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. ORDER ITEMS TABLE (stores historical unit_price snapshot)
CREATE TABLE order_items (
    id              SERIAL PRIMARY KEY,
    order_id        INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    menu_item_id    INT REFERENCES menu_items(id) ON DELETE SET NULL,
    item_name       VARCHAR(140) NOT NULL,
    unit_price      NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
    quantity        INT NOT NULL CHECK (quantity > 0),
    line_total      NUMERIC(10, 2) NOT NULL CHECK (line_total >= 0)
);

-- 7. RESERVATIONS TABLE
CREATE TABLE reservations (
    id                  SERIAL PRIMARY KEY,
    reservation_code    VARCHAR(30) NOT NULL UNIQUE,
    customer_id         INT REFERENCES users(id) ON DELETE SET NULL,
    table_id            INT NOT NULL REFERENCES restaurant_tables(id) ON DELETE RESTRICT,
    guest_name          VARCHAR(120) NOT NULL,
    guest_email         VARCHAR(180) NOT NULL,
    guest_phone         VARCHAR(30) NOT NULL,
    reservation_date    DATE NOT NULL,
    time_slot           VARCHAR(10) NOT NULL,
    duration_minutes    INT NOT NULL DEFAULT 90 CHECK (duration_minutes BETWEEN 30 AND 240),
    party_size          INT NOT NULL CHECK (party_size BETWEEN 1 AND 24),
    status              reservation_status NOT NULL DEFAULT 'pending',
    occasion_notes      TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. PAYMENTS TABLE (Supabase / PostgreSQL compatible; ready for future PayMongo adapter)
CREATE TABLE payments (
    id                  SERIAL PRIMARY KEY,
    order_id            INT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
    amount              NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
    method              payment_method NOT NULL DEFAULT 'cash_on_dine_in',
    status              payment_status NOT NULL DEFAULT 'unpaid',
    provider            VARCHAR(40) NOT NULL DEFAULT 'manual',
    provider_reference  VARCHAR(120),
    recorded_by         INT REFERENCES users(id) ON DELETE SET NULL,
    paid_at             TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. NOTIFICATIONS TABLE (EmailJS audit log)
CREATE TABLE notifications (
    id                  SERIAL PRIMARY KEY,
    recipient_email     VARCHAR(180) NOT NULL,
    recipient_name      VARCHAR(120) NOT NULL,
    event_type          VARCHAR(60) NOT NULL,
    subject             VARCHAR(200) NOT NULL,
    reference_code      VARCHAR(40) NOT NULL,
    provider            VARCHAR(40) NOT NULL DEFAULT 'emailjs',
    status              notification_status NOT NULL DEFAULT 'logged',
    payload_summary     JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_message       TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance indexes for frequent queries & availability checks
CREATE INDEX idx_menu_items_category ON menu_items(category_id);
CREATE INDEX idx_orders_customer ON orders(customer_id);
CREATE INDEX idx_orders_status_date ON orders(status, created_at DESC);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_reservations_lookup ON reservations(table_id, reservation_date, time_slot);
CREATE INDEX idx_reservations_status ON reservations(status, reservation_date);
CREATE INDEX idx_notifications_ref ON notifications(reference_code);

-- Prevent double-booking of the exact same table, date, and slot when approved
CREATE UNIQUE INDEX uq_active_table_slot
    ON reservations (table_id, reservation_date, time_slot)
    WHERE status = 'approved';

-- Initial Seed Data
INSERT INTO categories (name, description, sort_order) VALUES
    ('House Signatures', 'Slow-braised classics and chef specialties plated fresh to order.', 1),
    ('Seafood & Grill', 'Line-caught coastal plates finished over open flame.', 2),
    ('Handmade Pasta', 'Small-batch fresh pasta tossed with aged cheeses and herbs.', 3),
    ('Artisan Desserts', 'Daily baked sweets and warm seasonal pastries.', 4),
    ('Cafe & Beverages', 'Single-origin espresso drinks and house-pressed coolers.', 5);

INSERT INTO restaurant_tables (table_code, capacity, zone, notes) VALUES
    ('T-01', 2, 'Window Nook', 'Intimate street-facing two-top'),
    ('T-02', 2, 'Window Nook', 'Quiet corner table by afternoon light'),
    ('T-03', 4, 'Main Dining', 'Walnut booth with warm pendant lamp'),
    ('T-04', 4, 'Main Dining', 'Central table near olive tree'),
    ('T-05', 6, 'Garden Patio', 'Shaded veranda seating for small groups'),
    ('T-06', 8, 'Private Room', 'Long harvest table for celebrations');

INSERT INTO menu_items (category_id, name, description, price, prep_minutes, is_featured) VALUES
    (1, 'Heirloom Pork Belly Adobo', 'Slow-braised pork belly in soy-cane reduction, garlic confit, pickled shallots, and steamed jasmine rice.', 485.00, 18, TRUE),
    (2, 'Pan-Seared Atlantic Salmon', 'Crispy-skin fillet over charred broccolini, lemon-herb veloute, and toasted dill oil.', 690.00, 20, TRUE),
    (3, 'Truffle Mushroom Tagliatelle', 'Fresh ribbon pasta folded with roasted cremini, black truffle cream, aged parmesan, and thyme.', 540.00, 16, TRUE),
    (4, 'Burnt Basque Mango Cheesecake', 'Caramelized cream cheesecake topped with sweet Guimaras mango ribbons and almond crumble.', 295.00, 8, TRUE),
    (5, 'Iced Caramel Espresso & Croissant', 'Layered single-origin double espresso with oat milk and sea-salt caramel alongside a warm butter croissant.', 265.00, 6, TRUE),
    (1, 'Smoked Garlic Chicken Inasal', 'Lemongrass-calamansi marinated half chicken charred over coconut charcoal with annatto rice.', 420.00, 22, FALSE),
    (2, 'Grilled Calamari & Garlic Aioli', 'Tender whole squid lightly brushed in olive oil, smoked paprika, and charred lemon.', 360.00, 14, FALSE),
    (5, 'Spiced Calamansi Honey Tonic', 'Fresh-pressed local calamansi shaken with wildflower honey, rosemary sprig, and chilled tonic.', 165.00, 5, FALSE);

COMMIT;
