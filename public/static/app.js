// A-Serve Frontend JavaScript

// Global state
let currentUser = null;
let services = [];
let currentBooking = null;
let aiConversation = null;
let websocket = null;
let isRecording = false;
let mediaRecorder = null;

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    initializeApp();
});

// Initialize the application
async function initializeApp() {
    // Check if user is authenticated
    await checkAuthentication();
    
    // Load services if on main page
    if (document.getElementById('servicesGrid')) {
        await loadServices();
    }
    
    // Initialize dashboard if on dashboard page
    if (document.querySelector('.dashboard-container')) {
        await initializeDashboard();
    }
    
    // Set up event listeners
    setupEventListeners();
    
    // Ensure Fast Book button works (backup event listener)
    const fastBookBtn = document.getElementById('fastBookBtn');
    if (fastBookBtn) {
        fastBookBtn.addEventListener('click', function() {
            if (typeof showFastBookModal === 'function') {
                showFastBookModal();
            } else {
                console.log('Fast booking function not loaded yet, trying again...');
                setTimeout(() => {
                    if (typeof showFastBookModal === 'function') {
                        showFastBookModal();
                    } else {
                        alert('Fast booking is loading, please try again in a moment.');
                    }
                }, 500);
            }
        });
    }
    
    // Initialize WebSocket connection if authenticated
    if (currentUser) {
        initializeWebSocket();
    }
}

// Check authentication status
async function checkAuthentication() {
    try {
        const response = await axios.get('/api/auth/me');
        if (response.data.success) {
            currentUser = response.data.data;
            updateUIForAuthenticatedUser();
        }
    } catch (error) {
        console.log('User not authenticated');
        // Redirect to home if on dashboard pages
        if (window.location.pathname.includes('dashboard') && window.location.pathname !== '/') {
            window.location.href = '/';
        }
    }
}

// Update UI for authenticated users
function updateUIForAuthenticatedUser() {
    // Update user email displays
    const userEmailElements = document.querySelectorAll('#userEmail');
    userEmailElements.forEach(el => {
        if (el) el.textContent = currentUser.user.email;
    });
    
    // Show appropriate dashboard link in navbar
    const dashboardLink = currentUser.user.role === 'pro' ? '/pro-dashboard' : '/dashboard';
    
    // If on homepage and authenticated, show dashboard link
    if (window.location.pathname === '/') {
        // Could add a dashboard button to the hero section
    }
}

// Set up event listeners
function setupEventListeners() {
    // Modal close buttons
    document.querySelectorAll('.close').forEach(closeBtn => {
        closeBtn.addEventListener('click', function() {
            closeModal(this.closest('.modal'));
        });
    });
    
    // Close modals when clicking outside
    window.addEventListener('click', function(event) {
        if (event.target.classList.contains('modal')) {
            closeModal(event.target);
        }
    });
    
    // User dropdown toggle
    const userMenuBtn = document.getElementById('userMenuBtn');
    const userDropdown = document.getElementById('userDropdown');
    
    if (userMenuBtn && userDropdown) {
        userMenuBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            userDropdown.style.display = userDropdown.style.display === 'block' ? 'none' : 'block';
        });
        
        // Close dropdown when clicking elsewhere
        document.addEventListener('click', function() {
            userDropdown.style.display = 'none';
        });
    }
    
    // Availability toggle for pros
    const availabilityToggle = document.getElementById('availabilityToggle');
    if (availabilityToggle) {
        availabilityToggle.addEventListener('change', function() {
            updateProAvailability(this.checked);
        });
    }
}

// Load services from API
async function loadServices() {
    try {
        showLoading('servicesGrid');
        const response = await axios.get('/api/services/all');
        
        if (response.data.success) {
            services = response.data.data;
            renderServices(services);
        } else {
            showError('Failed to load services');
        }
    } catch (error) {
        console.error('Error loading services:', error);
        showError('Failed to load services');
    }
}

// Render services in the grid
function renderServices(servicesData) {
    const servicesGrid = document.getElementById('servicesGrid');
    if (!servicesGrid) return;
    
    servicesGrid.innerHTML = '';
    
    servicesData.forEach(category => {
        const categoryCard = document.createElement('div');
        categoryCard.className = 'service-card';
        categoryCard.style.color = category.color || '#2563eb';
        categoryCard.onclick = () => showBookingFlow(category.id);
        
        categoryCard.innerHTML = `
            <i class="${category.icon || 'fas fa-tools'}" style="color: ${category.color || '#2563eb'}"></i>
            <h3>${category.display_name}</h3>
            <p>${category.description || ''}</p>
            <div class="price-range">
                ${category.items.length > 0 ? 
                    `Starting from $${Math.min(...category.items.map(item => item.diagnostic_fee || 75))}` : 
                    'Get Quote'}
            </div>
        `;
        
        servicesGrid.appendChild(categoryCard);
    });
}

