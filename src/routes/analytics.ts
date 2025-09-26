// Performance Analytics and Monitoring Routes

import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { EnhancedBindings } from '../types';

const analytics = new Hono<{ Bindings: EnhancedBindings }>();

// Performance metrics schema
const performanceMetricSchema = z.object({
  event_type: z.enum(['quote_generation', 'slot_booking', 'payment_processing', 'booking_complete']),
  duration_ms: z.number().positive(),
  metadata: z.object({
    service_id: z.number().optional(),
    zip_code: z.string().optional(),
    urgency: z.string().optional(),
    payment_method: z.string().optional(),
    user_agent: z.string().optional(),
    step: z.number().optional()
  }).optional(),
  success: z.boolean().default(true),
  timestamp: z.string().optional()
});

// Track performance metrics
analytics.post('/track', zValidator('json', performanceMetricSchema), async (c) => {
  try {
    const metric = c.req.valid('json');
    const timestamp = metric.timestamp || new Date().toISOString();
    
    // Store in KV for real-time analytics
    const metricKey = `perf:${metric.event_type}:${Date.now()}`;
    const metricData = {
      ...metric,
      timestamp,
      ip: c.req.header('cf-connecting-ip') || 'unknown',
      country: c.req.header('cf-ipcountry') || 'unknown'
    };
    
    await c.env.KV.put(metricKey, JSON.stringify(metricData), { expirationTtl: 86400 * 7 }); // 7 days
    
    // Also store aggregated stats
    await updateAggregatedStats(c.env, metric);
    
    return c.json({ success: true });

  } catch (error) {
    console.error('Analytics tracking error:', error);
    return c.json({ success: false, error: 'Unable to track metric' }, 500);
  }
});

// Get performance dashboard
analytics.get('/dashboard', async (c) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const statsKey = `stats:${today}`;
    
    const statsData = await c.env.KV.get(statsKey);
    const stats = statsData ? JSON.parse(statsData) : getDefaultStats();
    
    return c.json({
      success: true,
      data: {
        performance: {
          avg_quote_time: stats.quote_generation?.avg_duration || 0,
          avg_booking_time: stats.booking_complete?.avg_duration || 0,
          success_rate: calculateSuccessRate(stats),
          total_bookings: stats.booking_complete?.count || 0
        },
        targets: {
          quote_time_target: 1500, // 1.5s target
          booking_time_target: 3000, // 3s total target
          success_rate_target: 95 // 95% success rate target
        },
        alerts: generatePerformanceAlerts(stats)
      }
    });

  } catch (error) {
    console.error('Dashboard error:', error);
    return c.json({ success: false, error: 'Unable to load dashboard' }, 500);
  }
});

// Get real-time performance metrics
analytics.get('/realtime/:hours?', async (c) => {
  try {
    const hours = parseInt(c.req.param('hours') || '1');
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);
    
    // Query recent metrics from KV
    const metrics = await getRecentMetrics(c.env, since);
    
    return c.json({
      success: true,
      data: {
        timeframe: `Last ${hours} hour(s)`,
        metrics: processRealTimeMetrics(metrics),
        charts: {
          quote_times: generateQuoteTimeChart(metrics),
          booking_funnel: generateBookingFunnel(metrics),
          error_rates: generateErrorRateChart(metrics)
        }
      }
    });

  } catch (error) {
    console.error('Real-time metrics error:', error);
    return c.json({ success: false, error: 'Unable to load real-time data' }, 500);
  }
});

// Performance optimization suggestions
analytics.get('/optimize', async (c) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const statsData = await c.env.KV.get(`stats:${today}`);
    const stats = statsData ? JSON.parse(statsData) : getDefaultStats();
    
    const suggestions = generateOptimizationSuggestions(stats);
    
    return c.json({
      success: true,
      data: {
        suggestions,
        current_performance: {
          quote_generation: stats.quote_generation?.avg_duration || 0,
          slot_booking: stats.slot_booking?.avg_duration || 0,
          payment_processing: stats.payment_processing?.avg_duration || 0,
          total_flow: (stats.booking_complete?.avg_duration || 0)
        }
      }
    });

  } catch (error) {
    console.error('Optimization suggestions error:', error);
    return c.json({ success: false, error: 'Unable to generate suggestions' }, 500);
  }
});

// Helper functions

async function updateAggregatedStats(env: EnhancedBindings, metric: any) {
  const today = new Date().toISOString().split('T')[0];
  const statsKey = `stats:${today}`;
  
  const existingData = await env.KV.get(statsKey);
  const stats = existingData ? JSON.parse(existingData) : getDefaultStats();
  
  // Update stats for this event type
  if (!stats[metric.event_type]) {
    stats[metric.event_type] = { count: 0, total_duration: 0, avg_duration: 0, successes: 0 };
  }
  
  const eventStats = stats[metric.event_type];
  eventStats.count++;
  eventStats.total_duration += metric.duration_ms;
  eventStats.avg_duration = eventStats.total_duration / eventStats.count;
  
  if (metric.success) {
    eventStats.successes++;
  }
  
  // Store updated stats
  await env.KV.put(statsKey, JSON.stringify(stats), { expirationTtl: 86400 * 30 }); // 30 days
}

