-- A-Serve Seed Data
-- Initial data for service categories, items, and system configuration

-- Insert service categories
INSERT OR IGNORE INTO service_categories (name, display_name, description, icon, color, sort_order) VALUES 
  ('plumbing', 'Plumbing', 'Professional plumbing services for residential and commercial properties', 'fas fa-faucet', '#1e40af', 1),
  ('electrical', 'Electrical', 'Licensed electrical work and repairs', 'fas fa-bolt', '#dc2626', 2),
  ('hvac', 'HVAC', 'Heating, ventilation, and air conditioning services', 'fas fa-snowflake', '#059669', 3),
  ('handyman', 'Handyman', 'General home repairs and maintenance', 'fas fa-hammer', '#7c3aed', 4);

-- Insert plumbing service items
INSERT OR IGNORE INTO service_items (category_id, name, display_name, description, diagnostic_fee, price_min, price_max, estimated_duration_minutes, requires_parts) VALUES 
  (1, 'drain_clog', 'Drain Cleaning', 'Clear blocked drains and pipes', 150.00, 225.00, 450.00, 90, TRUE),
  (1, 'leaky_faucet', 'Faucet Repair', 'Fix dripping or leaking faucets', 150.00, 185.00, 375.00, 60, TRUE),
  (1, 'toilet_repair', 'Toilet Repair', 'Repair running, clogged, or leaking toilets', 150.00, 220.00, 520.00, 90, TRUE),
  (1, 'water_heater', 'Water Heater Service', 'Water heater repair or replacement', 195.00, 350.00, 2200.00, 240, TRUE),
  (1, 'pipe_leak', 'Pipe Repair', 'Fix leaking or burst pipes', 175.00, 285.00, 950.00, 120, TRUE),
  (1, 'garbage_disposal', 'Garbage Disposal', 'Repair or install garbage disposal units', 150.00, 225.00, 650.00, 90, TRUE);

-- Insert electrical service items  
INSERT OR IGNORE INTO service_items (category_id, name, display_name, description, diagnostic_fee, price_min, price_max, estimated_duration_minutes, requires_parts) VALUES 
  (2, 'outlet_repair', 'Outlet Repair', 'Fix non-working electrical outlets', 165.00, 195.00, 385.00, 60, TRUE),
  (2, 'circuit_breaker', 'Circuit Breaker Issues', 'Repair or replace circuit breakers', 165.00, 235.00, 625.00, 90, TRUE),
  (2, 'light_fixture', 'Light Fixture Install', 'Install or repair light fixtures', 165.00, 185.00, 425.00, 75, TRUE),
  (2, 'ceiling_fan', 'Ceiling Fan Service', 'Install or repair ceiling fans', 165.00, 225.00, 525.00, 120, TRUE),
  (2, 'electrical_panel', 'Panel Upgrade', 'Electrical panel upgrades and repairs', 225.00, 850.00, 3500.00, 360, TRUE),
  (2, 'wiring_issue', 'Wiring Problems', 'Diagnose and fix electrical wiring issues', 185.00, 325.00, 1350.00, 180, TRUE);

-- Insert HVAC service items
INSERT OR IGNORE INTO service_items (category_id, name, display_name, description, diagnostic_fee, price_min, price_max, estimated_duration_minutes, requires_parts) VALUES 
  (3, 'ac_repair', 'AC Repair', 'Air conditioning system repairs', 185.00, 285.00, 975.00, 150, TRUE),
  (3, 'heating_repair', 'Heating Repair', 'Furnace and heating system repairs', 185.00, 295.00, 1250.00, 180, TRUE),
  (3, 'duct_cleaning', 'Duct Cleaning', 'Clean and sanitize air ducts', 165.00, 425.00, 850.00, 240, FALSE),
  (3, 'thermostat', 'Thermostat Service', 'Install or repair thermostats', 165.00, 225.00, 485.00, 90, TRUE),
  (3, 'filter_replacement', 'Filter Replacement', 'Replace HVAC filters and maintenance', 85.00, 125.00, 225.00, 45, TRUE),
  (3, 'system_tune_up', 'System Tune-up', 'Preventive maintenance and tune-up', 165.00, 225.00, 385.00, 120, TRUE);

