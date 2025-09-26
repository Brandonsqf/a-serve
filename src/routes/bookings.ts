import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { Bindings, User, Booking, BookingRequest, ApiResponse, CustomerProfile } from '../types';
import { requireAuth, requireRole } from '../utils/auth';
import { 
  createBooking, 
  findBookingById, 
  getBookingsByCustomer, 
  findServiceItemById,
  findCustomerProfileByUserId 
} from '../utils/database';

const bookings = new Hono<{ Bindings: Bindings }>();

// Apply authentication middleware to all booking routes
bookings.use('*', requireAuth);

// Validation schema for booking creation
const createBookingSchema = z.object({
  service_item_id: z.number().positive('Service item ID is required'),
  urgency: z.enum(['standard', 'urgent', 'emergency']).optional().default('standard'),
  service_address_line1: z.string().min(1, 'Service address is required'),
  service_address_line2: z.string().optional(),
  service_city: z.string().min(1, 'City is required'),
  service_state: z.string().min(2, 'State is required'),
  service_zip: z.string().min(5, 'ZIP code is required'),
  preferred_date: z.string().optional(),
  preferred_time_start: z.string().optional(),
  preferred_time_end: z.string().optional(),
  problem_description: z.string().min(10, 'Problem description must be at least 10 characters'),
  customer_notes: z.string().optional()
});

// POST /bookings - Create a new booking (customers only)
bookings.post('/', 
  requireRole(['customer']),
  zValidator('json', createBookingSchema),
  async (c) => {
    try {
      const user = c.get('user') as User;
      const bookingData = c.req.valid('json') as BookingRequest;

      // Get customer profile
      const customerProfile = await findCustomerProfileByUserId(c.env.DB, user.id);
      if (!customerProfile) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Customer profile not found'
        }, 404);
      }

      // Validate service item exists
      const serviceItem = await findServiceItemById(c.env.DB, bookingData.service_item_id);
      if (!serviceItem) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Service item not found'
        }, 404);
      }

      // Calculate pricing based on urgency
      const urgencyMultiplier = bookingData.urgency === 'emergency' ? 1.5 : 
                               bookingData.urgency === 'urgent' ? 1.25 : 1.0;
      
      const diagnosticFee = serviceItem.diagnostic_fee * urgencyMultiplier;
      const estimatedMin = serviceItem.price_min ? serviceItem.price_min * urgencyMultiplier : undefined;
      const estimatedMax = serviceItem.price_max ? serviceItem.price_max * urgencyMultiplier : undefined;

      // TODO: Add geocoding for address coordinates
      // For now, we'll set coordinates to null and implement geocoding later

      const newBooking = await createBooking(c.env.DB, {
        customer_id: customerProfile.id,
        service_item_id: bookingData.service_item_id,
        urgency: bookingData.urgency || 'standard',
        service_address_line1: bookingData.service_address_line1,
        service_address_line2: bookingData.service_address_line2,
        service_city: bookingData.service_city,
        service_state: bookingData.service_state,
        service_zip: bookingData.service_zip,
        service_latitude: null, // TODO: Implement geocoding
        service_longitude: null, // TODO: Implement geocoding
        preferred_date: bookingData.preferred_date,
        preferred_time_start: bookingData.preferred_time_start,
        preferred_time_end: bookingData.preferred_time_end,
        problem_description: bookingData.problem_description,
        customer_notes: bookingData.customer_notes,
        diagnostic_fee: diagnosticFee,
        estimated_total_min: estimatedMin,
        estimated_total_max: estimatedMax
      });

      if (!newBooking) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Failed to create booking'
        }, 500);
      }

      // TODO: Trigger dispatch logic here
      // - Find available pros in the area
      // - Send job offers to qualified pros
      // - Set up 5-minute timeout for responses

      return c.json<ApiResponse<Booking>>({
        success: true,
        data: newBooking,
        message: 'Booking created successfully. We are finding the best pro for your job.'
      });

    } catch (error) {
      console.error('Error creating booking:', error);
      return c.json<ApiResponse>({
        success: false,
        error: 'Internal server error'
      }, 500);
    }
  }
);

