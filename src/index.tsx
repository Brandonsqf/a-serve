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
            <button id="fastBookBtn" className="btn btn-primary fast-booking-btn" onclick="showFastBookModal()">
              <i className="fas fa-rocket"></i>
              Fast Book (3 Steps, &lt;1.5s)
            </button>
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