// Show booking flow
function showBookingFlow(categoryId = null) {
    if (!currentUser) {
        showAuthModal('login');
        return;
    }
    
    if (currentUser.user.role !== 'customer') {
        showError('Only customers can book services');
        return;
    }
    
    const modal = document.getElementById('bookingModal');
    const content = document.getElementById('bookingContent');
    
    content.innerHTML = `
        <h2>Book a Service</h2>
        <div id="bookingSteps">
            <div class="booking-step active" data-step="1">
                <h3>Select Service</h3>
                <div id="serviceSelector"></div>
            </div>
        </div>
    `;
    
    renderServiceSelector(categoryId);
    showModal(modal);
}

// Render service selector
function renderServiceSelector(categoryId) {
    const selector = document.getElementById('serviceSelector');
    if (!selector) return;
    
    let html = '';
    
    if (categoryId) {
        const category = services.find(s => s.id === categoryId);
        if (category && category.items) {
            html = `<h4>${category.display_name} Services</h4>`;
            category.items.forEach(item => {
                html += `
                    <div class="service-option" onclick="selectService(${item.id})">
                        <h4>${item.display_name}</h4>
                        <p>${item.description || ''}</p>
                        <div class="price-info">
                            <span>Diagnostic: $${item.diagnostic_fee}</span>
                            ${item.price_min && item.price_max ? 
                                `<span>Service: $${item.price_min} - $${item.price_max}</span>` : ''}
                        </div>
                    </div>
                `;
            });
        }
    } else {
        // Show all categories
        services.forEach(category => {
            html += `
                <div class="category-option" onclick="renderServiceSelector(${category.id})">
                    <i class="${category.icon || 'fas fa-tools'}" style="color: ${category.color}"></i>
                    <h4>${category.display_name}</h4>
                    <p>${category.description || ''}</p>
                </div>
            `;
        });
    }
    
    selector.innerHTML = html;
}

// Select a service and move to next step
function selectService(serviceId) {
    const service = services.flatMap(cat => cat.items).find(item => item.id === serviceId);
    if (!service) return;
    
    currentBooking = { service_item_id: serviceId, service };
    showBookingForm();
}

// Show booking form
function showBookingForm() {
    const content = document.getElementById('bookingContent');
    
    content.innerHTML = `
        <h2>Book ${currentBooking.service.display_name}</h2>
        <form id="bookingForm">
            <div class="form-group">
                <label>Urgency Level</label>
                <select name="urgency" required>
                    <option value="standard">Standard (No rush)</option>
                    <option value="urgent">Urgent (Within 24 hours) +25%</option>
                    <option value="emergency">Emergency (ASAP) +50%</option>
                </select>
            </div>
            
            <div class="form-group">
                <label>Service Address</label>
                <input type="text" name="service_address_line1" placeholder="Street Address" required>
            </div>
            
            <div class="form-row">
                <div class="form-group">
                    <label>City</label>
                    <input type="text" name="service_city" required>
                </div>
                <div class="form-group">
                    <label>State</label>
                    <select name="service_state" required>
                        <option value="">Select State</option>
                        <option value="TX">Texas</option>
                        <option value="CA">California</option>
                        <option value="NY">New York</option>
                        <option value="FL">Florida</option>
                        <!-- Add more states -->
                    </select>
                </div>
            </div>
            
            <div class="form-row">
                <div class="form-group">
                    <label>ZIP Code</label>
                    <input type="text" name="service_zip" pattern="[0-9]{5}" required>
                </div>
                <div class="form-group">
                    <label>Preferred Date (Optional)</label>
                    <input type="date" name="preferred_date" min="${new Date().toISOString().split('T')[0]}">
                </div>
            </div>
            
            <div class="form-group">
                <label>Problem Description</label>
                <textarea name="problem_description" placeholder="Describe the issue in detail..." required></textarea>
            </div>
            
            <div class="form-group">
                <label>Additional Notes (Optional)</label>
                <textarea name="customer_notes" placeholder="Any special instructions or additional details..."></textarea>
            </div>
            
            <div class="pricing-summary">
                <h3>Pricing Estimate</h3>
                <div class="price-breakdown">
                    <div class="price-line">
                        <span>Diagnostic Fee:</span>
                        <span id="diagnosticFee">$${currentBooking.service.diagnostic_fee}</span>
                    </div>
                    ${currentBooking.service.price_min && currentBooking.service.price_max ? `
                        <div class="price-line">
                            <span>Service Range:</span>
                            <span id="serviceRange">$${currentBooking.service.price_min} - $${currentBooking.service.price_max}</span>
                        </div>
                    ` : ''}
                    <div class="price-note">
                        <small>Final price determined after diagnosis. You'll only pay the diagnostic fee to start.</small>
                    </div>
                </div>
            </div>
            
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal(document.getElementById('bookingModal'))">Cancel</button>
                <button type="submit" class="btn btn-primary">
                    <span id="submitText">Book Service</span>
                    <span id="submitSpinner" class="loading-spinner hidden"></span>
                </button>
            </div>
        </form>
    `;
    
    // Set up form submission
    document.getElementById('bookingForm').addEventListener('submit', handleBookingSubmission);
    
    // Update pricing when urgency changes
    const urgencySelect = document.querySelector('select[name="urgency"]');
    urgencySelect.addEventListener('change', updatePricingDisplay);
}

