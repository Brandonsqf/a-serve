// A-Serve TypeScript Type Definitions

export interface Bindings {
  DB: D1Database;
  R2_MEDIA: R2Bucket;
  KV_SESSIONS: KVNamespace;
}

export interface User {
  id: number;
  email: string;
  phone?: string;
  password_hash?: string;
  role: 'customer' | 'pro' | 'admin';
  email_verified: boolean;
  phone_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface CustomerProfile {
  id: number;
  user_id: number;
  first_name: string;
  last_name: string;
  address_line1?: string;
  address_line2?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  latitude?: number;
  longitude?: number;
  stripe_customer_id?: string;
  created_at: string;
  updated_at: string;
}

export interface ProProfile {
  id: number;
  user_id: number;
  company_name: string;
  first_name: string;
  last_name: string;
  business_address?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  latitude?: number;
  longitude?: number;
  license_number?: string;
  license_state?: string;
  license_expiry?: string;
  insurance_provider?: string;
  insurance_policy?: string;
  insurance_expiry?: string;
  background_check_status: 'pending' | 'approved' | 'rejected';
  background_check_date?: string;
  stripe_connect_id?: string;
  service_radius_miles: number;
  hourly_rate?: number;
  tier: 'bronze' | 'silver' | 'gold';
  rating_average: number;
  rating_count: number;
  completed_jobs: number;
  on_time_percentage: number;
  first_time_fix_percentage: number;
  is_active: boolean;
  is_available: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServiceCategory {
  id: number;
  name: string;
  display_name: string;
  description?: string;
  icon?: string;
  color?: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export interface ServiceItem {
  id: number;
  category_id: number;
  name: string;
  display_name: string;
  description?: string;
  diagnostic_fee: number;
  price_min?: number;
  price_max?: number;
  estimated_duration_minutes?: number;
  requires_parts: boolean;
  urgency_multiplier: number;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export interface Booking {
  id: number;
  customer_id: number;
  service_item_id: number;
  status: 'pending' | 'scheduled' | 'dispatched' | 'in_progress' | 'completed' | 'cancelled' | 'no_show' | 'requires_reschedule';
  urgency: 'standard' | 'urgent' | 'emergency';
  service_address_line1: string;
  service_address_line2?: string;
  service_city: string;
  service_state: string;
  service_zip: string;
  service_latitude?: number;
  service_longitude?: number;
  preferred_date?: string;
  preferred_time_start?: string;
  preferred_time_end?: string;
  scheduled_datetime?: string;
  estimated_duration_minutes?: number;
  problem_description: string;
  customer_notes?: string;
  diagnostic_fee: number;
  estimated_total_min?: number;
  estimated_total_max?: number;
  final_total?: number;
  stripe_payment_intent_id?: string;
  payment_status: 'pending' | 'authorized' | 'captured' | 'failed' | 'refunded';
  completed_at?: string;
  warranty_expires_at?: string;
  created_at: string;
  updated_at: string;
}

export interface Dispatch {
  id: number;
  booking_id: number;
  pro_id?: number;
  status: 'searching' | 'offered' | 'accepted' | 'declined' | 'timeout' | 'reassigned';
  offered_at?: string;
  response_deadline?: string;
  accepted_at?: string;
  declined_at?: string;
  decline_reason?: string;
  eta_minutes?: number;
  arrived_at?: string;
  started_work_at?: string;
  completed_at?: string;
  created_at: string;
}

export interface BookingLineItem {
  id: number;
  booking_id: number;
  type: 'diagnostic' | 'labor' | 'parts' | 'upsell' | 'travel';
  description: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  requires_approval: boolean;
  approved_by_customer: boolean;
  approved_at?: string;
  created_at: string;
}

export interface Review {
  id: number;
  booking_id: number;
  customer_id: number;
  pro_id: number;
  rating: number;
  review_text?: string;
  tags?: string; // JSON array
  would_recommend?: boolean;
  created_at: string;
}

export interface AuthPayload {
  userId: number;
  email: string;
  role: string;
  exp: number;
}

// API Request/Response types
export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  phone?: string;
  role: 'customer' | 'pro';
  profile: CustomerProfileRequest | ProProfileRequest;
}

export interface CustomerProfileRequest {
  first_name: string;
  last_name: string;
  address_line1?: string;
  address_line2?: string;
  city?: string;
  state?: string;
  zip_code?: string;
}

export interface ProProfileRequest {
  company_name: string;
  first_name: string;
  last_name: string;
  business_address?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  license_number?: string;
  license_state?: string;
  service_radius_miles?: number;
}

export interface BookingRequest {
  service_item_id: number;
  urgency?: 'standard' | 'urgent' | 'emergency';
  service_address_line1: string;
  service_address_line2?: string;
  service_city: string;
  service_state: string;
  service_zip: string;
  preferred_date?: string;
  preferred_time_start?: string;
  preferred_time_end?: string;
  problem_description: string;
  customer_notes?: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// AI Booking Types
export interface AIBookingIntent {
  trade?: 'plumbing' | 'electrical' | 'hvac' | 'handyman';
  service_type?: string;
  urgency?: 'standard' | 'urgent' | 'emergency';
  zip_code?: string;
  preferred_time?: string;
  notes?: string;
  confidence: number;
}

export interface AIConversation {
  id: string;
  customer_id?: number;
  messages: AIMessage[];
  current_step: 'intent' | 'address' | 'scheduling' | 'confirmation' | 'completed';
  extracted_intent?: AIBookingIntent;
  booking_id?: number;
  created_at: string;
  updated_at: string;
}

export interface AIMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  metadata?: {
    intent_extracted?: AIBookingIntent;
    pricing_quote?: PricingQuote;
    availability_slots?: AvailabilitySlot[];
  };
}

// Pricing and Availability Types
export interface PricingQuote {
  service_item_id: number;
  diagnostic_fee: number;
  service_min: number;
  service_max: number;
  estimated_duration: number;
  urgency_multiplier: number;
  total_min: number;
  total_max: number;
  currency: string;
}

export interface AvailabilitySlot {
  slot_id: string;
  date: string;
  start_time: string;
  end_time: string;
  pro_id?: number;
  pro_name?: string;
  pro_rating?: number;
  eta_minutes?: number;
}

// Payment Types
export interface PaymentIntent {
  id: string;
  client_secret: string;
  amount: number;
  currency: string;
  status: string;
  metadata: {
    booking_id: string;
    customer_id: string;
  };
}

export interface StripeConnect {
  account_id: string;
  charges_enabled: boolean;
  payouts_enabled: boolean;
  requirements: {
    currently_due: string[];
    eventually_due: string[];
    past_due: string[];
  };
}

// Real-time Communication Types
export interface WebSocketMessage {
  type: 'booking_update' | 'chat_message' | 'location_update' | 'dispatch_update';
  booking_id: number;
  data: any;
  timestamp: string;
}

export interface ChatMessage {
  id: string;
  booking_id: number;
  sender_id: number;
  sender_role: 'customer' | 'pro' | 'admin' | 'ai';
  content: string;
  message_type: 'text' | 'image' | 'location' | 'system';
  created_at: string;
}

// Dispatch and Location Types
export interface Dispatch extends Omit<Dispatch, 'id'> {
  id: number;
  current_location?: {
    latitude: number;
    longitude: number;
    updated_at: string;
  };
  estimated_arrival?: string;
}

export interface LocationUpdate {
  booking_id: number;
  pro_id: number;
  latitude: number;
  longitude: number;
  heading?: number;
  speed?: number;
  timestamp: string;
}

// Voice Booking Types
export interface VoiceSession {
  id: string;
  customer_id?: number;
  phone_number?: string;
  transcript: string;
  status: 'active' | 'completed' | 'failed';
  ai_conversation_id?: string;
  created_at: string;
}

// Enhanced Bindings for new services
export interface EnhancedBindings extends Bindings {
  // Environment variables
  OPENAI_API_KEY: string;
  STRIPE_SECRET_KEY: string;
  STRIPE_PUBLISHABLE_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  JWT_SECRET: string;
  WEBSOCKET_AUTH_SECRET: string;
  GOOGLE_MAPS_API_KEY?: string;
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
}