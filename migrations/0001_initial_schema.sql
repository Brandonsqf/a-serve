-- A-Serve Database Schema
-- Initial migration for the "Uber for licensed trades" platform

-- Users table (base authentication)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  phone TEXT UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL CHECK(role IN ('customer', 'pro', 'admin')) DEFAULT 'customer',
  email_verified BOOLEAN DEFAULT FALSE,
  phone_verified BOOLEAN DEFAULT FALSE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Customer profiles
CREATE TABLE IF NOT EXISTS customer_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  address_line1 TEXT,
  address_line2 TEXT,
  city TEXT,
  state TEXT,
  zip_code TEXT,
  latitude REAL,
  longitude REAL,
  stripe_customer_id TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Pro/Company profiles
CREATE TABLE IF NOT EXISTS pro_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  company_name TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  business_address TEXT,
  city TEXT,
  state TEXT,
  zip_code TEXT,
  latitude REAL,
  longitude REAL,
  license_number TEXT,
  license_state TEXT,
  license_expiry DATE,
  insurance_provider TEXT,
  insurance_policy TEXT,
  insurance_expiry DATE,
  background_check_status TEXT CHECK(background_check_status IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
  background_check_date DATE,
  stripe_connect_id TEXT,
  service_radius_miles INTEGER DEFAULT 25,
  hourly_rate DECIMAL(8,2),
  tier TEXT CHECK(tier IN ('bronze', 'silver', 'gold')) DEFAULT 'bronze',
  rating_average DECIMAL(3,2) DEFAULT 0.0,
  rating_count INTEGER DEFAULT 0,
  completed_jobs INTEGER DEFAULT 0,
  on_time_percentage DECIMAL(5,2) DEFAULT 0.0,
  first_time_fix_percentage DECIMAL(5,2) DEFAULT 0.0,
  is_active BOOLEAN DEFAULT TRUE,
  is_available BOOLEAN DEFAULT TRUE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Service categories (plumbing, electrical, HVAC, handyman)
CREATE TABLE IF NOT EXISTS service_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  description TEXT,
  icon TEXT, -- Font Awesome icon class
  color TEXT, -- Hex color for branding
  is_active BOOLEAN DEFAULT TRUE,
  sort_order INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Service items within categories
CREATE TABLE IF NOT EXISTS service_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  description TEXT,
  diagnostic_fee DECIMAL(8,2) DEFAULT 75.00, -- Standard diagnostic fee
  price_min DECIMAL(8,2), -- Minimum service price
  price_max DECIMAL(8,2), -- Maximum service price
  estimated_duration_minutes INTEGER, -- Typical job duration
  requires_parts BOOLEAN DEFAULT FALSE,
  urgency_multiplier DECIMAL(3,2) DEFAULT 1.0, -- Emergency pricing
  is_active BOOLEAN DEFAULT TRUE,
  sort_order INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (category_id) REFERENCES service_categories(id)
);

-- Pro service offerings (which services each pro offers)
CREATE TABLE IF NOT EXISTS pro_services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pro_id INTEGER NOT NULL,
  service_item_id INTEGER NOT NULL,
  custom_price_min DECIMAL(8,2), -- Pro's custom pricing
  custom_price_max DECIMAL(8,2),
  is_available BOOLEAN DEFAULT TRUE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pro_id) REFERENCES pro_profiles(id) ON DELETE CASCADE,
  FOREIGN KEY (service_item_id) REFERENCES service_items(id),
  UNIQUE(pro_id, service_item_id)
);

-- Availability schedule for pros
CREATE TABLE IF NOT EXISTS pro_availability (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pro_id INTEGER NOT NULL,
  day_of_week INTEGER NOT NULL CHECK(day_of_week BETWEEN 0 AND 6), -- 0 = Sunday
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  is_available BOOLEAN DEFAULT TRUE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pro_id) REFERENCES pro_profiles(id) ON DELETE CASCADE
);

-- Time slot exceptions (holidays, vacation, etc.)
CREATE TABLE IF NOT EXISTS pro_time_off (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pro_id INTEGER NOT NULL,
  start_datetime DATETIME NOT NULL,
  end_datetime DATETIME NOT NULL,
  reason TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pro_id) REFERENCES pro_profiles(id) ON DELETE CASCADE
);