// Update pricing display based on urgency
function updatePricingDisplay() {
    const urgencySelect = document.querySelector('select[name="urgency"]');
    const multiplier = urgencySelect.value === 'emergency' ? 1.5 : 
                      urgencySelect.value === 'urgent' ? 1.25 : 1.0;
    
    const baseDiagnostic = currentBooking.service.diagnostic_fee;
    const baseMin = currentBooking.service.price_min;
    const baseMax = currentBooking.service.price_max;
    
    document.getElementById('diagnosticFee').textContent = `$${Math.round(baseDiagnostic * multiplier)}`;
    
    if (baseMin && baseMax) {
        document.getElementById('serviceRange').textContent = 
            `$${Math.round(baseMin * multiplier)} - $${Math.round(baseMax * multiplier)}`;
    }
}

// Handle booking form submission
async function handleBookingSubmission(event) {
    event.preventDefault();
    
    const submitBtn = event.target.querySelector('button[type="submit"]');
    const submitText = document.getElementById('submitText');
    const submitSpinner = document.getElementById('submitSpinner');
    
    // Show loading state
    submitBtn.disabled = true;
    submitText.textContent = 'Booking...';
    submitSpinner.classList.remove('hidden');
    
    try {
        const formData = new FormData(event.target);
        const bookingData = Object.fromEntries(formData.entries());
        bookingData.service_item_id = currentBooking.service_item_id;
        
        const response = await axios.post('/api/bookings', bookingData);
        
        if (response.data.success) {
            showSuccess('Booking created successfully! We are finding the best pro for your job.');
            closeModal(document.getElementById('bookingModal'));
            
            // Redirect to dashboard to track booking
            setTimeout(() => {
                window.location.href = '/dashboard';
            }, 2000);
        } else {
            showError(response.data.error || 'Failed to create booking');
        }
    } catch (error) {
        console.error('Booking error:', error);
        showError(error.response?.data?.error || 'Failed to create booking');
    } finally {
        // Reset button state
        submitBtn.disabled = false;
        submitText.textContent = 'Book Service';
        submitSpinner.classList.add('hidden');
    }
}

// Show authentication modal
function showAuthModal(mode = 'login') {
    const modal = document.getElementById('authModal');
    const content = document.getElementById('authContent');
    
    if (mode === 'login') {
        content.innerHTML = `
            <h2>Sign In to A-Serve</h2>
            <form id="loginForm">
                <div class="form-group">
                    <label>Email</label>
                    <input type="email" name="email" required>
                </div>
                <div class="form-group">
                    <label>Password</label>
                    <input type="password" name="password" required>
                </div>
                <button type="submit" class="btn btn-primary" style="width: 100%;">
                    <span id="loginText">Sign In</span>
                    <span id="loginSpinner" class="loading-spinner hidden"></span>
                </button>
            </form>
            <p style="text-align: center; margin-top: 1rem;">
                Don't have an account? 
                <a href="#" onclick="showAuthModal('register')">Sign up here</a>
            </p>
        `;
        
        document.getElementById('loginForm').addEventListener('submit', handleLogin);
    } else {
        content.innerHTML = `
            <h2>Join A-Serve</h2>
            <form id="registerForm">
                <div class="form-group">
                    <label>Account Type</label>
                    <select name="role" required onchange="toggleProFields(this.value)">
                        <option value="customer">Customer (Book services)</option>
                        <option value="pro">Professional (Provide services)</option>
                    </select>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label>First Name</label>
                        <input type="text" name="first_name" required>
                    </div>
                    <div class="form-group">
                        <label>Last Name</label>
                        <input type="text" name="last_name" required>
                    </div>
                </div>
                
                <div class="form-group">
                    <label>Email</label>
                    <input type="email" name="email" required>
                </div>
                
                <div class="form-group">
                    <label>Phone (Optional)</label>
                    <input type="tel" name="phone">
                </div>
                
                <div class="form-group">
                    <label>Password</label>
                    <input type="password" name="password" minlength="8" required>
                </div>
                
                <div id="proFields" style="display: none;">
                    <div class="form-group">
                        <label>Company Name</label>
                        <input type="text" name="company_name">
                    </div>
                    <div class="form-group">
                        <label>License Number</label>
                        <input type="text" name="license_number">
                    </div>
                    <div class="form-group">
                        <label>License State</label>
                        <select name="license_state">
                            <option value="">Select State</option>
                            <option value="TX">Texas</option>
                            <option value="CA">California</option>
                            <!-- Add more states -->
                        </select>
                    </div>
                </div>
                
                <button type="submit" class="btn btn-primary" style="width: 100%;">
                    <span id="registerText">Create Account</span>
                    <span id="registerSpinner" class="loading-spinner hidden"></span>
                </button>
            </form>
            <p style="text-align: center; margin-top: 1rem;">
                Already have an account? 
                <a href="#" onclick="showAuthModal('login')">Sign in here</a>
            </p>
        `;
        
        document.getElementById('registerForm').addEventListener('submit', handleRegister);
    }
    
    showModal(modal);
}

