import { Bindings, User, CustomerProfile, ProProfile, ServiceCategory, ServiceItem, Booking } from '../types';

export async function findUserByEmail(db: D1Database, email: string): Promise<User | null> {
  try {
    const user = await db.prepare(`
      SELECT id, email, phone, password_hash, role, email_verified, phone_verified, created_at, updated_at
      FROM users 
      WHERE email = ?
    `).bind(email).first<User>();
    
    return user || null;
  } catch (error) {
    console.error('Error finding user by email:', error);
    return null;
  }
}

export async function createUser(db: D1Database, userData: Omit<User, 'id' | 'created_at' | 'updated_at'>): Promise<User | null> {
  try {
    const result = await db.prepare(`
      INSERT INTO users (email, phone, password_hash, role, email_verified, phone_verified)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(
      userData.email,
      userData.phone || null,
      userData.password_hash,
      userData.role,
      userData.email_verified,
      userData.phone_verified
    ).run();

    if (result.success && result.meta.last_row_id) {
      return findUserById(db, result.meta.last_row_id as number);
    }
    return null;
  } catch (error) {
    console.error('Error creating user:', error);
    return null;
  }
}

export async function findUserById(db: D1Database, id: number): Promise<User | null> {
  try {
    const user = await db.prepare(`
      SELECT id, email, phone, role, email_verified, phone_verified, created_at, updated_at
      FROM users 
      WHERE id = ?
    `).bind(id).first<User>();
    
    return user || null;
  } catch (error) {
    console.error('Error finding user by id:', error);
    return null;
  }
}

export async function createCustomerProfile(db: D1Database, userId: number, profileData: Omit<CustomerProfile, 'id' | 'user_id' | 'created_at' | 'updated_at'>): Promise<CustomerProfile | null> {
  try {
    const result = await db.prepare(`
      INSERT INTO customer_profiles (user_id, first_name, last_name, address_line1, address_line2, city, state, zip_code, latitude, longitude)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      userId,
      profileData.first_name,
      profileData.last_name,
      profileData.address_line1 || null,
      profileData.address_line2 || null,
      profileData.city || null,
      profileData.state || null,
      profileData.zip_code || null,
      profileData.latitude || null,
      profileData.longitude || null
    ).run();

    if (result.success && result.meta.last_row_id) {
      return findCustomerProfileByUserId(db, userId);
    }
    return null;
  } catch (error) {
    console.error('Error creating customer profile:', error);
    return null;
  }
}

