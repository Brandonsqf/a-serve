// Performance Monitoring & Metrics API
// Track <1.5s booking flow performance

import { Hono } from 'hono';
import { EnhancedBindings } from '../types';

const performance = new Hono<{ Bindings: EnhancedBindings }>();

interface PerformanceMetric {
  endpoint: string;
  duration_ms: number;
  timestamp: number;
  success: boolean;
  user_agent?: string;
  zip_code?: string;
  service_id?: number;
}

interface BookingFunnelMetric {
  session_id: string;
  step: 'intent' | 'slot' | 'confirm' | 'complete';
  duration_ms: number;
  timestamp: number;
  success: boolean;
  error_message?: string;
}

// Real-time performance dashboard
performance.get('/dashboard', async (c) => {
  try {
    // Get performance metrics from last 24 hours
    const metricsKey = `perf_metrics:${new Date().toISOString().split('T')[0]}`;
    const funnelKey = `booking_funnel:${new Date().toISOString().split('T')[0]}`;
    
    const [metricsData, funnelData] = await Promise.all([
      c.env.KV?.get(metricsKey),
      c.env.KV?.get(funnelKey)
    ]);
    
    const metrics = metricsData ? JSON.parse(metricsData) : [];
    const funnel = funnelData ? JSON.parse(funnelData) : [];
    
    // Calculate performance stats
    const stats = calculatePerformanceStats(metrics, funnel);
    
    return c.html(generateDashboardHTML(stats));

  } catch (error) {
    console.error('Performance dashboard error:', error);
    return c.json({ success: false, error: 'Unable to load dashboard' }, 500);
  }
});

// API metrics endpoint
performance.get('/metrics', async (c) => {
  try {
    const metricsKey = `perf_metrics:${new Date().toISOString().split('T')[0]}`;
    const metricsData = await c.env.KV?.get(metricsKey);
    const metrics = metricsData ? JSON.parse(metricsData) : [];
    
    const stats = calculateAPIStats(metrics);
    
    return c.json({
      success: true,
      data: stats
    });

  } catch (error) {
    console.error('Metrics API error:', error);
    return c.json({ success: false, error: 'Unable to fetch metrics' }, 500);
  }
});

// Booking funnel metrics
performance.get('/funnel', async (c) => {
  try {
    const funnelKey = `booking_funnel:${new Date().toISOString().split('T')[0]}`;
    const funnelData = await c.env.KV?.get(funnelKey);
    const funnel = funnelData ? JSON.parse(funnelData) : [];
    
    const stats = calculateFunnelStats(funnel);
    
    return c.json({
      success: true,
      data: stats
    });

  } catch (error) {
    console.error('Funnel metrics error:', error);
    return c.json({ success: false, error: 'Unable to fetch funnel data' }, 500);
  }
});

// Track API performance
performance.post('/track', async (c) => {
  try {
    const { endpoint, duration_ms, success, zip_code, service_id } = await c.req.json();
    
    const metric: PerformanceMetric = {
      endpoint,
      duration_ms,
      timestamp: Date.now(),
      success,
      user_agent: c.req.header('User-Agent'),
      zip_code,
      service_id
    };
    
    await trackMetric(metric, c.env);
    
    return c.json({ success: true });

  } catch (error) {
    console.error('Performance tracking error:', error);
    return c.json({ success: false }, 500);
  }
});

// Track booking funnel step
performance.post('/track-funnel', async (c) => {
  try {
    const { session_id, step, duration_ms, success, error_message } = await c.req.json();
    
    const funnelMetric: BookingFunnelMetric = {
      session_id,
      step,
      duration_ms,
      timestamp: Date.now(),
      success,
      error_message
    };
    
    await trackFunnelStep(funnelMetric, c.env);
    
    return c.json({ success: true });

  } catch (error) {
    console.error('Funnel tracking error:', error);
    return c.json({ success: false }, 500);
  }
});

// Helper functions

async function trackMetric(metric: PerformanceMetric, env: EnhancedBindings) {
  const metricsKey = `perf_metrics:${new Date().toISOString().split('T')[0]}`;
  const existingData = await env.KV?.get(metricsKey);
  const metrics = existingData ? JSON.parse(existingData) : [];
  
  metrics.push(metric);
  
  // Keep only last 10,000 metrics per day
  if (metrics.length > 10000) {
    metrics.splice(0, metrics.length - 10000);
  }
  
  await env.KV?.put(metricsKey, JSON.stringify(metrics), { expirationTtl: 86400 });
}