// Toggle pro-specific fields
function toggleProFields(role) {
    const proFields = document.getElementById('proFields');
    if (proFields) {
        proFields.style.display = role === 'pro' ? 'block' : 'none';
    }
}

// Handle login
async function handleLogin(event) {
    event.preventDefault();
    
    const submitBtn = event.target.querySelector('button[type="submit"]');
    const submitText = document.getElementById('loginText');
    const submitSpinner = document.getElementById('loginSpinner');
    
    submitBtn.disabled = true;
    submitText.textContent = 'Signing In...';
    submitSpinner.classList.remove('hidden');
    
    try {
        const formData = new FormData(event.target);
        const loginData = Object.fromEntries(formData.entries());
        
        const response = await axios.post('/api/auth/login', loginData);
        
        if (response.data.success) {
            currentUser = response.data.data;
            showSuccess('Welcome back!');
            closeModal(document.getElementById('authModal'));
            
            // Redirect to appropriate dashboard
            const dashboardUrl = currentUser.user.role === 'pro' ? '/pro-dashboard' : '/dashboard';
            setTimeout(() => {
                window.location.href = dashboardUrl;
            }, 1000);
        } else {
            showError(response.data.error || 'Login failed');
        }
    } catch (error) {
        console.error('Login error:', error);
        showError(error.response?.data?.error || 'Login failed');
    } finally {
        submitBtn.disabled = false;
        submitText.textContent = 'Sign In';
        submitSpinner.classList.add('hidden');
    }
}

// Handle registration
async function handleRegister(event) {
    event.preventDefault();
    
    const submitBtn = event.target.querySelector('button[type="submit"]');
    const submitText = document.getElementById('registerText');
    const submitSpinner = document.getElementById('registerSpinner');
    
    submitBtn.disabled = true;
    submitText.textContent = 'Creating Account...';
    submitSpinner.classList.remove('hidden');
    
    try {
        const formData = new FormData(event.target);
        const data = Object.fromEntries(formData.entries());
        
        // Structure the data for the API
        const registerData = {
            email: data.email,
            password: data.password,
            phone: data.phone,
            role: data.role,
            profile: {
                first_name: data.first_name,
                last_name: data.last_name
            }
        };
        
        // Add pro-specific fields if role is pro
        if (data.role === 'pro') {
            registerData.profile.company_name = data.company_name;
            registerData.profile.license_number = data.license_number;
            registerData.profile.license_state = data.license_state;
        }
        
        const response = await axios.post('/api/auth/register', registerData);
        
        if (response.data.success) {
            currentUser = response.data.data;
            showSuccess('Account created successfully!');
            closeModal(document.getElementById('authModal'));
            
            // Redirect to appropriate dashboard
            const dashboardUrl = currentUser.user.role === 'pro' ? '/pro-dashboard' : '/dashboard';
            setTimeout(() => {
                window.location.href = dashboardUrl;
            }, 1000);
        } else {
            showError(response.data.error || 'Registration failed');
        }
    } catch (error) {
        console.error('Registration error:', error);
        showError(error.response?.data?.error || 'Registration failed');
    } finally {
        submitBtn.disabled = false;
        submitText.textContent = 'Create Account';
        submitSpinner.classList.add('hidden');
    }
}

// Show pro signup (alternative entry point)
function showProSignup() {
    showAuthModal('register');
    // Set role to pro by default
    setTimeout(() => {
        const roleSelect = document.querySelector('select[name="role"]');
        if (roleSelect) {
            roleSelect.value = 'pro';
            toggleProFields('pro');
        }
    }, 100);
}

// Dashboard functionality
async function initializeDashboard() {
    if (!currentUser) {
        window.location.href = '/';
        return;
    }
    
    // Load appropriate dashboard content based on user role
    if (currentUser.user.role === 'customer') {
        showDashboard('overview');
    } else if (currentUser.user.role === 'pro') {
        showProDashboard('jobs');
    }
}

