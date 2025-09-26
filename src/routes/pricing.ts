import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { EnhancedBindings, PricingQuote, ApiResponse } from '../types';
import { PricingService } from '../services/pricing';
import { findServiceItemById } from '../utils/database';

const pricing = new Hono<{ Bindings: EnhancedBindings }>();

// Validation schemas
const quoteRequestSchema = z.object({
  service_item_id: z.number().positive('Service item ID is required'),
  urgency: z.enum(['standard', 'urgent', 'emergency']).optional().default('standard'),
  zip_code: z.string().optional(),
  scheduled_date: z.string().optional() // For surge pricing
});

const intentQuoteSchema = z.object({
  trade: z.enum(['plumbing', 'electrical', 'hvac', 'handyman']).optional(),
  service_type: z.string().optional(),
  urgency: z.enum(['standard', 'urgent', 'emergency']).optional().default('standard'),
  zip_code: z.string().optional()
});

// POST /pricing/quote - Get pricing quote for specific service
pricing.post('/quote', zValidator('json', quoteRequestSchema), async (c) => {
  try {
    const { service_item_id, urgency, zip_code, scheduled_date } = c.req.valid('json');
    
    const pricingService = new PricingService(c.env);
    
    // Verify service item exists
    const serviceItem = await findServiceItemById(c.env.DB, service_item_id);
    if (!serviceItem) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Service item not found'
      }, 404);
    }

    // Generate quote
    const quote = await pricingService.generateQuote(service_item_id, urgency, zip_code);
    
    if (!quote) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Unable to generate pricing quote'
      }, 500);
    }

    // Calculate surge pricing if scheduled date provided
    let surgeMultiplier = 1.0;
    if (scheduled_date && zip_code) {
      const scheduledDateTime = new Date(scheduled_date);
      surgeMultiplier = await pricingService.getSurgePricing(zip_code, scheduledDateTime);
      
      if (surgeMultiplier > 1.0) {
        quote.diagnostic_fee = Math.round(quote.diagnostic_fee * surgeMultiplier);
        quote.service_min = Math.round(quote.service_min * surgeMultiplier);
        quote.service_max = Math.round(quote.service_max * surgeMultiplier);
        quote.total_min = Math.round(quote.total_min * surgeMultiplier);
        quote.total_max = Math.round(quote.total_max * surgeMultiplier);
      }
    }

    return c.json<ApiResponse<PricingQuote & { surge_multiplier?: number }>>({
      success: true,
      data: {
        ...quote,
        surge_multiplier: surgeMultiplier > 1.0 ? surgeMultiplier : undefined
      }
    });

  } catch (error) {
    console.error('Pricing quote error:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to generate pricing quote'
    }, 500);
  }
});

// POST /pricing/intent-quote - Get pricing quote from AI intent
pricing.post('/intent-quote', zValidator('json', intentQuoteSchema), async (c) => {
  try {
    const intent = c.req.valid('json');
    
    const pricingService = new PricingService(c.env);
    const quote = await pricingService.getQuoteForIntent(intent);
    
    if (!quote) {
      return c.json<ApiResponse>({
        success: false,
        error: 'No matching service found for the specified requirements'
      }, 404);
    }

    return c.json<ApiResponse<PricingQuote>>({
      success: true,
      data: quote
    });

  } catch (error) {
    console.error('Intent-based pricing error:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to generate pricing quote from intent'
    }, 500);
  }
});

// GET /pricing/fee-structure - Get platform fee structure
pricing.get('/fee-structure', async (c) => {
  try {
    const feeStructure = {
      platform_fees: {
        bronze: { rate: 0.125, description: 'Standard rate for new pros' },
        silver: { rate: 0.1125, description: '10% discount for experienced pros' },
        gold: { rate: 0.10, description: '20% discount for top-rated pros' }
      },
      warranty_fee: {
        rate: 0.01,
        description: 'Warranty fund contribution (1% of service total)'
      },
      urgency_multipliers: {
        standard: 1.0,
        urgent: 1.25,
        emergency: 1.5
      },
      surge_pricing: {
        after_hours: 1.25,
        weekends: 1.15,
        holidays: 1.4
      }
    };

    return c.json<ApiResponse>({
      success: true,
      data: feeStructure
    });

  } catch (error) {
    console.error('Fee structure error:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to retrieve fee structure'
    }, 500);
  }
});

// POST /pricing/pro-earnings - Calculate pro earnings breakdown
pricing.post('/pro-earnings', 
  zValidator('json', z.object({
    gross_amount: z.number().positive('Gross amount is required'),
    pro_tier: z.enum(['bronze', 'silver', 'gold']).optional().default('bronze')
  })),
  async (c) => {
    try {
      const { gross_amount, pro_tier } = c.req.valid('json');
      
      const pricingService = new PricingService(c.env);
      const earnings = await pricingService.getProEarnings(gross_amount, pro_tier);
      
      return c.json<ApiResponse>({
        success: true,
        data: {
          ...earnings,
          breakdown: {
            gross_amount: earnings.gross_amount,
            platform_fee: earnings.platform_fee,
            warranty_fee: earnings.warranty_fee,
            net_earnings: earnings.net_amount,
            fee_percentage: ((earnings.platform_fee + earnings.warranty_fee) / earnings.gross_amount * 100).toFixed(1) + '%'
          }
        }
      });

    } catch (error) {
      console.error('Pro earnings calculation error:', error);
      return c.json<ApiResponse>({
        success: false,
        error: 'Failed to calculate pro earnings'
      }, 500);
    }
  }
);

// GET /pricing/surge/:zipCode - Check current surge pricing for area
pricing.get('/surge/:zipCode', async (c) => {
  try {
    const zipCode = c.req.param('zipCode');
    const checkDate = new Date();
    
    const pricingService = new PricingService(c.env);
    const surgeMultiplier = await pricingService.getSurgePricing(zipCode, checkDate);
    
    return c.json<ApiResponse>({
      success: true,
      data: {
        zip_code: zipCode,
        current_surge: surgeMultiplier,
        is_surge_active: surgeMultiplier > 1.0,
        factors: {
          is_after_hours: checkDate.getHours() < 8 || checkDate.getHours() > 18,
          is_weekend: checkDate.getDay() === 0 || checkDate.getDay() === 6,
          timestamp: checkDate.toISOString()
        }
      }
    });

  } catch (error) {
    console.error('Surge pricing check error:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to check surge pricing'
    }, 500);
  }
});

export default pricing;