export async function createProProfile(db: D1Database, userId: number, profileData: Omit<ProProfile, 'id' | 'user_id' | 'created_at' | 'updated_at' | 'tier' | 'rating_average' | 'rating_count' | 'completed_jobs' | 'on_time_percentage' | 'first_time_fix_percentage' | 'is_active' | 'is_available' | 'background_check_status'>): Promise<ProProfile | null> {
  try {
    const result = await db.prepare(`
      INSERT INTO pro_profiles (
        user_id, company_name, first_name, last_name, business_address, city, state, zip_code, 
        latitude, longitude, license_number, license_state, service_radius_miles
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      userId,
      profileData.company_name,
      profileData.first_name,
      profileData.last_name,
      profileData.business_address || null,
      profileData.city || null,
      profileData.state || null,
      profileData.zip_code || null,
      profileData.latitude || null,
      profileData.longitude || null,
      profileData.license_number || null,
      profileData.license_state || null,
      profileData.service_radius_miles || 25
    ).run();

    if (result.success && result.meta.last_row_id) {
      return findProProfileByUserId(db, userId);
    }
    return null;
  } catch (error) {
    console.error('Error creating pro profile:', error);
    return null;
  }
}

export async function findCustomerProfileByUserId(db: D1Database, userId: number): Promise<CustomerProfile | null> {
  try {
    const profile = await db.prepare(`
      SELECT * FROM customer_profiles WHERE user_id = ?
    `).bind(userId).first<CustomerProfile>();
    
    return profile || null;
  } catch (error) {
    console.error('Error finding customer profile:', error);
    return null;
  }
}

export async function findProProfileByUserId(db: D1Database, userId: number): Promise<ProProfile | null> {
  try {
    const profile = await db.prepare(`
      SELECT * FROM pro_profiles WHERE user_id = ?
    `).bind(userId).first<ProProfile>();
    
    return profile || null;
  } catch (error) {
    console.error('Error finding pro profile:', error);
    return null;
  }
}

export async function getAllServiceCategories(db: D1Database): Promise<ServiceCategory[]> {
  try {
    const result = await db.prepare(`
      SELECT * FROM service_categories 
      WHERE is_active = 1 
      ORDER BY sort_order ASC, display_name ASC
    `).all<ServiceCategory>();
    
    return result.results || [];
  } catch (error) {
    console.error('Error fetching service categories:', error);
    return [];
  }
}

export async function getServiceItemsByCategory(db: D1Database, categoryId: number): Promise<ServiceItem[]> {
  try {
    const result = await db.prepare(`
      SELECT * FROM service_items 
      WHERE category_id = ? AND is_active = 1
      ORDER BY sort_order ASC, display_name ASC
    `).bind(categoryId).all<ServiceItem>();
    
    return result.results || [];
  } catch (error) {
    console.error('Error fetching service items:', error);
    return [];
  }
}

export async function findServiceItemById(db: D1Database, id: number): Promise<ServiceItem | null> {
  try {
    const item = await db.prepare(`
      SELECT * FROM service_items WHERE id = ? AND is_active = 1
    `).bind(id).first<ServiceItem>();
    
    return item || null;
  } catch (error) {
    console.error('Error finding service item:', error);
    return null;
  }
}

export async function createBooking(db: D1Database, bookingData: Omit<Booking, 'id' | 'created_at' | 'updated_at' | 'status' | 'payment_status'>): Promise<Booking | null> {
  try {
    const result = await db.prepare(`
      INSERT INTO bookings (
        customer_id, service_item_id, urgency, service_address_line1, service_address_line2,
        service_city, service_state, service_zip, service_latitude, service_longitude,
        preferred_date, preferred_time_start, preferred_time_end, problem_description,
        customer_notes, diagnostic_fee, estimated_total_min, estimated_total_max
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      bookingData.customer_id,
      bookingData.service_item_id,
      bookingData.urgency || 'standard',
      bookingData.service_address_line1,
      bookingData.service_address_line2 || null,
      bookingData.service_city,
      bookingData.service_state,
      bookingData.service_zip,
      bookingData.service_latitude || null,
      bookingData.service_longitude || null,
      bookingData.preferred_date || null,
      bookingData.preferred_time_start || null,
      bookingData.preferred_time_end || null,
      bookingData.problem_description,
      bookingData.customer_notes || null,
      bookingData.diagnostic_fee,
      bookingData.estimated_total_min || null,
      bookingData.estimated_total_max || null
    ).run();

    if (result.success && result.meta.last_row_id) {
      return findBookingById(db, result.meta.last_row_id as number);
    }
    return null;
  } catch (error) {
    console.error('Error creating booking:', error);
    return null;
  }
}

export async function findBookingById(db: D1Database, id: number): Promise<Booking | null> {
  try {
    const booking = await db.prepare(`
      SELECT * FROM bookings WHERE id = ?
    `).bind(id).first<Booking>();
    
    return booking || null;
  } catch (error) {
    console.error('Error finding booking:', error);
    return null;
  }
}

export async function getBookingsByCustomer(db: D1Database, customerId: number, limit: number = 20, offset: number = 0): Promise<Booking[]> {
  try {
    const result = await db.prepare(`
      SELECT b.*, si.display_name as service_name, sc.display_name as category_name
      FROM bookings b
      JOIN service_items si ON b.service_item_id = si.id
      JOIN service_categories sc ON si.category_id = sc.id
      WHERE b.customer_id = ?
      ORDER BY b.created_at DESC
      LIMIT ? OFFSET ?
    `).bind(customerId, limit, offset).all();
    
    return result.results || [];
  } catch (error) {
    console.error('Error fetching customer bookings:', error);
    return [];
  }
}