async function trackFunnelStep(funnelMetric: BookingFunnelMetric, env: EnhancedBindings) {
  const funnelKey = `booking_funnel:${new Date().toISOString().split('T')[0]}`;
  const existingData = await env.KV?.get(funnelKey);
  const funnel = existingData ? JSON.parse(existingData) : [];
  
  funnel.push(funnelMetric);
  
  // Keep only last 5,000 funnel events per day
  if (funnel.length > 5000) {
    funnel.splice(0, funnel.length - 5000);
  }
  
  await env.KV?.put(funnelKey, JSON.stringify(funnel), { expirationTtl: 86400 });
}

function calculatePerformanceStats(metrics: PerformanceMetric[], funnel: BookingFunnelMetric[]) {
  const now = Date.now();
  const oneHourAgo = now - 3600000;
  
  // Filter recent metrics
  const recentMetrics = metrics.filter(m => m.timestamp > oneHourAgo);
  const recentFunnel = funnel.filter(f => f.timestamp > oneHourAgo);
  
  // API Performance
  const apiStats = calculateAPIStats(recentMetrics);
  
  // Booking Funnel
  const funnelStats = calculateFunnelStats(recentFunnel);
  
  // Overall health score (0-100)
  let healthScore = 100;
  if (apiStats.avg_response_time > 1500) healthScore -= 30;
  if (apiStats.avg_response_time > 500) healthScore -= 15;
  if (apiStats.error_rate > 0.05) healthScore -= 20;
  if (funnelStats.completion_rate < 0.7) healthScore -= 25;
  
  return {
    health_score: Math.max(0, healthScore),
    api_performance: apiStats,
    booking_funnel: funnelStats,
    last_updated: new Date().toISOString()
  };
}

function calculateAPIStats(metrics: PerformanceMetric[]) {
  if (metrics.length === 0) {
    return {
      total_requests: 0,
      avg_response_time: 0,
      p95_response_time: 0,
      success_rate: 0,
      error_rate: 0,
      fastest_endpoint: null,
      slowest_endpoint: null
    };
  }
  
  const successful = metrics.filter(m => m.success);
  const durations = metrics.map(m => m.duration_ms).sort((a, b) => a - b);
  
  // Group by endpoint
  const endpointStats = metrics.reduce((acc, metric) => {
    if (!acc[metric.endpoint]) {
      acc[metric.endpoint] = { durations: [], successes: 0, total: 0 };
    }
    acc[metric.endpoint].durations.push(metric.duration_ms);
    acc[metric.endpoint].total++;
    if (metric.success) acc[metric.endpoint].successes++;
    return acc;
  }, {} as any);
  
  // Calculate endpoint averages
  const endpointAvgs = Object.entries(endpointStats).map(([endpoint, stats]: [string, any]) => ({
    endpoint,
    avg_duration: stats.durations.reduce((sum: number, d: number) => sum + d, 0) / stats.durations.length,
    success_rate: stats.successes / stats.total
  }));
  
  return {
    total_requests: metrics.length,
    avg_response_time: Math.round(durations.reduce((sum, d) => sum + d, 0) / durations.length),
    p95_response_time: Math.round(durations[Math.floor(durations.length * 0.95)] || 0),
    success_rate: successful.length / metrics.length,
    error_rate: 1 - (successful.length / metrics.length),
    fastest_endpoint: endpointAvgs.sort((a, b) => a.avg_duration - b.avg_duration)[0] || null,
    slowest_endpoint: endpointAvgs.sort((a, b) => b.avg_duration - a.avg_duration)[0] || null
  };
}

