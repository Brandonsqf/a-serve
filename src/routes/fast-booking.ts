// Ultra-Fast 3-Step Booking API
// Target: Issue → Time → Confirm in <1.5s total

import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { FastPricingService } from '../services/fast-pricing';
import { PaymentService } from '../services/payment';
import { WebSocketService } from '../services/websocket';
import { EnhancedBindings } from '../types';

const fastBooking = new Hono<{ Bindings: EnhancedBindings }>();

// Step 1: Intent Parsing + Instant Quote (Target: <500ms)
const intentSchema = z.object({
  issue_description: z.string().min(1).max(500),
  urgency: z.enum(['standard', 'urgent', 'emergency']).optional().default('standard'),
  zip_code: z.string().regex(/^\d{5}$/)
});

fastBooking.post('/intent-quote', zValidator('json', intentSchema), async (c) => {
  const startTime = Date.now();
  
  try {
    const { issue_description, urgency, zip_code } = c.req.valid('json');
    const fastPricing = new FastPricingService(c.env);
    
    // AI-powered service matching (simplified for speed)
    const serviceId = await matchServiceFromIntent(issue_description, c.env);
    if (!serviceId) {
      return c.json({
        success: false,
        error: 'Could not match your issue to our services'
      }, 400);
    }

    // Get instant quote and availability
    const [quote, availability] = await Promise.all([
      fastPricing.getInstantQuote(serviceId, zip_code, urgency),
      fastPricing.getFastAvailability(serviceId, zip_code, urgency)
    ]);

    if (!quote) {
      return c.json({
        success: false,
        error: 'Unable to generate quote at this time'
      }, 500);
    }

    const duration = Date.now() - startTime;
    
    // Track performance
    await fastPricing.trackQuotePerformance(serviceId, zip_code, duration);

    return c.json({
      success: true,
      data: {
        service_id: serviceId,
        quote: {
          diagnostic_fee: quote.diagnostic_fee,
          service_range: `$${quote.service_min}-${quote.service_max}`,
          total_range: `$${quote.total_min}-${quote.total_max}`,
          duration_hours: Math.round(quote.estimated_duration / 60),
          urgency_badge: urgency.toUpperCase()
        },
        availability: availability,
        performance: { duration_ms: duration }
      }
    });

  } catch (error) {
    console.error('Intent quote error:', error);
    return c.json({
      success: false,
      error: 'Service temporarily unavailable'
    }, 500);
  }
});

// Step 2: Book Time Slot (Target: <300ms)
const slotSchema = z.object({
  service_id: z.number(),
  zip_code: z.string().regex(/^\d{5}$/),
  slot_id: z.string(),
  urgency: z.enum(['standard', 'urgent', 'emergency']).default('standard'),
  customer_info: z.object({
    email: z.string().email(),
    phone: z.string().regex(/^\+?[\d\s\-\(\)]+$/),
    first_name: z.string().min(1),
    last_name: z.string().min(1)
  }).optional()
});

fastBooking.post('/book-slot', zValidator('json', slotSchema), async (c) => {
  const startTime = Date.now();
  
  try {
    const { service_id, zip_code, slot_id, urgency, customer_info } = c.req.valid('json');
    
    // Create booking record
    const bookingId = await createFastBooking({
      service_id,
      zip_code,
      slot_id,
      urgency,
      customer_info
    }, c.env);

    if (!bookingId) {
      return c.json({
        success: false,
        error: 'Unable to reserve time slot'
      }, 500);
    }

    // Get payment intent for diagnostic fee hold
    const fastPricing = new FastPricingService(c.env);
    const quote = await fastPricing.getInstantQuote(service_id, zip_code, urgency);
    
    if (!quote) {
      return c.json({
        success: false,
        error: 'Unable to calculate payment amount'
      }, 500);
    }

    const paymentService = new PaymentService(c.env);
    const paymentIntent = await paymentService.createPaymentIntent(
      quote.diagnostic_fee,
      'USD',
      { booking_id: bookingId, type: 'diagnostic_hold' }
    );

    const duration = Date.now() - startTime;

    return c.json({
      success: true,
      data: {
        booking_id: bookingId,
        payment_intent: {
          client_secret: paymentIntent.client_secret,
          amount: quote.diagnostic_fee,
          currency: 'USD'
        },
        booking_summary: {
          service_id,
          slot_id,
          diagnostic_fee: quote.diagnostic_fee,
          estimated_total_range: `$${quote.total_min}-${quote.total_max}`
        },
        performance: { duration_ms: duration }
      }
    });

  } catch (error) {
    console.error('Slot booking error:', error);
    return c.json({
      success: false,
      error: 'Unable to book time slot'
    }, 500);
  }
});

// Step 3: Confirm Payment + Complete Booking (Target: <500ms)
const confirmSchema = z.object({
  booking_id: z.number(),
  payment_intent_id: z.string(),
  service_address: z.object({
    street: z.string().min(1),
    city: z.string().min(1),
    state: z.string().length(2),
    zip_code: z.string().regex(/^\d{5}$/)
  }),
  access_notes: z.string().max(500).optional(),
  preferred_pro_gender: z.enum(['any', 'male', 'female']).optional().default('any')
});

