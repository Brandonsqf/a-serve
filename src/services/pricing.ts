import { PricingQuote, ServiceItem, AIBookingIntent, EnhancedBindings } from '../types';

export class PricingService {
  constructor(private env: EnhancedBindings) {}

  async generateQuote(
    serviceItemId: number, 
    urgency: 'standard' | 'urgent' | 'emergency' = 'standard',
    zipCode?: string
  ): Promise<PricingQuote | null> {
    try {
      // Get service item details
      const serviceItem = await this.env.DB.prepare(`
        SELECT si.*, sc.name as category_name, sc.display_name as category_display
        FROM service_items si
        JOIN service_categories sc ON si.category_id = sc.id
        WHERE si.id = ? AND si.is_active = 1
      `).bind(serviceItemId).first<ServiceItem & { category_name: string }>();

      if (!serviceItem) {
        return null;
      }

      // Calculate urgency multiplier
      const urgencyMultiplier = this.getUrgencyMultiplier(urgency);
      
      // Get base pricing
      const baseDiagnosticFee = serviceItem.diagnostic_fee;
      const baseServiceMin = serviceItem.price_min || 0;
      const baseServiceMax = serviceItem.price_max || baseServiceMin * 3;

      // Apply urgency multiplier
      const diagnosticFee = Math.round(baseDiagnosticFee * urgencyMultiplier);
      const serviceMin = Math.round(baseServiceMin * urgencyMultiplier);
      const serviceMax = Math.round(baseServiceMax * urgencyMultiplier);

      // Calculate totals (diagnostic fee + service)
      const totalMin = diagnosticFee + serviceMin;
      const totalMax = diagnosticFee + serviceMax;

      // Geographic pricing adjustments (future enhancement)
      // const locationMultiplier = await this.getLocationMultiplier(zipCode);

      return {
        service_item_id: serviceItemId,
        diagnostic_fee: diagnosticFee,
        service_min: serviceMin,
        service_max: serviceMax,
        estimated_duration: serviceItem.estimated_duration_minutes || 60,
        urgency_multiplier: urgencyMultiplier,
        total_min: totalMin,
        total_max: totalMax,
        currency: 'USD'
      };

    } catch (error) {
      console.error('Pricing calculation error:', error);
      return null;
    }
  }

  async getQuoteForIntent(intent: AIBookingIntent): Promise<PricingQuote | null> {
    try {
      // Find matching service based on AI intent
      const serviceItem = await this.findServiceByIntent(intent);
      
      if (!serviceItem) {
        return null;
      }

      return this.generateQuote(
        serviceItem.id,
        intent.urgency || 'standard',
        intent.zip_code
      );

    } catch (error) {
      console.error('Intent-based pricing error:', error);
      return null;
    }
  }

  private async findServiceByIntent(intent: AIBookingIntent): Promise<ServiceItem | null> {
    try {
      let query = `
        SELECT si.* FROM service_items si
        JOIN service_categories sc ON si.category_id = sc.id
        WHERE si.is_active = 1
      `;
      const bindings: any[] = [];

      // Filter by trade category
      if (intent.trade) {
        query += ` AND sc.name = ?`;
        bindings.push(intent.trade);
      }

      // Simple text matching for service type
      if (intent.service_type) {
        query += ` AND (si.name LIKE ? OR si.display_name LIKE ? OR si.description LIKE ?)`;
        const searchTerm = `%${intent.service_type}%`;
        bindings.push(searchTerm, searchTerm, searchTerm);
      }

      query += ` ORDER BY sc.sort_order ASC, si.sort_order ASC LIMIT 1`;

      const result = await this.env.DB.prepare(query).bind(...bindings).first<ServiceItem>();
      return result || null;

    } catch (error) {
      console.error('Service matching error:', error);
      return null;
    }
  }

  private getUrgencyMultiplier(urgency: string): number {
    switch (urgency) {
      case 'emergency':
        return 1.75; // 75% surcharge for emergency calls
      case 'urgent':
        return 1.35; // 35% surcharge for urgent calls
      default:
        return 1.0;
    }
  }

  async calculatePlatformFee(serviceTotal: number, proTier: 'bronze' | 'silver' | 'gold' = 'bronze'): Promise<number> {
    const baseFeeRate = 0.085; // 8.5% base rate - more competitive than 12.5%
    
    const tierMultipliers = {
      bronze: 1.0,    // Full fee
      silver: 0.88,   // 12% discount (7.5% effective)
      gold: 0.76      // 24% discount (6.5% effective)
    };

    const adjustedRate = baseFeeRate * tierMultipliers[proTier];
    return Math.round(serviceTotal * adjustedRate);
  }

  async calculateWarrantyFee(serviceTotal: number): Promise<number> {
    const warrantyRate = 0.015; // 1.5% warranty fund - better coverage
    return Math.round(serviceTotal * warrantyRate);
  }

  async getSurgePricing(zipCode: string, datetime: Date): Promise<number> {
    // Check for after-hours or high-demand periods
    const hour = datetime.getHours();
    const isAfterHours = hour < 8 || hour > 18;
    const isWeekend = datetime.getDay() === 0 || datetime.getDay() === 6;

    // Future enhancement: check demand by zip code from bookings table
    let surgeMultiplier = 1.0;

    if (isAfterHours) {
      surgeMultiplier += 0.35; // 35% after-hours surcharge
    }

    if (isWeekend) {
      surgeMultiplier += 0.20; // 20% weekend surcharge
    }

    return surgeMultiplier;
  }

  async getProEarnings(grossAmount: number, proTier: 'bronze' | 'silver' | 'gold'): Promise<{
    gross_amount: number;
    platform_fee: number;
    warranty_fee: number;
    net_amount: number;
  }> {
    const platformFee = await this.calculatePlatformFee(grossAmount, proTier);
    const warrantyFee = await this.calculateWarrantyFee(grossAmount);
    const netAmount = grossAmount - platformFee - warrantyFee;

    return {
      gross_amount: grossAmount,
      platform_fee: platformFee,
      warranty_fee: warrantyFee,
      net_amount: Math.max(0, netAmount)
    };
  }
}