-- Insert handyman service items
INSERT OR IGNORE INTO service_items (category_id, name, display_name, description, diagnostic_fee, price_min, price_max, estimated_duration_minutes, requires_parts) VALUES 
  (4, 'drywall_repair', 'Drywall Repair', 'Patch holes and repair drywall', 125.00, 165.00, 425.00, 120, TRUE),
  (4, 'door_repair', 'Door Repair', 'Fix sticking or damaged doors', 125.00, 185.00, 485.00, 90, TRUE),
  (4, 'window_repair', 'Window Repair', 'Repair or replace windows', 125.00, 225.00, 750.00, 150, TRUE),
  (4, 'cabinet_repair', 'Cabinet Repair', 'Fix cabinet doors and drawers', 125.00, 155.00, 385.00, 90, TRUE),
  (4, 'painting', 'Interior Painting', 'Paint walls and touch-up work', 125.00, 285.00, 950.00, 300, TRUE),
  (4, 'shelving', 'Shelf Installation', 'Install shelves and storage solutions', 125.00, 145.00, 325.00, 90, TRUE);

-- Insert system settings
INSERT OR IGNORE INTO system_settings (key, value, description) VALUES 
  ('platform_fee_percentage', '8.5', 'Platform fee percentage charged to pros'),
  ('warranty_fee_percentage', '1.5', 'Warranty pool fee percentage'),
  ('dispatch_timeout_minutes', '5', 'Minutes before auto-reassigning jobs'),
  ('service_radius_default', '25', 'Default service radius in miles'),
  ('emergency_multiplier', '1.75', 'Price multiplier for emergency calls'),
  ('urgent_multiplier', '1.35', 'Price multiplier for urgent calls'),
  ('max_photos_per_stage', '5', 'Maximum photos allowed per stage'),
  ('review_window_days', '7', 'Days after completion to leave review'),
  ('warranty_period_days', '30', 'Default warranty period in days'),
  ('stripe_webhook_secret', '', 'Stripe webhook endpoint secret');

-- Insert admin user (password: AdminPass123!)
INSERT OR IGNORE INTO users (email, phone, password_hash, role, email_verified, phone_verified) VALUES 
  ('admin@aserve.com', '+15551234567', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/EwC7UkN9AVT2.iCrO', 'admin', TRUE, TRUE);

-- Insert test customer (password: TestPass123!)
INSERT OR IGNORE INTO users (email, phone, password_hash, role, email_verified, phone_verified) VALUES 
  ('customer@test.com', '+15551234568', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/EwC7UkN9AVT2.iCrO', 'customer', TRUE, TRUE);

-- Insert test pro (password: ProPass123!)
INSERT OR IGNORE INTO users (email, phone, password_hash, role, email_verified, phone_verified) VALUES 
  ('pro@test.com', '+15551234569', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/EwC7UkN9AVT2.iCrO', 'pro', TRUE, TRUE);

-- Insert test customer profile
INSERT OR IGNORE INTO customer_profiles (user_id, first_name, last_name, address_line1, city, state, zip_code, latitude, longitude) VALUES 
  (2, 'John', 'Smith', '123 Main St', 'Austin', 'TX', '78701', 30.2672, -97.7431);

-- Insert test pro profile  
INSERT OR IGNORE INTO pro_profiles (user_id, company_name, first_name, last_name, business_address, city, state, zip_code, latitude, longitude, license_number, license_state, license_expiry, tier, is_active, is_available, service_radius_miles) VALUES 
  (3, 'Austin Plumbing Pro', 'Mike', 'Johnson', '456 Service Rd', 'Austin', 'TX', '78702', 30.2849, -97.7341, 'TX-PLB-12345', 'TX', '2025-12-31', 'gold', TRUE, TRUE, 30);

-- Insert pro services (what services the test pro offers)
INSERT OR IGNORE INTO pro_services (pro_id, service_item_id, is_available) VALUES 
  (1, 1, TRUE), -- drain_clog
  (1, 2, TRUE), -- leaky_faucet  
  (1, 3, TRUE), -- toilet_repair
  (1, 4, TRUE), -- water_heater
  (1, 5, TRUE); -- pipe_leak

-- Insert pro availability (Monday-Friday 8AM-6PM, Saturday 9AM-3PM)
INSERT OR IGNORE INTO pro_availability (pro_id, day_of_week, start_time, end_time) VALUES 
  (1, 1, '08:00', '18:00'), -- Monday
  (1, 2, '08:00', '18:00'), -- Tuesday  
  (1, 3, '08:00', '18:00'), -- Wednesday
  (1, 4, '08:00', '18:00'), -- Thursday
  (1, 5, '08:00', '18:00'), -- Friday
  (1, 6, '09:00', '15:00'); -- Saturday