// GET /bookings - Get user's bookings
bookings.get('/', async (c) => {
  try {
    const user = c.get('user') as User;
    const page = parseInt(c.req.query('page') || '1');
    const limit = parseInt(c.req.query('limit') || '20');
    const offset = (page - 1) * limit;

    let userBookings: Booking[] = [];

    if (user.role === 'customer') {
      const customerProfile = await findCustomerProfileByUserId(c.env.DB, user.id);
      if (customerProfile) {
        userBookings = await getBookingsByCustomer(c.env.DB, customerProfile.id, limit, offset);
      }
    } else if (user.role === 'pro') {
      // TODO: Implement getBookingsByPro function
      // userBookings = await getBookingsByPro(c.env.DB, proProfile.id, limit, offset);
    } else if (user.role === 'admin') {
      // TODO: Implement getAllBookings function for admin
      // userBookings = await getAllBookings(c.env.DB, limit, offset);
    }

    return c.json<ApiResponse<Booking[]>>({
      success: true,
      data: userBookings
    });

  } catch (error) {
    console.error('Error fetching bookings:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to fetch bookings'
    }, 500);
  }
});

// GET /bookings/:bookingId - Get specific booking
bookings.get('/:bookingId', async (c) => {
  try {
    const user = c.get('user') as User;
    const bookingId = parseInt(c.req.param('bookingId'));

    if (isNaN(bookingId)) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Invalid booking ID'
      }, 400);
    }

    const booking = await findBookingById(c.env.DB, bookingId);
    
    if (!booking) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Booking not found'
      }, 404);
    }

    // Check if user has access to this booking
    if (user.role === 'customer') {
      const customerProfile = await findCustomerProfileByUserId(c.env.DB, user.id);
      if (!customerProfile || booking.customer_id !== customerProfile.id) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Access denied'
        }, 403);
      }
    } else if (user.role === 'pro') {
      // TODO: Check if pro is assigned to this booking
    } else if (user.role !== 'admin') {
      return c.json<ApiResponse>({
        success: false,
        error: 'Access denied'
      }, 403);
    }

    return c.json<ApiResponse<Booking>>({
      success: true,
      data: booking
    });

  } catch (error) {
    console.error('Error fetching booking:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to fetch booking'
    }, 500);
  }
});

// PUT /bookings/:bookingId/cancel - Cancel a booking
bookings.put('/:bookingId/cancel', async (c) => {
  try {
    const user = c.get('user') as User;
    const bookingId = parseInt(c.req.param('bookingId'));

    if (isNaN(bookingId)) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Invalid booking ID'
      }, 400);
    }

    const booking = await findBookingById(c.env.DB, bookingId);
    
    if (!booking) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Booking not found'
      }, 404);
    }

    // Check if booking can be cancelled
    if (['completed', 'cancelled'].includes(booking.status)) {
      return c.json<ApiResponse>({
        success: false,
        error: 'This booking cannot be cancelled'
      }, 400);
    }

    // Check permissions
    if (user.role === 'customer') {
      const customerProfile = await findCustomerProfileByUserId(c.env.DB, user.id);
      if (!customerProfile || booking.customer_id !== customerProfile.id) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Access denied'
        }, 403);
      }
    }

    // Update booking status
    await c.env.DB.prepare(`
      UPDATE bookings 
      SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `).bind(bookingId).run();

    // TODO: Notify assigned pro if any
    // TODO: Process refund if payment was captured

    return c.json<ApiResponse>({
      success: true,
      message: 'Booking cancelled successfully'
    });

  } catch (error) {
    console.error('Error cancelling booking:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to cancel booking'
    }, 500);
  }
});

export default bookings;