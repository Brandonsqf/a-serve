import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { serveStatic } from 'hono/cloudflare-workers';
import { renderer } from './renderer';
import { Bindings } from './types';

// Import route modules
import authRoutes from './routes/auth';
import servicesRoutes from './routes/services';
import bookingsRoutes from './routes/bookings';

const app = new Hono<{ Bindings: Bindings }>();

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

// API Routes
app.route('/api/auth', authRoutes);
app.route('/api/services', servicesRoutes);
app.route('/api/bookings', bookingsRoutes);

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
            <i className="fas fa-tools"></i>
            <h1>A-Serve</h1>
          </div>
          <p className="tagline">Professional home repair services on-demand</p>
          <p className="subtitle">Licensed • Insured • Trusted</p>
          <div className="cta-buttons">
            <button className="btn btn-primary" onclick="showBookingFlow()">
              <i className="fas fa-search"></i>
              Book a Service
            </button>
            <button className="btn btn-secondary" onclick="showProSignup()">
              <i className="fas fa-user-tie"></i>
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
            <i className="fas fa-tools"></i>
            <h1>A-Serve Dashboard</h1>
          </div>
          <div className="user-menu">
            <button id="userMenuBtn" className="btn btn-ghost">
              <i className="fas fa-user-circle"></i>
              <span id="userEmail">Loading...</span>
              <i className="fas fa-chevron-down"></i>
            </button>
            <div id="userDropdown" className="dropdown-menu">
              <a href="#" onclick="showProfile()">Profile</a>
              <a href="#" onclick="logout()">Logout</a>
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
