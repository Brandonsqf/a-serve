// High-Performance Pricing Engine with Precomputed Bands
// Target: <300ms response times with edge caching

import { PricingQuote, ServiceItem, AIBookingIntent, EnhancedBindings } from '../types';

interface PricingBand {
  service_item_id: number;
  zip_group: string; // Geographic pricing tier (A, B, C)
  base_diagnostic: number;
  base_service_min: number;
  base_service_max: number;
  surge_zones: {
    [hour: string]: number; // Hour -> multiplier
  };
  urgency_multipliers: {
    standard: number;
    urgent: number;
    emergency: number;
  };
}

interface CachedAvailability {
  zip_code: string;
  service_item_id: number;
  date: string;
  slots: Array<{
    slot_id: string;
    time: string;
    pro_count: number;
    avg_rating: number;
    eta_minutes: number;
  }>;
  last_updated: number;
}

export class FastPricingService {
  constructor(private env: EnhancedBindings) {}

  // Main quote generation with <300ms target
  async getInstantQuote(
    serviceItemId: number,
    zipCode: string,
    urgency: 'standard' | 'urgent' | 'emergency' = 'standard',
    datetime?: Date
  ): Promise<PricingQuote | null> {
    const startTime = Date.now();

    try {
      // Step 1: Get precomputed pricing band (50ms target)
      const band = await this.getPricingBand(serviceItemId, zipCode);
      if (!band) return null;

      // Step 2: Calculate dynamic pricing (30ms target)
      const quote = this.calculateQuoteFromBand(band, urgency, datetime);
      
      // Step 3: Log performance
      const duration = Date.now() - startTime;
      console.log(`Quote generated in ${duration}ms for service ${serviceItemId} in ${zipCode}`);
      
      return quote;

    } catch (error) {
      console.error('Fast pricing error:', error);
      return null;
    }
  }

  // Get pricing band with KV cache fallback to DB
  private async getPricingBand(serviceItemId: number, zipCode: string): Promise<PricingBand | null> {
    const zipGroup = this.getZipGroup(zipCode);
    const cacheKey = `pricing_band:${serviceItemId}:${zipGroup}`;

    try {
      // Try KV cache first (edge-cached)
      const cached = await this.env.KV?.get(cacheKey);
      if (cached) {
        return JSON.parse(cached) as PricingBand;
      }

      // Cache miss - compute from DB and cache
      const band = await this.computePricingBand(serviceItemId, zipGroup);
      if (band && this.env.KV) {
        // Cache for 1 hour
        await this.env.KV.put(cacheKey, JSON.stringify(band), { expirationTtl: 3600 });
      }

      return band;

    } catch (error) {
      console.error('Pricing band lookup error:', error);
      return null;
    }
  }

  // Compute pricing band from database
  private async computePricingBand(serviceItemId: number, zipGroup: string): Promise<PricingBand | null> {
    try {
      const serviceItem = await this.env.DB.prepare(`
        SELECT si.*, sc.name as category_name
        FROM service_items si
        JOIN service_categories sc ON si.category_id = sc.id
        WHERE si.id = ? AND si.is_active = 1
      `).bind(serviceItemId).first<ServiceItem>();

      if (!serviceItem) return null;

      // Geographic multipliers for different zip groups
      const geoMultipliers = { A: 1.0, B: 1.1, C: 1.2 }; // A=urban, B=suburban, C=rural
      const multiplier = geoMultipliers[zipGroup as keyof typeof geoMultipliers] || 1.0;

      return {
        service_item_id: serviceItemId,
        zip_group: zipGroup,
        base_diagnostic: Math.round(serviceItem.diagnostic_fee * multiplier),
        base_service_min: Math.round((serviceItem.price_min || 0) * multiplier),
        base_service_max: Math.round((serviceItem.price_max || serviceItem.price_min * 3) * multiplier),
        surge_zones: this.getDefaultSurgeZones(),
        urgency_multipliers: {
          standard: 1.0,
          urgent: 1.35,
          emergency: 1.75
        }
      };

    } catch (error) {
      console.error('Pricing band computation error:', error);
      return null;
    }
  }