// Show customer dashboard section
function showDashboard(section) {
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => item.classList.remove('active'));
    
    const activeItem = document.querySelector(`[onclick="showDashboard('${section}')"]`);
    if (activeItem) activeItem.classList.add('active');
    
    const content = document.getElementById('dashboardContent');
    
    switch (section) {
        case 'overview':
            content.innerHTML = `
                <h2>Welcome back, ${currentUser.profile?.first_name || 'Customer'}!</h2>
                <div class="dashboard-stats">
                    <div class="stat-card">
                        <h3>Active Bookings</h3>
                        <div class="stat-number" id="activeBookings">0</div>
                    </div>
                    <div class="stat-card">
                        <h3>Completed Jobs</h3>
                        <div class="stat-number" id="completedJobs">0</div>
                    </div>
                </div>
                <div class="quick-actions">
                    <button class="btn btn-primary" onclick="showBookingFlow()">Book New Service</button>
                </div>
            `;
            loadCustomerStats();
            break;
            
        case 'bookings':
            content.innerHTML = `
                <h2>My Bookings</h2>
                <div id="bookingsList">Loading...</div>
            `;
            loadCustomerBookings();
            break;
            
        case 'history':
            content.innerHTML = `
                <h2>Service History</h2>
                <div id="historyList">Loading...</div>
            `;
            loadServiceHistory();
            break;
            
        case 'profile':
            content.innerHTML = `
                <h2>Profile Settings</h2>
                <div id="profileForm">Loading...</div>
            `;
            loadProfileForm();
            break;
    }
}

// Show pro dashboard section
function showProDashboard(section) {
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => item.classList.remove('active'));
    
    const activeItem = document.querySelector(`[onclick="showProDashboard('${section}')"]`);
    if (activeItem) activeItem.classList.add('active');
    
    const content = document.getElementById('proDashboardContent');
    
    switch (section) {
        case 'jobs':
            content.innerHTML = `
                <h2>Active Jobs</h2>
                <div id="activeJobsList">Loading...</div>
            `;
            loadActiveJobs();
            break;
            
        case 'history':
            content.innerHTML = `
                <h2>Job History</h2>
                <div id="jobHistoryList">Loading...</div>
            `;
            loadJobHistory();
            break;
            
        case 'earnings':
            content.innerHTML = `
                <h2>Earnings</h2>
                <div id="earningsData">Loading...</div>
            `;
            loadEarnings();
            break;
            
        case 'profile':
            content.innerHTML = `
                <h2>Profile Settings</h2>
                <div id="proProfileForm">Loading...</div>
            `;
            loadProProfileForm();
            break;
            
        case 'documents':
            content.innerHTML = `
                <h2>Documents & Verification</h2>
                <div id="documentsSection">Loading...</div>
            `;
            loadDocuments();
            break;
    }
}

// Load customer bookings
async function loadCustomerBookings() {
    try {
        const response = await axios.get('/api/bookings');
        if (response.data.success) {
            renderBookingsList(response.data.data);
        } else {
            showError('Failed to load bookings');
        }
    } catch (error) {
        console.error('Error loading bookings:', error);
        showError('Failed to load bookings');
    }
}