-- Main bookings table
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL,
  service_item_id INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN (
    'pending', 'scheduled', 'dispatched', 'in_progress', 
    'completed', 'cancelled', 'no_show', 'requires_reschedule'
  )) DEFAULT 'pending',
  urgency TEXT CHECK(urgency IN ('standard', 'urgent', 'emergency')) DEFAULT 'standard',
  
  -- Address information
  service_address_line1 TEXT NOT NULL,
  service_address_line2 TEXT,
  service_city TEXT NOT NULL,
  service_state TEXT NOT NULL,
  service_zip TEXT NOT NULL,
  service_latitude REAL,
  service_longitude REAL,
  
  -- Scheduling
  preferred_date DATE,
  preferred_time_start TIME,
  preferred_time_end TIME,
  scheduled_datetime DATETIME,
  estimated_duration_minutes INTEGER,
  
  -- Problem description
  problem_description TEXT NOT NULL,
  customer_notes TEXT,
  
  -- Pricing
  diagnostic_fee DECIMAL(8,2) NOT NULL,
  estimated_total_min DECIMAL(8,2),
  estimated_total_max DECIMAL(8,2),
  final_total DECIMAL(8,2),
  
  -- Payment
  stripe_payment_intent_id TEXT,
  payment_status TEXT CHECK(payment_status IN (
    'pending', 'authorized', 'captured', 'failed', 'refunded'
  )) DEFAULT 'pending',
  
  -- Completion details
  completed_at DATETIME,
  warranty_expires_at DATETIME,
  
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  
  FOREIGN KEY (customer_id) REFERENCES customer_profiles(id),
  FOREIGN KEY (service_item_id) REFERENCES service_items(id)
);

-- Job dispatch and assignment
CREATE TABLE IF NOT EXISTS dispatches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL,
  pro_id INTEGER,
  status TEXT CHECK(status IN (
    'searching', 'offered', 'accepted', 'declined', 'timeout', 'reassigned'
  )) DEFAULT 'searching',
  offered_at DATETIME,
  response_deadline DATETIME, -- 5 minute timeout
  accepted_at DATETIME,
  declined_at DATETIME,
  decline_reason TEXT,
  eta_minutes INTEGER,
  arrived_at DATETIME,
  started_work_at DATETIME,
  completed_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  FOREIGN KEY (pro_id) REFERENCES pro_profiles(id)
);

-- Media attachments (photos, videos)
CREATE TABLE IF NOT EXISTS media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL,
  uploaded_by INTEGER NOT NULL, -- user_id
  file_type TEXT NOT NULL CHECK(file_type IN ('image', 'video', 'document')),
  file_name TEXT NOT NULL,
  file_size INTEGER,
  file_url TEXT NOT NULL, -- Cloudflare R2 URL
  mime_type TEXT,
  stage TEXT CHECK(stage IN ('problem', 'before', 'during', 'after', 'completion')) NOT NULL,
  description TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(id)
);

-- Line items for services (parts, labor, upsells)
CREATE TABLE IF NOT EXISTS booking_line_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL,
  type TEXT CHECK(type IN ('diagnostic', 'labor', 'parts', 'upsell', 'travel')) NOT NULL,
  description TEXT NOT NULL,
  quantity DECIMAL(10,3) DEFAULT 1.0,
  unit_price DECIMAL(8,2) NOT NULL,
  total_price DECIMAL(8,2) NOT NULL,
  requires_approval BOOLEAN DEFAULT FALSE,
  approved_by_customer BOOLEAN DEFAULT FALSE,
  approved_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
);

-- Customer reviews and ratings
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL,
  customer_id INTEGER NOT NULL,
  pro_id INTEGER NOT NULL,
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  review_text TEXT,
  tags TEXT, -- JSON array of tags like ["on-time", "professional", "quality-work"]
  would_recommend BOOLEAN,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  FOREIGN KEY (customer_id) REFERENCES customer_profiles(id),
  FOREIGN KEY (pro_id) REFERENCES pro_profiles(id),
  UNIQUE(booking_id) -- One review per booking
);

