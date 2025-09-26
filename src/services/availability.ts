import { AvailabilitySlot, ProProfile, EnhancedBindings } from '../types';

export class AvailabilityService {
  constructor(private env: EnhancedBindings) {}

  async findAvailableSlots(
    serviceItemId: number,
    zipCode: string,
    urgency: 'standard' | 'urgent' | 'emergency' = 'standard',
    preferredDate?: string
  ): Promise<AvailabilitySlot[]> {
    try {
      // Find pros who offer this service in the area
      const availablePros = await this.getAvailablePros(serviceItemId, zipCode);
      
      if (availablePros.length === 0) {
        return [];
      }

      const slots: AvailabilitySlot[] = [];
      const targetDate = preferredDate ? new Date(preferredDate) : new Date();
      
      // Generate slots for next 7 days
      for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
        const checkDate = new Date(targetDate);
        checkDate.setDate(targetDate.getDate() + dayOffset);
        
        const daySlots = await this.getSlotsForDate(checkDate, availablePros, urgency);
        slots.push(...daySlots);
        
        // For urgent/emergency, prioritize today and tomorrow
        if (urgency !== 'standard' && dayOffset === 1 && slots.length > 0) {
          break;
        }
      }

      // Sort by earliest first and return top 3
      return slots
        .sort((a, b) => new Date(a.date + ' ' + a.start_time).getTime() - new Date(b.date + ' ' + b.start_time).getTime())
        .slice(0, 3);

    } catch (error) {
      console.error('Availability search error:', error);
      return [];
    }
  }

  private async getAvailablePros(serviceItemId: number, zipCode: string): Promise<ProProfile[]> {
    try {
      // Find pros who offer this service and are available
      const pros = await this.env.DB.prepare(`
        SELECT DISTINCT pp.* FROM pro_profiles pp
        JOIN pro_services ps ON pp.id = ps.pro_id
        WHERE ps.service_item_id = ? 
          AND ps.is_available = 1
          AND pp.is_active = 1 
          AND pp.is_available = 1
        ORDER BY pp.tier DESC, pp.rating_average DESC
      `).bind(serviceItemId).all<ProProfile>();

      // TODO: Add geographic filtering by service radius and ZIP code distance
      // For now, return all pros (in a real app, you'd calculate distance)
      
      return pros.results || [];

    } catch (error) {
      console.error('Pro lookup error:', error);
      return [];
    }
  }

  private async getSlotsForDate(
    date: Date, 
    pros: ProProfile[], 
    urgency: string
  ): Promise<AvailabilitySlot[]> {
    const slots: AvailabilitySlot[] = [];
    const dayOfWeek = date.getDay(); // 0 = Sunday
    const dateStr = date.toISOString().split('T')[0];
    
    for (const pro of pros) {
      // Get pro's availability for this day of week
      const availability = await this.env.DB.prepare(`
        SELECT * FROM pro_availability 
        WHERE pro_id = ? AND day_of_week = ? AND is_available = 1
      `).bind(pro.id, dayOfWeek).first();

      if (!availability) continue;

      // Check for time off on this specific date
      const timeOff = await this.env.DB.prepare(`
        SELECT * FROM pro_time_off 
        WHERE pro_id = ? 
          AND DATE(start_datetime) <= ? 
          AND DATE(end_datetime) >= ?
      `).bind(pro.id, dateStr, dateStr).first();

      if (timeOff) continue;

      // Check for existing bookings
      const existingBookings = await this.env.DB.prepare(`
        SELECT b.*, d.pro_id FROM bookings b
        JOIN dispatches d ON b.id = d.booking_id
        WHERE d.pro_id = ? 
          AND DATE(b.scheduled_datetime) = ?
          AND b.status IN ('scheduled', 'dispatched', 'in_progress')
      `).bind(pro.id, dateStr).all();

      // Generate 2-hour time slots
      const slots2Hour = this.generateTimeSlots(
        availability.start_time, 
        availability.end_time, 
        120, // 2 hours
        existingBookings.results || []
      );

      slots2Hour.forEach(slot => {
        slots.push({
          slot_id: `${pro.id}_${dateStr}_${slot.start}`,
          date: dateStr,
          start_time: slot.start,
          end_time: slot.end,
          pro_id: pro.id,
          pro_name: `${pro.first_name} ${pro.last_name}`,
          pro_rating: pro.rating_average,
          eta_minutes: this.calculateETA(pro, urgency)
        });
      });
    }

    return slots;
  }

  private generateTimeSlots(
    startTime: string, 
    endTime: string, 
    durationMinutes: number,
    existingBookings: any[]
  ): { start: string; end: string }[] {
    const slots: { start: string; end: string }[] = [];
    
    const [startHour, startMin] = startTime.split(':').map(Number);
    const [endHour, endMin] = endTime.split(':').map(Number);
    
    let current = startHour * 60 + startMin; // Convert to minutes
    const end = endHour * 60 + endMin;
    
    while (current + durationMinutes <= end) {
      const startMinutes = current;
      const endMinutes = current + durationMinutes;
      
      const startTimeStr = this.minutesToTimeString(startMinutes);
      const endTimeStr = this.minutesToTimeString(endMinutes);
      
      // Check if slot conflicts with existing bookings
      const hasConflict = existingBookings.some(booking => {
        if (!booking.scheduled_datetime) return false;
        
        const bookingTime = new Date(booking.scheduled_datetime);
        const bookingStart = bookingTime.getHours() * 60 + bookingTime.getMinutes();
        const bookingEnd = bookingStart + (booking.estimated_duration_minutes || 120);
        
        return (startMinutes < bookingEnd && endMinutes > bookingStart);
      });
      
      if (!hasConflict) {
        slots.push({
          start: startTimeStr,
          end: endTimeStr
        });
      }
      
      current += durationMinutes;
    }
    
    return slots;
  }

  private minutesToTimeString(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
  }

  private calculateETA(pro: ProProfile, urgency: string): number {
    // Base ETA calculation (simplified)
    let baseETA = 60; // 1 hour default
    
    switch (urgency) {
      case 'emergency':
        baseETA = 30; // 30 minutes for emergency
        break;
      case 'urgent':
        baseETA = 45; // 45 minutes for urgent
        break;
    }
    
    // Adjust based on pro tier (gold pros are typically faster)
    switch (pro.tier) {
      case 'gold':
        baseETA = Math.round(baseETA * 0.8);
        break;
      case 'silver':
        baseETA = Math.round(baseETA * 0.9);
        break;
    }
    
    return baseETA;
  }

  async bookTimeSlot(slotId: string, bookingId: number): Promise<boolean> {
    try {
      // Parse slot ID to get pro and time info
      const [proId, date, time] = slotId.split('_');
      
      // Create scheduled datetime
      const scheduledDatetime = `${date} ${time}:00`;
      
      // Update booking with scheduled time
      await this.env.DB.prepare(`
        UPDATE bookings 
        SET scheduled_datetime = ?, 
            status = 'scheduled',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(scheduledDatetime, bookingId).run();
      
      return true;

    } catch (error) {
      console.error('Slot booking error:', error);
      return false;
    }
  }

  async getProCurrentAvailability(proId: number): Promise<boolean> {
    try {
      const pro = await this.env.DB.prepare(`
        SELECT is_available FROM pro_profiles WHERE id = ?
      `).bind(proId).first<{ is_available: boolean }>();
      
      return pro?.is_available || false;

    } catch (error) {
      console.error('Pro availability check error:', error);
      return false;
    }
  }

  async updateProAvailability(proId: number, isAvailable: boolean): Promise<void> {
    try {
      await this.env.DB.prepare(`
        UPDATE pro_profiles 
        SET is_available = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(isAvailable, proId).run();

    } catch (error) {
      console.error('Pro availability update error:', error);
    }
  }
}