fastBooking.post('/confirm', zValidator('json', confirmSchema), async (c) => {
  const startTime = Date.now();
  
  try {
    const { booking_id, payment_intent_id, service_address, access_notes, preferred_pro_gender } = c.req.valid('json');
    
    // Verify payment
    const paymentService = new PaymentService(c.env);
    const paymentValid = await paymentService.verifyPaymentIntent(payment_intent_id);
    
    if (!paymentValid) {
      return c.json({
        success: false,
        error: 'Payment verification failed'
      }, 400);
    }

    // Update booking with final details
    const confirmed = await confirmFastBooking({
      booking_id,
      payment_intent_id,
      service_address,
      access_notes,
      preferred_pro_gender
    }, c.env);

    if (!confirmed) {
      return c.json({
        success: false,
        error: 'Unable to confirm booking'
      }, 500);
    }

    // Trigger pro dispatch (async)
    triggerProDispatch(booking_id, c.env); // Don't await - run in background

    // Send real-time update
    const wsService = new WebSocketService(c.env);
    await wsService.broadcastToBooking(booking_id, {
      type: 'booking_confirmed',
      status: 'dispatching',
      message: 'Your booking is confirmed! Finding the best pro for you...'
    });

    const duration = Date.now() - startTime;

    return c.json({
      success: true,
      data: {
        booking_id,
        status: 'confirmed',
        dispatch_eta: '5-15 minutes',
        tracking_url: `/tracking/${booking_id}`,
        support_phone: '+1-800-ASERVE',
        performance: { duration_ms: duration }
      }
    });

  } catch (error) {
    console.error('Booking confirmation error:', error);
    return c.json({
      success: false,
      error: 'Unable to confirm booking'
    }, 500);
  }
});

// Get booking status (for real-time updates)
fastBooking.get('/status/:bookingId', async (c) => {
  try {
    const bookingId = parseInt(c.req.param('bookingId'));
    
    const booking = await c.env.DB.prepare(`
      SELECT b.*, d.pro_id, d.status as dispatch_status, d.eta_minutes,
             pp.first_name, pp.last_name, pp.rating_average, pp.photo_url
      FROM bookings b
      LEFT JOIN dispatches d ON b.id = d.booking_id
      LEFT JOIN pro_profiles pp ON d.pro_id = pp.id
      WHERE b.id = ?
    `).bind(bookingId).first();

    if (!booking) {
      return c.json({ success: false, error: 'Booking not found' }, 404);
    }

    return c.json({
      success: true,
      data: {
        booking_id: bookingId,
        status: booking.status,
        dispatch_status: booking.dispatch_status,
        eta_minutes: booking.eta_minutes,
        pro_info: booking.pro_id ? {
          name: `${booking.first_name} ${booking.last_name}`,
          rating: booking.rating_average,
          photo_url: booking.photo_url
        } : null
      }
    });

  } catch (error) {
    console.error('Status check error:', error);
    return c.json({ success: false, error: 'Unable to get status' }, 500);
  }
});

// Helper functions

async function matchServiceFromIntent(description: string, env: EnhancedBindings): Promise<number | null> {
  try {
    // Simple keyword matching for speed (replace with AI in production)
    const keywords = description.toLowerCase();
    
    let serviceId = null;
    
    if (keywords.includes('toilet') || keywords.includes('clog') || keywords.includes('flush')) {
      serviceId = 1; // Toilet repair
    } else if (keywords.includes('faucet') || keywords.includes('leak') || keywords.includes('drip')) {
      serviceId = 2; // Faucet repair
    } else if (keywords.includes('outlet') || keywords.includes('electrical') || keywords.includes('switch')) {
      serviceId = 5; // Electrical outlet
    } else if (keywords.includes('ac') || keywords.includes('heat') || keywords.includes('hvac') || keywords.includes('cool')) {
      serviceId = 9; // HVAC service
    } else {
      // Default to general handyman
      serviceId = 13;
    }
    
    // Verify service exists
    const service = await env.DB.prepare(`
      SELECT id FROM service_items WHERE id = ? AND is_active = 1
    `).bind(serviceId).first();
    
    return service ? serviceId : 13; // Fallback to handyman

  } catch (error) {
    console.error('Service matching error:', error);
    return null;
  }
}

async function createFastBooking(data: any, env: EnhancedBindings): Promise<number | null> {
  try {
    const result = await env.DB.prepare(`
      INSERT INTO bookings (
        customer_id, service_item_id, problem_description, urgency,
        zip_code, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    `).bind(
      null, // No customer_id for guest booking
      data.service_id,
      `Fast booking via slot ${data.slot_id}`,
      data.urgency,
      data.zip_code
    ).run();

    return result.meta?.last_row_id as number || null;

  } catch (error) {
    console.error('Fast booking creation error:', error);
    return null;
  }
}

async function confirmFastBooking(data: any, env: EnhancedBindings): Promise<boolean> {
  try {
    await env.DB.prepare(`
      UPDATE bookings SET
        service_address = ?,
        access_notes = ?,
        status = 'confirmed',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(
      JSON.stringify(data.service_address),
      data.access_notes || '',
      data.booking_id
    ).run();

    return true;

  } catch (error) {
    console.error('Fast booking confirmation error:', error);
    return false;
  }
}

async function triggerProDispatch(bookingId: number, env: EnhancedBindings): Promise<void> {
  try {
    // This would trigger your dispatch algorithm
    // For now, just update status
    setTimeout(async () => {
      await env.DB.prepare(`
        UPDATE bookings SET status = 'dispatching' WHERE id = ?
      `).bind(bookingId).run();
    }, 1000);

  } catch (error) {
    console.error('Dispatch trigger error:', error);
  }
}

export default fastBooking;