-- Payment transactions and payouts
CREATE TABLE IF NOT EXISTS payouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL,
  pro_id INTEGER NOT NULL,
  gross_amount DECIMAL(8,2) NOT NULL,
  platform_fee DECIMAL(8,2) NOT NULL,
  stripe_fee DECIMAL(8,2) NOT NULL,
  warranty_fee DECIMAL(8,2) DEFAULT 0.0, -- 1% for warranty pool
  net_amount DECIMAL(8,2) NOT NULL,
  stripe_transfer_id TEXT,
  status TEXT CHECK(status IN ('pending', 'processing', 'completed', 'failed')) DEFAULT 'pending',
  processed_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  FOREIGN KEY (pro_id) REFERENCES pro_profiles(id)
);

-- Communication logs (calls, SMS, chat)
CREATE TABLE IF NOT EXISTS communications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL,
  from_user_id INTEGER NOT NULL,
  to_user_id INTEGER NOT NULL,
  type TEXT CHECK(type IN ('sms', 'call', 'chat', 'system')) NOT NULL,
  content TEXT,
  twilio_sid TEXT, -- Twilio message/call ID
  status TEXT CHECK(status IN ('sent', 'delivered', 'failed', 'read')) DEFAULT 'sent',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  FOREIGN KEY (from_user_id) REFERENCES users(id),
  FOREIGN KEY (to_user_id) REFERENCES users(id)
);

-- Warranty claims
CREATE TABLE IF NOT EXISTS warranty_claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  original_booking_id INTEGER NOT NULL,
  customer_id INTEGER NOT NULL,
  claim_description TEXT NOT NULL,
  status TEXT CHECK(status IN ('submitted', 'under_review', 'approved', 'denied', 'resolved')) DEFAULT 'submitted',
  resolution_notes TEXT,
  refund_amount DECIMAL(8,2),
  resolved_by INTEGER, -- admin user_id
  resolved_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (original_booking_id) REFERENCES bookings(id),
  FOREIGN KEY (customer_id) REFERENCES customer_profiles(id),
  FOREIGN KEY (resolved_by) REFERENCES users(id)
);

-- Promo codes and discounts
CREATE TABLE IF NOT EXISTS promo_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  description TEXT,
  discount_type TEXT CHECK(discount_type IN ('fixed', 'percentage')) NOT NULL,
  discount_value DECIMAL(8,2) NOT NULL,
  min_order_amount DECIMAL(8,2),
  max_discount_amount DECIMAL(8,2),
  usage_limit INTEGER,
  used_count INTEGER DEFAULT 0,
  valid_from DATE,
  valid_until DATE,
  is_active BOOLEAN DEFAULT TRUE,
  created_by INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

-- System configuration and settings
CREATE TABLE IF NOT EXISTS system_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT UNIQUE NOT NULL,
  value TEXT,
  description TEXT,
  updated_by INTEGER,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (updated_by) REFERENCES users(id)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

CREATE INDEX IF NOT EXISTS idx_customer_profiles_user_id ON customer_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_customer_profiles_location ON customer_profiles(latitude, longitude);

CREATE INDEX IF NOT EXISTS idx_pro_profiles_user_id ON pro_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_pro_profiles_location ON pro_profiles(latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_pro_profiles_active ON pro_profiles(is_active, is_available);
CREATE INDEX IF NOT EXISTS idx_pro_profiles_tier ON pro_profiles(tier);

CREATE INDEX IF NOT EXISTS idx_bookings_customer_id ON bookings(customer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_scheduled_datetime ON bookings(scheduled_datetime);
CREATE INDEX IF NOT EXISTS idx_bookings_location ON bookings(service_latitude, service_longitude);

CREATE INDEX IF NOT EXISTS idx_dispatches_booking_id ON dispatches(booking_id);
CREATE INDEX IF NOT EXISTS idx_dispatches_pro_id ON dispatches(pro_id);
CREATE INDEX IF NOT EXISTS idx_dispatches_status ON dispatches(status);

CREATE INDEX IF NOT EXISTS idx_media_booking_id ON media(booking_id);
CREATE INDEX IF NOT EXISTS idx_reviews_pro_id ON reviews(pro_id);
CREATE INDEX IF NOT EXISTS idx_communications_booking_id ON communications(booking_id);