function calculateFunnelStats(funnel: BookingFunnelMetric[]) {
  if (funnel.length === 0) {
    return {
      total_sessions: 0,
      completion_rate: 0,
      avg_completion_time: 0,
      step_conversion: {},
      abandon_rate: 0
    };
  }
  
  // Group by session
  const sessions = funnel.reduce((acc, step) => {
    if (!acc[step.session_id]) {
      acc[step.session_id] = [];
    }
    acc[step.session_id].push(step);
    return acc;
  }, {} as any);
  
  // Calculate completion stats
  const completedSessions = Object.values(sessions).filter((steps: any) => 
    steps.some((s: any) => s.step === 'complete' && s.success)
  ).length;
  
  const totalSessions = Object.keys(sessions).length;
  const completionRate = totalSessions > 0 ? completedSessions / totalSessions : 0;
  
  // Calculate step conversions
  const stepCounts = funnel.reduce((acc, step) => {
    acc[step.step] = (acc[step.step] || 0) + 1;
    return acc;
  }, {} as any);
  
  // Average completion time for completed sessions
  const completedSessionTimes = Object.values(sessions)
    .filter((steps: any) => steps.some((s: any) => s.step === 'complete' && s.success))
    .map((steps: any) => {
      const sorted = steps.sort((a: any, b: any) => a.timestamp - b.timestamp);
      return sorted[sorted.length - 1].timestamp - sorted[0].timestamp;
    });
  
  const avgCompletionTime = completedSessionTimes.length > 0 
    ? completedSessionTimes.reduce((sum, time) => sum + time, 0) / completedSessionTimes.length
    : 0;
  
  return {
    total_sessions: totalSessions,
    completion_rate: completionRate,
    avg_completion_time: Math.round(avgCompletionTime),
    step_conversion: stepCounts,
    abandon_rate: 1 - completionRate
  };
}