function getDefaultStats() {
  return {
    quote_generation: { count: 0, total_duration: 0, avg_duration: 0, successes: 0 },
    slot_booking: { count: 0, total_duration: 0, avg_duration: 0, successes: 0 },
    payment_processing: { count: 0, total_duration: 0, avg_duration: 0, successes: 0 },
    booking_complete: { count: 0, total_duration: 0, avg_duration: 0, successes: 0 }
  };
}

function calculateSuccessRate(stats: any): number {
  const totalEvents = Object.values(stats).reduce((sum: number, stat: any) => sum + (stat.count || 0), 0);
  const totalSuccesses = Object.values(stats).reduce((sum: number, stat: any) => sum + (stat.successes || 0), 0);
  
  return totalEvents > 0 ? Math.round((totalSuccesses / totalEvents) * 100) : 100;
}

function generatePerformanceAlerts(stats: any): string[] {
  const alerts: string[] = [];
  
  if (stats.quote_generation?.avg_duration > 1500) {
    alerts.push(`Quote generation slower than target: ${stats.quote_generation.avg_duration}ms > 1500ms`);
  }
  
  if (stats.booking_complete?.avg_duration > 3000) {
    alerts.push(`Total booking time slower than target: ${stats.booking_complete.avg_duration}ms > 3000ms`);
  }
  
  const successRate = calculateSuccessRate(stats);
  if (successRate < 95) {
    alerts.push(`Success rate below target: ${successRate}% < 95%`);
  }
  
  return alerts;
}

async function getRecentMetrics(env: EnhancedBindings, since: Date): Promise<any[]> {
  // In a real implementation, you'd query KV with a prefix scan
  // For demo, return mock recent metrics
  return [
    { event_type: 'quote_generation', duration_ms: 850, success: true, timestamp: new Date().toISOString() },
    { event_type: 'slot_booking', duration_ms: 420, success: true, timestamp: new Date().toISOString() },
    { event_type: 'payment_processing', duration_ms: 1200, success: true, timestamp: new Date().toISOString() }
  ];
}

function processRealTimeMetrics(metrics: any[]): any {
  return {
    total_events: metrics.length,
    avg_quote_time: metrics.filter(m => m.event_type === 'quote_generation')
      .reduce((sum, m) => sum + m.duration_ms, 0) / metrics.filter(m => m.event_type === 'quote_generation').length || 0,
    success_rate: metrics.filter(m => m.success).length / metrics.length * 100 || 100
  };
}

function generateQuoteTimeChart(metrics: any[]): any[] {
  // Generate chart data for quote times over time
  return metrics
    .filter(m => m.event_type === 'quote_generation')
    .map((m, i) => ({ x: i, y: m.duration_ms }));
}

function generateBookingFunnel(metrics: any[]): any {
  const funnel = {
    quote_requests: metrics.filter(m => m.event_type === 'quote_generation').length,
    slot_bookings: metrics.filter(m => m.event_type === 'slot_booking').length,
    payments: metrics.filter(m => m.event_type === 'payment_processing').length,
    completions: metrics.filter(m => m.event_type === 'booking_complete').length
  };
  
  return {
    steps: ['Quote', 'Slot', 'Payment', 'Complete'],
    values: [funnel.quote_requests, funnel.slot_bookings, funnel.payments, funnel.completions]
  };
}

function generateErrorRateChart(metrics: any[]): any[] {
  const errors = metrics.filter(m => !m.success).length;
  const total = metrics.length;
  
  return [
    { label: 'Success', value: total - errors, percentage: ((total - errors) / total * 100) || 100 },
    { label: 'Errors', value: errors, percentage: (errors / total * 100) || 0 }
  ];
}

function generateOptimizationSuggestions(stats: any): string[] {
  const suggestions: string[] = [];
  
  if (stats.quote_generation?.avg_duration > 1200) {
    suggestions.push('Consider implementing more aggressive caching for pricing data');
    suggestions.push('Optimize database queries for service matching');
  }
  
  if (stats.slot_booking?.avg_duration > 800) {
    suggestions.push('Pre-compute availability slots during off-peak hours');
    suggestions.push('Implement Redis-like caching for slot data');
  }
  
  if (stats.payment_processing?.avg_duration > 2000) {
    suggestions.push('Optimize Stripe payment flow');
    suggestions.push('Consider implementing more digital wallet options');
  }
  
  const successRate = calculateSuccessRate(stats);
  if (successRate < 95) {
    suggestions.push('Investigate and fix high error rates');
    suggestions.push('Implement better error handling and retries');
  }
  
  if (suggestions.length === 0) {
    suggestions.push('Performance is meeting targets! Consider A/B testing further optimizations');
  }
  
  return suggestions;
}

export default analytics;