  // Calculate final quote from precomputed band
  private calculateQuoteFromBand(
    band: PricingBand,
    urgency: 'standard' | 'urgent' | 'emergency',
    datetime?: Date
  ): PricingQuote {
    const now = datetime || new Date();
    const hour = now.getHours();
    
    // Get surge multiplier for current time
    const surgeMultiplier = band.surge_zones[hour.toString()] || 1.0;
    
    // Get urgency multiplier
    const urgencyMultiplier = band.urgency_multipliers[urgency];
    
    // Calculate final pricing
    const totalMultiplier = surgeMultiplier * urgencyMultiplier;
    
    const diagnosticFee = Math.round(band.base_diagnostic * totalMultiplier);
    const serviceMin = Math.round(band.base_service_min * totalMultiplier);
    const serviceMax = Math.round(band.base_service_max * totalMultiplier);

    return {
      service_item_id: band.service_item_id,
      diagnostic_fee: diagnosticFee,
      service_min: serviceMin,
      service_max: serviceMax,
      estimated_duration: 120, // Default 2 hours
      urgency_multiplier: urgencyMultiplier,
      surge_multiplier: surgeMultiplier,
      total_min: diagnosticFee + serviceMin,
      total_max: diagnosticFee + serviceMax,
      currency: 'USD'
    };
  }

  // Geographic zip code grouping (simplified)
  private getZipGroup(zipCode: string): string {
    if (!zipCode) return 'B';
    
    // Major metropolitan areas (A - highest demand/pricing)
    const tierA = ['10001', '10002', '10003', '90210', '90211', '94102', '94103'];
    
    // Urban areas (B - medium pricing)
    const tierB = zipCode.match(/^(100|101|102|900|901|940|941|780|781)/);
    
    if (tierA.includes(zipCode)) return 'A';
    if (tierB) return 'B';
    return 'C'; // Rural/suburban (lower pricing)
  }

  // Default surge zones by hour
  private getDefaultSurgeZones(): { [hour: string]: number } {
    const zones: { [hour: string]: number } = {};
    
    // Standard hours (8 AM - 6 PM)
    for (let h = 8; h <= 18; h++) {
      zones[h.toString()] = 1.0;
    }
    
    // Evening surge (6 PM - 10 PM)
    for (let h = 19; h <= 22; h++) {
      zones[h.toString()] = 1.25;
    }
    
    // Night/emergency hours (10 PM - 8 AM)
    for (let h = 23; h <= 24; h++) {
      zones[h.toString()] = 1.5;
    }
    for (let h = 0; h <= 7; h++) {
      zones[h.toString()] = 1.5;
    }
    
    return zones;
  }

  // Batch quote generation for multiple services (for autocomplete)
  async getBatchQuotes(
    serviceIds: number[],
    zipCode: string,
    urgency: 'standard' | 'urgent' | 'emergency' = 'standard'
  ): Promise<PricingQuote[]> {
    const promises = serviceIds.map(id => this.getInstantQuote(id, zipCode, urgency));
    const results = await Promise.all(promises);
    return results.filter(quote => quote !== null) as PricingQuote[];
  }

