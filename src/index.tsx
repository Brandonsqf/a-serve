import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { serveStatic } from 'hono/cloudflare-workers';
import { renderer } from './renderer';
import { EnhancedBindings } from './types';
import { WebSocketService } from './services/websocket';

// Import route modules
import authRoutes from './routes/auth';
import servicesRoutes from './routes/services';
import bookingsRoutes from './routes/bookings';
import aiBookingRoutes from './routes/ai-booking';
import pricingRoutes from './routes/pricing';
import availabilityRoutes from './routes/availability';
import paymentsRoutes from './routes/payments';
import fastBookingRoutes from './routes/fast-booking';
import analyticsRoutes from './routes/analytics';
import performanceRoutes from './routes/performance';

const app = new Hono<{ Bindings: EnhancedBindings }>();

// Initialize WebSocket service
let wsService: WebSocketService;

// Middleware
app.use('*', logger());
app.use('/api/*', cors({
  origin: '*', // In production, set to your domain
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization']
}));

// Serve static files
app.use('/static/*', serveStatic({ root: './public' }));
app.use('/favicon.ico', serveStatic({ path: './public/favicon.ico' }));

// Use JSX renderer for HTML pages
app.use('*', renderer);

// Initialize WebSocket service middleware
app.use('*', async (c, next) => {
  if (!wsService) {
    wsService = new WebSocketService(c.env);
  }
  c.set('wsService', wsService);
  await next();
});

// WebSocket upgrade endpoint
app.get('/ws', async (c) => {
  if (!wsService) {
    wsService = new WebSocketService(c.env);
  }
  
  const upgradeHeader = c.req.header('Upgrade');
  if (upgradeHeader === 'websocket') {
    return await wsService.handleWebSocketUpgrade(c.req.raw);
  }
  
  return c.text('WebSocket upgrade required', 400);
});

// API Routes
app.route('/api/auth', authRoutes);
app.route('/api/services', servicesRoutes);
app.route('/api/bookings', bookingsRoutes);
app.route('/api/ai-booking', aiBookingRoutes);
app.route('/api/pricing', pricingRoutes);
app.route('/api/availability', availabilityRoutes);
app.route('/api/payments', paymentsRoutes);
app.route('/api/fast-booking', fastBookingRoutes);
app.route('/api/analytics', analyticsRoutes);
app.route('/api/performance', performanceRoutes);

// Health check endpoint
app.get('/api/health', (c) => {
  return c.json({ 
    success: true, 
    message: 'A-Serve API is running',
    timestamp: new Date().toISOString()
  });
});

