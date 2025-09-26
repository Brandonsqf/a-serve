import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { EnhancedBindings, AvailabilitySlot, ApiResponse, User } from '../types';
import { AvailabilityService } from '../services/availability';
import { requireAuth, requireRole, getAuthenticatedUser } from '../utils/auth';
import { findProProfileByUserId } from '../utils/database';

const availability = new Hono<{ Bindings: EnhancedBindings }>();

// Validation schemas
const availabilitySearchSchema = z.object({
  service_item_id: z.number().positive('Service item ID is required'),
  zip_code: z.string().min(5, 'Valid ZIP code is required'),
  urgency: z.enum(['standard', 'urgent', 'emergency']).optional().default('standard'),
  preferred_date: z.string().optional()
});

const bookSlotSchema = z.object({
  slot_id: z.string().min(1, 'Slot ID is required'),
  booking_id: z.number().positive('Booking ID is required')
});

const proAvailabilitySchema = z.object({
  is_available: z.boolean()
});

// POST /availability/search - Find available time slots
availability.post('/search', zValidator('json', availabilitySearchSchema), async (c) => {
  try {
    const { service_item_id, zip_code, urgency, preferred_date } = c.req.valid('json');
    
    const availabilityService = new AvailabilityService(c.env);
    const slots = await availabilityService.findAvailableSlots(
      service_item_id,
      zip_code,
      urgency,
      preferred_date
    );
    
    return c.json<ApiResponse<AvailabilitySlot[]>>({
      success: true,
      data: slots,
      message: slots.length === 0 ? 'No available slots found for the specified criteria' : undefined
    });

  } catch (error) {
    console.error('Availability search error:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to search for available slots'
    }, 500);
  }
});

// POST /availability/book-slot - Book a specific time slot
availability.post('/book-slot', 
  requireAuth,
  requireRole(['customer', 'admin']),
  zValidator('json', bookSlotSchema),
  async (c) => {
    try {
      const { slot_id, booking_id } = c.req.valid('json');
      
      const availabilityService = new AvailabilityService(c.env);
      const success = await availabilityService.bookTimeSlot(slot_id, booking_id);
      
      if (!success) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Failed to book the selected time slot'
        }, 400);
      }

      return c.json<ApiResponse>({
        success: true,
        message: 'Time slot booked successfully'
      });

    } catch (error) {
      console.error('Slot booking error:', error);
      return c.json<ApiResponse>({
        success: false,
        error: 'Failed to book time slot'
      }, 500);
    }
  }
);

// GET /availability/pro/status - Get pro's current availability status
availability.get('/pro/status',
  requireAuth,
  requireRole(['pro']),
  async (c) => {
    try {
      const user = c.get('user') as User;
      const proProfile = await findProProfileByUserId(c.env.DB, user.id);
      
      if (!proProfile) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Pro profile not found'
        }, 404);
      }

      const availabilityService = new AvailabilityService(c.env);
      const isAvailable = await availabilityService.getProCurrentAvailability(proProfile.id);
      
      return c.json<ApiResponse>({
        success: true,
        data: {
          pro_id: proProfile.id,
          is_available: isAvailable,
          last_updated: proProfile.updated_at
        }
      });

    } catch (error) {
      console.error('Pro availability status error:', error);
      return c.json<ApiResponse>({
        success: false,
        error: 'Failed to get availability status'
      }, 500);
    }
  }
);

// PUT /availability/pro/toggle - Toggle pro availability
availability.put('/pro/toggle',
  requireAuth,
  requireRole(['pro']),
  zValidator('json', proAvailabilitySchema),
  async (c) => {
    try {
      const user = c.get('user') as User;
      const { is_available } = c.req.valid('json');
      
      const proProfile = await findProProfileByUserId(c.env.DB, user.id);
      if (!proProfile) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Pro profile not found'
        }, 404);
      }

      const availabilityService = new AvailabilityService(c.env);
      await availabilityService.updateProAvailability(proProfile.id, is_available);
      
      return c.json<ApiResponse>({
        success: true,
        data: {
          pro_id: proProfile.id,
          is_available: is_available
        },
        message: `Availability ${is_available ? 'enabled' : 'disabled'} successfully`
      });

    } catch (error) {
      console.error('Pro availability toggle error:', error);
      return c.json<ApiResponse>({
        success: false,
        error: 'Failed to update availability status'
      }, 500);
    }
  }
);