// Render bookings list
function renderBookingsList(bookings) {
    const container = document.getElementById('bookingsList');
    if (!container) return;
    
    if (bookings.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-calendar-times"></i>
                <h3>No bookings yet</h3>
                <p>Ready to get something fixed?</p>
                <button class="btn btn-primary" onclick="showBookingFlow()">Book Your First Service</button>
            </div>
        `;
        return;
    }
    
    let html = '<div class="bookings-list">';
    bookings.forEach(booking => {
        html += `
            <div class="booking-card">
                <div class="booking-header">
                    <h3>${booking.service_name || 'Service'}</h3>
                    <span class="status-badge status-${booking.status}">${booking.status}</span>
                </div>
                <div class="booking-details">
                    <p><i class="fas fa-map-marker-alt"></i> ${booking.service_address_line1}, ${booking.service_city}</p>
                    <p><i class="fas fa-calendar"></i> ${dayjs(booking.created_at).format('MMM DD, YYYY')}</p>
                    <p><i class="fas fa-dollar-sign"></i> $${booking.diagnostic_fee} diagnostic fee</p>
                </div>
                <div class="booking-actions">
                    <button class="btn btn-ghost" onclick="viewBookingDetails(${booking.id})">View Details</button>
                    ${booking.status === 'pending' || booking.status === 'scheduled' ? 
                        `<button class="btn btn-secondary" onclick="cancelBooking(${booking.id})">Cancel</button>` : ''}
                </div>
            </div>
        `;
    });
    html += '</div>';
    
    container.innerHTML = html;
}

// Logout function
async function logout() {
    try {
        await axios.post('/api/auth/logout');
        currentUser = null;
        showSuccess('Logged out successfully');
        window.location.href = '/';
    } catch (error) {
        console.error('Logout error:', error);
        window.location.href = '/';
    }
}

// Utility functions
function showModal(modal) {
    if (modal) modal.style.display = 'block';
}

function closeModal(modal) {
    if (modal) modal.style.display = 'none';
}

function showLoading(elementId) {
    const element = document.getElementById(elementId);
    if (element) {
        element.innerHTML = '<div class="loading-spinner"></div>';
    }
}

function showError(message) {
    // Simple alert for now - could be replaced with a toast system
    alert('Error: ' + message);
}

function showSuccess(message) {
    // Simple alert for now - could be replaced with a toast system  
    alert('Success: ' + message);
}

// Placeholder functions for features to be implemented
function loadCustomerStats() {
    // TODO: Implement customer statistics loading
    console.log('Loading customer stats...');
}

function loadServiceHistory() {
    // TODO: Implement service history loading
    console.log('Loading service history...');
}

function loadProfileForm() {
    // TODO: Implement profile form loading
    console.log('Loading profile form...');
}

function loadActiveJobs() {
    // TODO: Implement active jobs loading for pros
    console.log('Loading active jobs...');
}

function loadJobHistory() {
    // TODO: Implement job history loading for pros
    console.log('Loading job history...');
}

function loadEarnings() {
    // TODO: Implement earnings data loading
    console.log('Loading earnings...');
}

function loadProProfileForm() {
    // TODO: Implement pro profile form
    console.log('Loading pro profile form...');
}

function loadDocuments() {
    // TODO: Implement documents management
    console.log('Loading documents...');
}

function viewBookingDetails(bookingId) {
    // TODO: Implement booking details view
    console.log('Viewing booking:', bookingId);
}

function cancelBooking(bookingId) {
    // TODO: Implement booking cancellation
    console.log('Cancelling booking:', bookingId);
}

function updateProAvailability(isAvailable) {
    // TODO: Implement pro availability update
    console.log('Updating availability:', isAvailable);
}

function showProfile() {
    // TODO: Implement profile management
    console.log('Showing profile...');
}

// AI Booking Functions
function showAIBooking() {
    const modal = document.getElementById('aiBookingModal');
    showModal(modal);
    
    // Initialize AI chat if not already done
    if (!aiConversation) {
        initializeAIChat();
    }
    
    // Set up event listeners for AI chat
    setupAIChatListeners();
}

function initializeAIChat() {
    const messagesContainer = document.getElementById('aiChatMessages');
    
    // Clear existing messages except the initial greeting
    const initialMessage = messagesContainer.querySelector('.ai-message');
    if (initialMessage) {
        messagesContainer.innerHTML = '';
        messagesContainer.appendChild(initialMessage);
    }
    
    aiConversation = {
        id: null,
        messages: [],
        step: 'intent'
    };
}

function setupAIChatListeners() {
    const chatInput = document.getElementById('aiChatInput');
    const sendBtn = document.getElementById('aiSendBtn');
    const voiceBtn = document.getElementById('aiVoiceBtn');
    
    // Send message on Enter key
    chatInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendAIMessage();
        }
    });
    
    // Send button click
    sendBtn.addEventListener('click', sendAIMessage);
    
    // Voice button click
    voiceBtn.addEventListener('click', toggleVoiceRecording);
    
    // Focus on input
    chatInput.focus();
}

async function sendAIMessage(message = null) {
    const chatInput = document.getElementById('aiChatInput');
    const messageText = message || chatInput.value.trim();
    
    if (!messageText) return;
    
    // Clear input
    if (!message) chatInput.value = '';
    
    // Add user message to chat
    addMessageToChat(messageText, 'user');
    
    // Show typing indicator
    showTypingIndicator();
    
    try {
        const response = await axios.post('/api/ai-booking/chat', {
            message: messageText,
            conversation_id: aiConversation?.id
        });
        
        if (response.data.success) {
            const data = response.data.data;
            
            // Update conversation
            aiConversation.id = data.conversation_id;
            aiConversation.step = data.current_step;
            
            // Remove typing indicator
            removeTypingIndicator();
            
            // Add AI response
            addMessageToChat(data.message.content, 'assistant');
            
            // Handle special metadata (pricing, availability, etc.)
            if (data.metadata) {
                handleAIMetadata(data.metadata);
            }
            
            // Update suggestions based on step
            updateAISuggestions(data.current_step, data.extracted_intent);
            
        } else {
            removeTypingIndicator();
            addMessageToChat('Sorry, I encountered an error. Please try again.', 'assistant');
        }
        
    } catch (error) {
        console.error('AI chat error:', error);
        removeTypingIndicator();
        addMessageToChat('I apologize, but I\'m having trouble right now. Please try again later.', 'assistant');
    }
}

function addMessageToChat(content, role) {
    const messagesContainer = document.getElementById('aiChatMessages');
    const messageDiv = document.createElement('div');
    messageDiv.className = role === 'user' ? 'user-message' : 'ai-message';
    
    const avatarDiv = document.createElement('div');
    avatarDiv.className = role === 'user' ? 'user-avatar-small' : 'ai-avatar-small';
    avatarDiv.innerHTML = role === 'user' ? '👤' : '🤖';
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    contentDiv.innerHTML = content;
    
    messageDiv.appendChild(avatarDiv);
    messageDiv.appendChild(contentDiv);
    
    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function showTypingIndicator() {
    const messagesContainer = document.getElementById('aiChatMessages');
    const typingDiv = document.createElement('div');
    typingDiv.className = 'ai-message typing-indicator';
    typingDiv.id = 'typingIndicator';
    
    const avatarDiv = document.createElement('div');
    avatarDiv.className = 'ai-avatar-small';
    avatarDiv.innerHTML = '🤖';
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    contentDiv.innerHTML = `
        <div class="typing-dots">
            <span></span>
            <span></span>
            <span></span>
        </div>
    `;
    
    typingDiv.appendChild(avatarDiv);
    typingDiv.appendChild(contentDiv);
    
    messagesContainer.appendChild(typingDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function removeTypingIndicator() {
    const typingIndicator = document.getElementById('typingIndicator');
    if (typingIndicator) {
        typingIndicator.remove();
    }
}

function handleAIMetadata(metadata) {
    if (metadata.pricing_quote) {
        displayPricingCard(metadata.pricing_quote);
    }
    
    if (metadata.availability_slots) {
        displayAvailabilitySlots(metadata.availability_slots);
    }
}

function displayPricingCard(quote) {
    const messagesContainer = document.getElementById('aiChatMessages');
    const cardDiv = document.createElement('div');
    cardDiv.className = 'ai-pricing-card';
    
    cardDiv.innerHTML = `
        <div class="ai-pricing-header">
            <div class="service-title">Service Pricing</div>
            <div class="urgency-badge urgency-${quote.urgency || 'standard'}">
                ${(quote.urgency || 'standard').charAt(0).toUpperCase() + (quote.urgency || 'standard').slice(1)}
            </div>
        </div>
        <div class="pricing-breakdown">
            <div class="price-item">
                <div class="price-label">Diagnostic Fee</div>
                <div class="price-value">$${quote.diagnostic_fee}</div>
            </div>
            <div class="price-item">
                <div class="price-label">Service Range</div>
                <div class="price-value">$${quote.service_min} - $${quote.service_max}</div>
            </div>
        </div>
        <div class="text-center">
            <small>Total estimated: $${quote.total_min} - $${quote.total_max}</small>
        </div>
    `;
    
    messagesContainer.appendChild(cardDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function displayAvailabilitySlots(slots) {
    const messagesContainer = document.getElementById('aiChatMessages');
    const slotsDiv = document.createElement('div');
    slotsDiv.className = 'ai-availability-slots';
    
    let slotsHTML = '<h4>Available Time Slots:</h4>';
    slots.forEach((slot, index) => {
        const date = new Date(slot.date + ' ' + slot.start_time);
        const formattedDate = date.toLocaleDateString('en-US', { 
            weekday: 'long', 
            month: 'short', 
            day: 'numeric' 
        });
        const formattedTime = date.toLocaleTimeString('en-US', { 
            hour: 'numeric', 
            minute: '2-digit',
            hour12: true 
        });
        
        slotsHTML += `
            <button class="slot-button" onclick="selectTimeSlot('${slot.slot_id}', ${index})">
                <div class="slot-time">${formattedDate} at ${formattedTime}</div>
                <div class="slot-details">
                    ${slot.pro_name ? `Pro: ${slot.pro_name}` : ''} 
                    ${slot.eta_minutes ? `• ETA: ${slot.eta_minutes} min` : ''}
                    ${slot.pro_rating ? `• Rating: ${slot.pro_rating.toFixed(1)}⭐` : ''}
                </div>
            </button>
        `;
    });
    
    slotsDiv.innerHTML = slotsHTML;
    messagesContainer.appendChild(slotsDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function selectTimeSlot(slotId, index) {
    // Highlight selected slot
    document.querySelectorAll('.slot-button').forEach((btn, i) => {
        if (i === index) {
            btn.classList.add('selected');
        } else {
            btn.classList.remove('selected');
        }
    });
    
    // Store selected slot
    aiConversation.selectedSlot = slotId;
    
    // Send confirmation message
    setTimeout(() => {
        sendAIMessage('I want to book this time slot');
    }, 500);
}

function updateAISuggestions(step, intent) {
    const suggestionsContainer = document.getElementById('aiSuggestions');
    
    let suggestions = [];
    
    switch (step) {
        case 'intent':
            suggestions = [
                '🚽 Toilet is clogged',
                '⚡ Outlet not working', 
                '❄️ AC not cooling',
                '🚰 Leaky faucet'
            ];
            break;
            
        case 'address':
            suggestions = [
                '📍 Use my profile address',
                '🏠 This is my home address',
                '🏢 This is a rental property'
            ];
            break;
            
        case 'scheduling':
            suggestions = [
                '⏰ As soon as possible',
                '📅 Tomorrow morning',
                '🌅 This afternoon'
            ];
            break;
            
        case 'confirmation':
            suggestions = [
                '✅ Yes, book it!',
                '📝 Add special instructions',
                '💳 How do I pay?'
            ];
            break;
            
        default:
            suggestions = [];
    }
    
    suggestionsContainer.innerHTML = '';
    suggestions.forEach(suggestion => {
        const btn = document.createElement('button');
        btn.textContent = suggestion;
        btn.onclick = () => sendAIMessage(suggestion.substring(2)); // Remove emoji
        suggestionsContainer.appendChild(btn);
    });
}

// Voice Recording Functions
async function toggleVoiceRecording() {
    const voiceBtn = document.getElementById('aiVoiceBtn');
    
    if (!isRecording) {
        await startVoiceRecording();
        voiceBtn.classList.add('recording');
        voiceBtn.innerHTML = '<i class="fas fa-stop"></i>';
    } else {
        await stopVoiceRecording();
        voiceBtn.classList.remove('recording');
        voiceBtn.innerHTML = '<i class="fas fa-microphone"></i>';
    }
}

async function startVoiceRecording() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        
        mediaRecorder = new MediaRecorder(stream);
        const audioChunks = [];
        
        mediaRecorder.ondataavailable = (event) => {
            audioChunks.push(event.data);
        };
        
        mediaRecorder.onstop = async () => {
            const audioBlob = new Blob(audioChunks, { type: 'audio/wav' });
            await processVoiceRecording(audioBlob);
            
            // Stop all tracks to release microphone
            stream.getTracks().forEach(track => track.stop());
        };
        
        mediaRecorder.start();
        isRecording = true;
        
        // Show recording indicator
        addMessageToChat('🎤 Recording... Click stop when finished', 'assistant');
        
    } catch (error) {
        console.error('Voice recording error:', error);
        addMessageToChat('Sorry, I couldn\'t access your microphone. Please check permissions.', 'assistant');
    }
}

async function stopVoiceRecording() {
    if (mediaRecorder && isRecording) {
        mediaRecorder.stop();
        isRecording = false;
    }
}

async function processVoiceRecording(audioBlob) {
    try {
        // Convert audio to text (simplified - would need speech recognition service)
        addMessageToChat('🎧 Processing your voice message...', 'assistant');
        
        // For demo purposes, we'll simulate voice transcription
        setTimeout(() => {
            const demoTranscript = 'My toilet is clogged and I need help today';
            addMessageToChat(`Voice message: "${demoTranscript}"`, 'user');
            
            // Process the transcript through AI
            sendAIMessage(demoTranscript);
        }, 2000);
        
    } catch (error) {
        console.error('Voice processing error:', error);
        addMessageToChat('Sorry, I couldn\'t process your voice message. Please try typing instead.', 'assistant');
    }
}

// WebSocket Functions for Real-time Updates
function initializeWebSocket() {
    if (!currentUser || websocket) return;
    
    try {
        const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${wsProtocol}//${window.location.host}/ws?token=${btoa(JSON.stringify({ userId: currentUser.user.id, role: currentUser.user.role, exp: Date.now() + 86400000 }))}`;
        
        websocket = new WebSocket(wsUrl);
        
        websocket.onopen = () => {
            console.log('WebSocket connected');
            showRealTimeIndicator('Connected to real-time updates');
        };
        
        websocket.onmessage = (event) => {
            const message = JSON.parse(event.data);
            handleWebSocketMessage(message);
        };
        
        websocket.onclose = () => {
            console.log('WebSocket disconnected');
            websocket = null;
            
            // Attempt to reconnect after 5 seconds
            setTimeout(initializeWebSocket, 5000);
        };
        
        websocket.onerror = (error) => {
            console.error('WebSocket error:', error);
        };
        
    } catch (error) {
        console.error('WebSocket initialization error:', error);
    }
}