// Frontend Routes
app.get('/', (c) => {
  return c.render(
    <div>
      <div className="hero-section">
        <div className="hero-content">
          <div className="logo-container">
            <i className="fas fa-hammer"></i>
            <h1>A-Serve</h1>
          </div>
          <p className="tagline">Professional home repair services on-demand</p>
          <p className="subtitle">
            <i className="fas fa-certificate text-yellow-300 mr-1"></i>Licensed • 
            <i className="fas fa-shield-alt text-green-300 mx-1"></i>Insured • 
            <i className="fas fa-star text-yellow-300 mx-1"></i>Trusted
          </p>
          <div className="cta-buttons">
            <button className="btn btn-primary ai-booking-btn" onclick="showAIBooking()">
              <i className="fas fa-brain"></i>
              Book with AI Assistant
            </button>
            <button className="btn btn-secondary" onclick="showBookingFlow()">
              <i className="fas fa-th-large"></i>
              Browse Services
            </button>
            <button className="btn btn-secondary" onclick="showProSignup()">
              <i className="fas fa-hard-hat"></i>
              Join as Pro
            </button>
          </div>
        </div>
      </div>

      <div className="services-section">
        <h2>Our Services</h2>
        <div className="services-grid" id="servicesGrid">
          {/* Services loaded dynamically */}
        </div>
      </div>

      <div className="how-it-works">
        <h2>How A-Serve Works</h2>
        <div className="steps-grid">
          <div className="step">
            <div className="step-icon">
              <i className="fas fa-clipboard-list"></i>
            </div>
            <h3>1. Describe Your Problem</h3>
            <p>Tell us what needs fixing with photos and details</p>
          </div>
          <div className="step">
            <div className="step-icon">
              <i className="fas fa-user-check"></i>
            </div>
            <h3>2. Get Matched with a Pro</h3>
            <p>We find licensed professionals in your area</p>
          </div>
          <div className="step">
            <div className="step-icon">
              <i className="fas fa-wrench"></i>
            </div>
            <h3>3. Get It Fixed</h3>
            <p>Transparent pricing, quality work, 30-day warranty</p>
          </div>
        </div>
      </div>

      {/* Modals */}
      <div id="authModal" className="modal">
        <div className="modal-content">
          <span className="close">&times;</span>
          <div id="authContent">
            {/* Auth forms loaded dynamically */}
          </div>
        </div>
      </div>

      <div id="bookingModal" className="modal">
        <div className="modal-content booking-modal">
          <span className="close">&times;</span>
          <div id="bookingContent">
            {/* Booking flow loaded dynamically */}
          </div>
        </div>
      </div>

      <div id="aiBookingModal" className="modal">
        <div className="modal-content ai-booking-modal">
          <span className="close">&times;</span>
          <div id="aiBookingContent">
            <div className="ai-chat-header">
              <div className="ai-avatar">
                <i className="fas fa-brain"></i>
              </div>
              <div className="ai-info">
                <h3><i className="fas fa-magic mr-2"></i>A-Serve AI Assistant</h3>
                <p><i className="fas fa-handshake mr-1"></i>I'll help you book the perfect service professional</p>
              </div>
            </div>
            <div className="ai-chat-container">
              <div id="aiChatMessages" className="ai-chat-messages">
                <div className="ai-message">
                  <div className="ai-avatar-small">🤖</div>
                  <div className="message-content">
                    Hi! I'm here to help you book a home repair service. What do you need fixed today?
                  </div>
                </div>
              </div>
              <div className="ai-chat-input">
                <div className="input-container">
                  <input type="text" id="aiChatInput" placeholder="Describe what you need fixed..." />
                  <button id="aiSendBtn" className="send-btn" title="Send message">
                    <i className="fas fa-paper-plane"></i>
                  </button>
                  <button id="aiVoiceBtn" className="voice-btn" title="Voice input">
                    <i className="fas fa-microphone-alt"></i>
                  </button>
                </div>
                <div className="ai-suggestions" id="aiSuggestions">
                  <button onclick="sendAIMessage('My toilet is clogged')">
                    <i className="fas fa-toilet mr-1"></i> Toilet clogged
                  </button>
                  <button onclick="sendAIMessage('Electrical outlet not working')">
                    <i className="fas fa-plug mr-1"></i> Outlet issue
                  </button>
                  <button onclick="sendAIMessage('AC not cooling')">
                    <i className="fas fa-snowflake mr-1"></i> AC problems
                  </button>
                  <button onclick="sendAIMessage('Leaky faucet')">
                    <i className="fas fa-faucet mr-1"></i> Leaky faucet
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

// Dashboard routes (protected)
app.get('/dashboard', (c) => {
  return c.render(
    <div>
      <div className="dashboard-container">
        <div className="dashboard-header">
          <div className="logo-container">
            <i className="fas fa-tachometer-alt"></i>
            <h1>A-Serve Dashboard</h1>
          </div>
          <div className="user-menu">
            <button id="userMenuBtn" className="btn btn-ghost">
              <i className="fas fa-user-circle"></i>
              <span id="userEmail">Loading...</span>
              <i className="fas fa-chevron-down"></i>
            </button>
            <div id="userDropdown" className="dropdown-menu">
              <a href="#" onclick="showProfile()">
                <i className="fas fa-user-edit mr-2"></i>Profile
              </a>
              <a href="#" onclick="logout()">
                <i className="fas fa-sign-out-alt mr-2"></i>Logout
              </a>
            </div>
          </div>
        </div>

        <div className="dashboard-content">
          <div className="sidebar">
            <nav className="nav-menu">
              <a href="#" className="nav-item active" onclick="showDashboard('overview')">
                <i className="fas fa-tachometer-alt"></i>
                Overview
              </a>
              <a href="#" className="nav-item" onclick="showDashboard('bookings')">
                <i className="fas fa-calendar-check"></i>
                My Bookings
              </a>
              <a href="#" className="nav-item" onclick="showDashboard('history')">
                <i className="fas fa-history"></i>
                History
              </a>
              <a href="#" className="nav-item" onclick="showDashboard('profile')">
                <i className="fas fa-user-cog"></i>
                Profile
              </a>
            </nav>
          </div>

          <div className="main-content">
            <div id="dashboardContent">
              {/* Dashboard content loaded dynamically */}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

// Test page for AI booking
app.get('/test-ai', (c) => {
  return c.html(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>AI Booking Test</title>
        <script src="https://cdn.tailwindcss.com"></script>
        <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
        <style>
            .test-section { margin: 20px 0; padding: 15px; border: 1px solid #ddd; border-radius: 8px; }
            .success { background: #d4edda; border-color: #c3e6cb; }
            .error { background: #f8d7da; border-color: #f5c6cb; }
            .info { background: #d1ecf1; border-color: #bee5eb; }
        </style>
    </head>
    <body class="bg-gray-100 p-8">
        <div class="max-w-4xl mx-auto">
            <h1 class="text-3xl font-bold mb-6">AI Booking Test Page</h1>
            
            <div class="test-section info">
                <h2 class="text-xl mb-3">🧪 AI Booking Function Tests</h2>
                <button id="testBtn1" class="bg-blue-500 text-white px-4 py-2 rounded mr-2">Test Direct Function Call</button>
                <button id="testBtn2" class="bg-green-500 text-white px-4 py-2 rounded mr-2">Test Window Function</button>
                <button id="testBtn3" class="bg-purple-500 text-white px-4 py-2 rounded">Test AI API</button>
                <div id="testResults" class="mt-4"></div>
            </div>
            
            <div class="test-section">
                <h2 class="text-xl mb-3">📱 AI Booking Button (Replica)</h2>
                <button class="bg-blue-600 text-white px-6 py-3 rounded-lg font-semibold" onclick="showAIBooking()">
                    <i class="fas fa-brain mr-2"></i>Book with AI Assistant
                </button>
            </div>
            
            <div class="test-section">
                <h2 class="text-xl mb-3">🔗 Go to Main Site</h2>
                <a href="/" class="bg-gray-600 text-white px-4 py-2 rounded">← Back to Homepage</a>
            </div>
        </div>

        <!-- AI Booking Modal -->
        <div id="aiBookingModal" class="modal">
            <div class="modal-content ai-booking-modal">
                <span class="close">&times;</span>
                <div id="aiBookingContent">
                    <div class="ai-chat-header">
                        <div class="ai-avatar">
                            <i class="fas fa-brain"></i>
                        </div>
                        <div class="ai-info">
                            <h3><i class="fas fa-magic mr-2"></i>A-Serve AI Assistant</h3>
                            <p><i class="fas fa-handshake mr-1"></i>I'll help you book the perfect service professional</p>
                        </div>
                    </div>
                    <div class="ai-chat-container">
                        <div id="aiChatMessages" class="ai-chat-messages">
                            <div class="ai-message">
                                <div class="ai-avatar-small">🤖</div>
                                <div class="message-content">
                                    Hi! I'm here to help you book a home repair service. What do you need fixed today?
                                </div>
                            </div>
                        </div>
                        <div class="ai-chat-input">
                            <div class="input-container">
                                <input type="text" id="aiChatInput" placeholder="Describe what you need fixed..." />
                                <button id="aiSendBtn" class="send-btn" title="Send message">
                                    <i class="fas fa-paper-plane"></i>
                                </button>
                                <button id="aiVoiceBtn" class="voice-btn" title="Voice input">
                                    <i class="fas fa-microphone-alt"></i>
                                </button>
                            </div>
                            <div class="ai-suggestions" id="aiSuggestions">
                                <button onclick="sendAIMessage('My toilet is clogged')"><i class="fas fa-toilet mr-1"></i> Toilet clogged</button>
                                <button onclick="sendAIMessage('Electrical outlet not working')"><i class="fas fa-plug mr-1"></i> Outlet issue</button>
                                <button onclick="sendAIMessage('AC not cooling')"><i class="fas fa-snowflake mr-1"></i> AC problems</button>
                                <button onclick="sendAIMessage('Leaky faucet')"><i class="fas fa-faucet mr-1"></i> Leaky faucet</button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <link href="/static/style.css" rel="stylesheet">
        <script src="/static/app.js"></script>
        <script>
            function addResult(message, type = 'info') {
                const results = document.getElementById('testResults');
                const div = document.createElement('div');
                div.className = 'p-2 mt-2 rounded ' + (type === 'success' ? 'bg-green-100 text-green-800' : 
                                                      type === 'error' ? 'bg-red-100 text-red-800' : 
                                                      'bg-blue-100 text-blue-800');
                div.textContent = message;
                results.appendChild(div);
            }

            document.getElementById('testBtn1').addEventListener('click', function() {
                try {
                    if (typeof showAIBooking === 'function') {
                        addResult('✅ showAIBooking function exists', 'success');
                        showAIBooking();
                        addResult('✅ showAIBooking function called successfully', 'success');
                    } else {
                        addResult('❌ showAIBooking function not found', 'error');
                    }
                } catch (error) {
                    addResult('❌ Error calling showAIBooking: ' + error.message, 'error');
                }
            });

            document.getElementById('testBtn2').addEventListener('click', function() {
                try {
                    if (typeof window.showAIBooking === 'function') {
                        addResult('✅ window.showAIBooking exists', 'success');
                        window.showAIBooking();
                        addResult('✅ window.showAIBooking called successfully', 'success');
                    } else {
                        addResult('❌ window.showAIBooking not found', 'error');
                    }
                } catch (error) {
                    addResult('❌ Error calling window.showAIBooking: ' + error.message, 'error');
                }
            });

            document.getElementById('testBtn3').addEventListener('click', async function() {
                try {
                    addResult('🔄 Testing AI API...', 'info');
                    const response = await fetch('/api/ai-booking/chat', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ message: 'test AI system' })
                    });
                    const data = await response.json();
                    
                    if (data.success) {
                        addResult('✅ AI API working: ' + data.data.message.content.substring(0, 50) + '...', 'success');
                    } else {
                        addResult('❌ AI API failed: ' + (data.error || 'Unknown error'), 'error');
                    }
                } catch (error) {
                    addResult('❌ AI API error: ' + error.message, 'error');
                }
            });
            
            // Auto-test on page load
            setTimeout(() => {
                addResult('🚀 Page loaded, checking functions...', 'info');
                
                if (typeof showAIBooking === 'function') {
                    addResult('✅ showAIBooking function is available', 'success');
                } else {
                    addResult('❌ showAIBooking function not found', 'error');
                }
                
                const modal = document.getElementById('aiBookingModal');
                if (modal) {
                    addResult('✅ AI Booking modal exists in DOM', 'success');
                } else {
                    addResult('❌ AI Booking modal not found in DOM', 'error');
                }
            }, 1000);
        </script>
    </body>
    </html>
  `);
});

// Pro dashboard
app.get('/pro-dashboard', (c) => {
  return c.render(
    <div>
      <div className="dashboard-container pro-dashboard">
        <div className="dashboard-header">
          <div className="logo-container">
            <i className="fas fa-tools"></i>
            <h1>A-Serve Pro</h1>
          </div>
          <div className="user-menu">
            <div className="availability-toggle">
              <label className="switch">
                <input type="checkbox" id="availabilityToggle" />
                <span className="slider"></span>
              </label>
              <span>Available</span>
            </div>
            <button id="userMenuBtn" className="btn btn-ghost">
              <i className="fas fa-user-circle"></i>
              <span id="userEmail">Loading...</span>
              <i className="fas fa-chevron-down"></i>
            </button>
          </div>
        </div>

        <div className="dashboard-content">
          <div className="sidebar">
            <nav className="nav-menu">
              <a href="#" className="nav-item active" onclick="showProDashboard('jobs')">
                <i className="fas fa-briefcase"></i>
                Active Jobs
              </a>
              <a href="#" className="nav-item" onclick="showProDashboard('history')">
                <i className="fas fa-history"></i>
                Job History
              </a>
              <a href="#" className="nav-item" onclick="showProDashboard('earnings')">
                <i className="fas fa-dollar-sign"></i>
                Earnings
              </a>
              <a href="#" className="nav-item" onclick="showProDashboard('profile')">
                <i className="fas fa-user-cog"></i>
                Profile
              </a>
              <a href="#" className="nav-item" onclick="showProDashboard('documents')">
                <i className="fas fa-file-alt"></i>
                Documents
              </a>
            </nav>
          </div>

          <div className="main-content">
            <div id="proDashboardContent">
              {/* Pro dashboard content loaded dynamically */}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

export default app;