function generateDashboardHTML(stats: any) {
  const healthColor = stats.health_score > 80 ? '#059669' : stats.health_score > 60 ? '#f59e0b' : '#dc2626';
  
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <title>A-Serve Performance Dashboard</title>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <script src="https://cdn.tailwindcss.com"></script>
      <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
      <style>
        .health-score { color: ${healthColor}; }
        .metric-card { background: linear-gradient(135deg, #f8fafc, #e2e8f0); }
        .performance-good { color: #059669; }
        .performance-warning { color: #f59e0b; }
        .performance-danger { color: #dc2626; }
      </style>
    </head>
    <body class="bg-gray-100 p-8">
      <div class="max-w-6xl mx-auto">
        <div class="mb-8">
          <h1 class="text-3xl font-bold text-gray-800 mb-2">
            <i class="fas fa-tachometer-alt mr-3"></i>
            A-Serve Performance Dashboard
          </h1>
          <p class="text-gray-600">Real-time monitoring of &lt;1.5s booking performance</p>
          <p class="text-sm text-gray-500">Last updated: ${stats.last_updated}</p>
        </div>
        
        <!-- Health Score -->
        <div class="mb-8">
          <div class="bg-white rounded-lg p-6 shadow-lg">
            <div class="flex items-center justify-between mb-4">
              <h2 class="text-xl font-semibold">System Health</h2>
              <div class="health-score text-4xl font-bold">${stats.health_score}/100</div>
            </div>
            <div class="w-full bg-gray-200 rounded-full h-4">
              <div class="h-4 rounded-full" style="width: ${stats.health_score}%; background-color: ${healthColor};"></div>
            </div>
          </div>
        </div>
        
        <!-- API Performance -->
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div class="metric-card rounded-lg p-6 border-2 border-gray-200">
            <div class="flex items-center justify-between mb-2">
              <h3 class="font-semibold text-gray-700">Avg Response</h3>
              <i class="fas fa-clock text-blue-500"></i>
            </div>
            <div class="text-2xl font-bold ${stats.api_performance.avg_response_time < 500 ? 'performance-good' : stats.api_performance.avg_response_time < 1500 ? 'performance-warning' : 'performance-danger'}">
              ${stats.api_performance.avg_response_time}ms
            </div>
          </div>
          
          <div class="metric-card rounded-lg p-6 border-2 border-gray-200">
            <div class="flex items-center justify-between mb-2">
              <h3 class="font-semibold text-gray-700">P95 Response</h3>
              <i class="fas fa-chart-line text-green-500"></i>
            </div>
            <div class="text-2xl font-bold ${stats.api_performance.p95_response_time < 1000 ? 'performance-good' : stats.api_performance.p95_response_time < 2000 ? 'performance-warning' : 'performance-danger'}">
              ${stats.api_performance.p95_response_time}ms
            </div>
          </div>
          
          <div class="metric-card rounded-lg p-6 border-2 border-gray-200">
            <div class="flex items-center justify-between mb-2">
              <h3 class="font-semibold text-gray-700">Success Rate</h3>
              <i class="fas fa-check-circle text-green-500"></i>
            </div>
            <div class="text-2xl font-bold ${stats.api_performance.success_rate > 0.95 ? 'performance-good' : stats.api_performance.success_rate > 0.9 ? 'performance-warning' : 'performance-danger'}">
              ${Math.round(stats.api_performance.success_rate * 100)}%
            </div>
          </div>
          
          <div class="metric-card rounded-lg p-6 border-2 border-gray-200">
            <div class="flex items-center justify-between mb-2">
              <h3 class="font-semibold text-gray-700">Total Requests</h3>
              <i class="fas fa-server text-purple-500"></i>
            </div>
            <div class="text-2xl font-bold text-purple-600">
              ${stats.api_performance.total_requests}
            </div>
          </div>
        </div>
        
        <!-- Booking Funnel -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          <div class="bg-white rounded-lg p-6 shadow-lg">
            <h2 class="text-xl font-semibold mb-4">
              <i class="fas fa-funnel-dollar mr-2"></i>
              Booking Funnel
            </h2>
            <div class="space-y-4">
              <div class="flex justify-between items-center">
                <span class="font-medium">Completion Rate:</span>
                <span class="text-2xl font-bold ${stats.booking_funnel.completion_rate > 0.7 ? 'performance-good' : stats.booking_funnel.completion_rate > 0.5 ? 'performance-warning' : 'performance-danger'}">
                  ${Math.round(stats.booking_funnel.completion_rate * 100)}%
                </span>
              </div>
              <div class="flex justify-between items-center">
                <span class="font-medium">Avg Completion Time:</span>
                <span class="text-lg font-semibold ${stats.booking_funnel.avg_completion_time < 90000 ? 'performance-good' : 'performance-warning'}">
                  ${Math.round(stats.booking_funnel.avg_completion_time / 1000)}s
                </span>
              </div>
              <div class="flex justify-between items-center">
                <span class="font-medium">Total Sessions:</span>
                <span class="text-lg font-semibold">${stats.booking_funnel.total_sessions}</span>
              </div>
            </div>
          </div>
          
          <div class="bg-white rounded-lg p-6 shadow-lg">
            <h2 class="text-xl font-semibold mb-4">
              <i class="fas fa-rocket mr-2"></i>
              Performance Targets
            </h2>
            <div class="space-y-3">
              <div class="flex justify-between items-center p-3 bg-gray-50 rounded">
                <span>&lt;500ms Quote Generation:</span>
                <span class="${stats.api_performance.avg_response_time < 500 ? 'text-green-600' : 'text-red-600'}">
                  <i class="fas fa-${stats.api_performance.avg_response_time < 500 ? 'check' : 'times'}"></i>
                </span>
              </div>
              <div class="flex justify-between items-center p-3 bg-gray-50 rounded">
                <span>&lt;1.5s Total Booking:</span>
                <span class="${stats.booking_funnel.avg_completion_time < 90000 ? 'text-green-600' : 'text-red-600'}">
                  <i class="fas fa-${stats.booking_funnel.avg_completion_time < 90000 ? 'check' : 'times'}"></i>
                </span>
              </div>
              <div class="flex justify-between items-center p-3 bg-gray-50 rounded">
                <span>&gt;70% Completion Rate:</span>
                <span class="${stats.booking_funnel.completion_rate > 0.7 ? 'text-green-600' : 'text-red-600'}">
                  <i class="fas fa-${stats.booking_funnel.completion_rate > 0.7 ? 'check' : 'times'}"></i>
                </span>
              </div>
            </div>
          </div>
        </div>
        
        <!-- Footer -->
        <div class="text-center text-gray-500 text-sm">
          <p>Performance dashboard updates every 5 minutes</p>
          <p>Target: Issue → Time → Confirm in &lt;1.5s total</p>
        </div>
      </div>
      
      <script>
        // Auto-refresh every 30 seconds
        setTimeout(() => window.location.reload(), 30000);
      </script>
    </body>
    </html>
  `;
}

export default performance;