  // Get cached availability slots with fallback
  async getFastAvailability(
    serviceItemId: number,
    zipCode: string,
    urgency: 'standard' | 'urgent' | 'emergency' = 'standard'
  ): Promise<any[]> {
    const cacheKey = `availability:${serviceItemId}:${zipCode}:${new Date().toISOString().split('T')[0]}`;
    
    try {
      // Try KV cache first
      const cached = await this.env.KV?.get(cacheKey);
      if (cached) {
        const data: CachedAvailability = JSON.parse(cached);
        // Check if cache is fresh (< 5 minutes old)
        if (Date.now() - data.last_updated < 300000) {
          return this.formatAvailabilitySlots(data.slots, urgency);
        }
      }

      // Cache miss or stale - generate new slots
      const slots = await this.generateAvailabilitySlots(serviceItemId, zipCode, urgency);
      
      // Cache for 5 minutes
      if (this.env.KV && slots.length > 0) {
        const cacheData: CachedAvailability = {
          zip_code: zipCode,
          service_item_id: serviceItemId,
          date: new Date().toISOString().split('T')[0],
          slots: slots,
          last_updated: Date.now()
        };
        await this.env.KV.put(cacheKey, JSON.stringify(cacheData), { expirationTtl: 300 });
      }
      
      return this.formatAvailabilitySlots(slots, urgency);

    } catch (error) {
      console.error('Fast availability error:', error);
      return [];
    }
  }

  // Generate availability slots (simplified for performance)
  private async generateAvailabilitySlots(
    serviceItemId: number,
    zipCode: string,
    urgency: 'standard' | 'urgent' | 'emergency'
  ): Promise<any[]> {
    // Simplified slot generation - in production this would be more sophisticated
    const slots = [];
    const now = new Date();
    
    // Generate slots for today and tomorrow
    for (let dayOffset = 0; dayOffset <= 1; dayOffset++) {
      const targetDate = new Date(now);
      targetDate.setDate(now.getDate() + dayOffset);
      
      // Generate time slots based on urgency
      const timeSlots = urgency === 'emergency' ? 
        ['ASAP', '30 min', '1 hour'] :
        urgency === 'urgent' ?
        ['2 hours', '4 hours', '6 hours'] :
        ['Today 2-4 PM', 'Today 4-6 PM', 'Tomorrow 9-11 AM'];
      
      timeSlots.forEach((time, index) => {
        slots.push({
          slot_id: `fast_${serviceItemId}_${dayOffset}_${index}`,
          time: time,
          pro_count: Math.floor(Math.random() * 5) + 1, // Simulate available pros
          avg_rating: 4.5 + Math.random() * 0.5, // Simulate ratings
          eta_minutes: urgency === 'emergency' ? 30 + index * 15 : 60 + index * 30
        });
      });
    }
    
    return slots.slice(0, 3); // Return top 3 slots
  }

  // Format slots for frontend consumption
  private formatAvailabilitySlots(slots: any[], urgency: string): any[] {
    return slots.map(slot => ({
      ...slot,
      urgency_badge: urgency.charAt(0).toUpperCase() + urgency.slice(1),
      estimated_cost: slot.pro_count > 2 ? 'Standard Rate' : 'Premium Rate'
    }));
  }

  // Performance monitoring
  async trackQuotePerformance(serviceItemId: number, zipCode: string, duration: number): Promise<void> {
    try {
      // Log to KV for analytics
      const metricKey = `quote_perf:${new Date().toISOString().split('T')[0]}`;
      const existingData = await this.env.KV?.get(metricKey);
      
      const metrics = existingData ? JSON.parse(existingData) : { quotes: [], avg_duration: 0 };
      metrics.quotes.push({ service_id: serviceItemId, zip: zipCode, duration, timestamp: Date.now() });
      
      // Keep only last 1000 quotes per day
      if (metrics.quotes.length > 1000) {
        metrics.quotes = metrics.quotes.slice(-1000);
      }
      
      // Calculate rolling average
      metrics.avg_duration = metrics.quotes.reduce((sum: number, q: any) => sum + q.duration, 0) / metrics.quotes.length;
      
      await this.env.KV?.put(metricKey, JSON.stringify(metrics), { expirationTtl: 86400 });
      
      // Alert if performance degrades
      if (duration > 1000) {
        console.warn(`Slow quote generation: ${duration}ms for service ${serviceItemId} in ${zipCode}`);
      }

    } catch (error) {
      console.error('Performance tracking error:', error);
    }
  }
}