function handleWebSocketMessage(message) {
    switch (message.type) {
        case 'booking_update':
            handleBookingUpdate(message);
            break;
            
        case 'dispatch_update':
            handleDispatchUpdate(message);
            break;
            
        case 'chat_message':
            handleChatMessage(message);
            break;
            
        case 'location_update':
            handleLocationUpdate(message);
            break;
            
        default:
            console.log('Unknown WebSocket message:', message);
    }
}

function handleBookingUpdate(message) {
    showRealTimeIndicator(`Booking #${message.booking_id} updated: ${message.data.update_type}`);
    
    // Update UI if we're viewing this booking
    if (window.location.pathname.includes('dashboard')) {
        // Refresh booking data
        loadCustomerBookings();
    }
}

function handleDispatchUpdate(message) {
    const status = message.data.status;
    const statusText = {
        'offered': 'Finding pro for your job',
        'accepted': 'Pro accepted your job',
        'declined': 'Looking for another pro',
        'timeout': 'Reassigning to another pro'
    }[status] || status;
    
    showRealTimeIndicator(`Job update: ${statusText}`);
}

function handleChatMessage(message) {
    // Handle real-time chat messages if chat is open
    console.log('New chat message:', message.data);
}

function handleLocationUpdate(message) {
    showRealTimeIndicator(`Pro is ${message.data.eta_minutes} minutes away`);
}

function showRealTimeIndicator(text) {
    const indicator = document.querySelector('.real-time-indicator') || createRealTimeIndicator();
    indicator.textContent = text;
    indicator.classList.add('show');
    
    // Hide after 5 seconds
    setTimeout(() => {
        indicator.classList.remove('show');
    }, 5000);
}

function createRealTimeIndicator() {
    const indicator = document.createElement('div');
    indicator.className = 'real-time-indicator';
    document.body.appendChild(indicator);
    return indicator;
}