// GET /availability/pro/schedule - Get pro's weekly schedule
availability.get('/pro/schedule',
  requireAuth,
  requireRole(['pro']),
  async (c) => {
    try {
      const user = c.get('user') as User;
      const proProfile = await findProProfileByUserId(c.env.DB, user.id);
      
      if (!proProfile) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Pro profile not found'
        }, 404);
      }

      // Get pro's weekly availability schedule
      const schedule = await c.env.DB.prepare(`
        SELECT day_of_week, start_time, end_time, is_available
        FROM pro_availability 
        WHERE pro_id = ?
        ORDER BY day_of_week
      `).bind(proProfile.id).all();

      // Get upcoming time off periods
      const timeOff = await c.env.DB.prepare(`
        SELECT start_datetime, end_datetime, reason
        FROM pro_time_off 
        WHERE pro_id = ? AND end_datetime >= datetime('now')
        ORDER BY start_datetime
      `).bind(proProfile.id).all();

      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      
      const formattedSchedule = (schedule.results || []).map((day: any) => ({
        day_of_week: day.day_of_week,
        day_name: dayNames[day.day_of_week],
        start_time: day.start_time,
        end_time: day.end_time,
        is_available: day.is_available
      }));

      return c.json<ApiResponse>({
        success: true,
        data: {
          weekly_schedule: formattedSchedule,
          time_off_periods: timeOff.results || [],
          pro_id: proProfile.id
        }
      });

    } catch (error) {
      console.error('Pro schedule retrieval error:', error);
      return c.json<ApiResponse>({
        success: false,
        error: 'Failed to retrieve schedule'
      }, 500);
    }
  }
);

// POST /availability/pro/time-off - Add time off period
availability.post('/pro/time-off',
  requireAuth,
  requireRole(['pro']),
  zValidator('json', z.object({
    start_datetime: z.string(),
    end_datetime: z.string(),
    reason: z.string().optional()
  })),
  async (c) => {
    try {
      const user = c.get('user') as User;
      const { start_datetime, end_datetime, reason } = c.req.valid('json');
      
      const proProfile = await findProProfileByUserId(c.env.DB, user.id);
      if (!proProfile) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Pro profile not found'
        }, 404);
      }

      // Validate datetime format and logic
      const startDate = new Date(start_datetime);
      const endDate = new Date(end_datetime);
      
      if (startDate >= endDate) {
        return c.json<ApiResponse>({
          success: false,
          error: 'End time must be after start time'
        }, 400);
      }

      // Add time off period
      const result = await c.env.DB.prepare(`
        INSERT INTO pro_time_off (pro_id, start_datetime, end_datetime, reason)
        VALUES (?, ?, ?, ?)
      `).bind(proProfile.id, start_datetime, end_datetime, reason || null).run();

      if (!result.success) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Failed to add time off period'
        }, 500);
      }

      return c.json<ApiResponse>({
        success: true,
        data: {
          time_off_id: result.meta.last_row_id,
          start_datetime: start_datetime,
          end_datetime: end_datetime,
          reason: reason
        },
        message: 'Time off period added successfully'
      });

    } catch (error) {
      console.error('Time off addition error:', error);
      return c.json<ApiResponse>({
        success: false,
        error: 'Failed to add time off period'
      }, 500);
    }
  }
);

// GET /availability/stats/:zipCode - Get availability statistics for area
availability.get('/stats/:zipCode', async (c) => {
  try {
    const zipCode = c.req.param('zipCode');
    
    // Get availability statistics for the area
    const stats = await c.env.DB.prepare(`
      SELECT 
        COUNT(DISTINCT pp.id) as total_pros,
        COUNT(DISTINCT CASE WHEN pp.is_available = 1 THEN pp.id END) as available_pros,
        AVG(pp.rating_average) as avg_rating,
        COUNT(DISTINCT CASE WHEN pp.tier = 'gold' THEN pp.id END) as gold_pros,
        COUNT(DISTINCT CASE WHEN pp.tier = 'silver' THEN pp.id END) as silver_pros,
        COUNT(DISTINCT CASE WHEN pp.tier = 'bronze' THEN pp.id END) as bronze_pros
      FROM pro_profiles pp
      WHERE pp.is_active = 1
        -- TODO: Add geographic filtering by service radius and ZIP
    `).first();

    // Get response time statistics
    const responseStats = await c.env.DB.prepare(`
      SELECT 
        AVG(CASE WHEN d.accepted_at IS NOT NULL THEN 
          (julianday(d.accepted_at) - julianday(d.offered_at)) * 24 * 60 
        END) as avg_response_minutes,
        COUNT(CASE WHEN d.status = 'accepted' THEN 1 END) * 100.0 / COUNT(*) as acceptance_rate
      FROM dispatches d
      WHERE d.offered_at >= datetime('now', '-30 days')
    `).first();

    return c.json<ApiResponse>({
      success: true,
      data: {
        zip_code: zipCode,
        availability: {
          total_pros: stats?.total_pros || 0,
          available_pros: stats?.available_pros || 0,
          availability_rate: stats?.total_pros ? 
            ((stats.available_pros / stats.total_pros) * 100).toFixed(1) + '%' : '0%'
        },
        quality: {
          average_rating: stats?.avg_rating ? parseFloat(stats.avg_rating.toFixed(2)) : 0,
          tier_distribution: {
            gold: stats?.gold_pros || 0,
            silver: stats?.silver_pros || 0,
            bronze: stats?.bronze_pros || 0
          }
        },
        performance: {
          avg_response_time_minutes: responseStats?.avg_response_minutes ? 
            parseFloat(responseStats.avg_response_minutes.toFixed(1)) : null,
          acceptance_rate: responseStats?.acceptance_rate ? 
            parseFloat(responseStats.acceptance_rate.toFixed(1)) + '%' : null
        }
      }
    });

  } catch (error) {
    console.error('Availability stats error:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to retrieve availability statistics'
    }, 500);
  }
});

export default availability;