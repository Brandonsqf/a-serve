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
    
    // Ensure AI booking button works
    setupAIBookingButton();
    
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

// Set up AI booking button specifically
function setupAIBookingButton() {
    const aiBookingBtn = document.querySelector('.ai-booking-btn');
    if (aiBookingBtn) {
        // Remove any existing event listeners
        aiBookingBtn.onclick = null;
        
        // Add click event listener
        aiBookingBtn.addEventListener('click', function(e) {
            e.preventDefault();
            console.log('AI Booking button clicked!');
            showAIBooking();
        });
        
        // Also ensure the onclick attribute works
        aiBookingBtn.onclick = function(e) {
            e.preventDefault();
            console.log('AI Booking onclick triggered!');
            showAIBooking();
        };
        
        console.log('AI Booking button setup completed');
    } else {
        console.error('AI Booking button not found!');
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
            
            // Check for onboarding needs before redirecting
            setTimeout(() => {
                const dashboardUrl = currentUser.user.role === 'pro' ? '/pro-dashboard' : '/dashboard';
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
            
            // Show onboarding for new users, then redirect
            setTimeout(() => {
                showWelcomeFlow();
                const dashboardUrl = currentUser.user.role === 'pro' ? '/pro-dashboard' : '/dashboard';
                setTimeout(() => {
                    window.location.href = dashboardUrl;
                }, 2000);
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
    
    // Check if user needs onboarding
    showWelcomeFlow();
    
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
    if (modal) {
        modal.style.display = 'block';
        console.log('Modal displayed:', modal.id);
        
        // Ensure modal is properly styled and positioned
        modal.style.position = 'fixed';
        modal.style.zIndex = '9999';
        modal.style.left = '0';
        modal.style.top = '0';
        modal.style.width = '100%';
        modal.style.height = '100%';
        modal.style.backgroundColor = 'rgba(0,0,0,0.5)';
        
        // Focus on the modal for accessibility
        const firstInput = modal.querySelector('input, button');
        if (firstInput) {
            setTimeout(() => firstInput.focus(), 100);
        }
    } else {
        console.error('Modal element is null or undefined');
    }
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
    // Enhanced error display with icon
    alert('🚨 Error: ' + message);
}

function showSuccess(message) {
    // Enhanced success display with icon
    alert('✅ Success: ' + message);
}

// Load customer statistics for dashboard overview
async function loadCustomerStats() {
    try {
        const response = await axios.get('/api/bookings/stats');
        if (response.data.success) {
            const stats = response.data.data;
            document.getElementById('activeBookings').textContent = stats.active || 0;
            document.getElementById('completedJobs').textContent = stats.completed || 0;
        }
    } catch (error) {
        console.error('Error loading customer stats:', error);
        // Show default values if API fails
        document.getElementById('activeBookings').textContent = '0';
        document.getElementById('completedJobs').textContent = '0';
    }
}

async function loadServiceHistory() {
    try {
        const response = await axios.get('/api/bookings/history');
        if (response.data.success) {
            renderServiceHistory(response.data.data);
        } else {
            showError('Failed to load service history');
        }
    } catch (error) {
        console.error('Error loading service history:', error);
        document.getElementById('historyList').innerHTML = `
            <div class="empty-state">
                <i class="fas fa-history"></i>
                <h3>No service history</h3>
                <p>Your completed services will appear here</p>
            </div>
        `;
    }
}

function renderServiceHistory(history) {
    const container = document.getElementById('historyList');
    if (!container) return;
    
    if (history.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-history"></i>
                <h3>No service history</h3>
                <p>Your completed services will appear here</p>
            </div>
        `;
        return;
    }
    
    let html = '<div class="history-list">';
    history.forEach(booking => {
        html += `
            <div class="history-card">
                <div class="history-header">
                    <h3><i class="fas fa-wrench mr-2"></i>${booking.service_name}</h3>
                    <span class="completion-date">${dayjs(booking.completed_at).format('MMM DD, YYYY')}</span>
                </div>
                <div class="history-details">
                    <p><i class="fas fa-map-marker-alt mr-2"></i>${booking.service_address_line1}, ${booking.service_city}</p>
                    <p><i class="fas fa-user mr-2"></i>Pro: ${booking.pro_name}</p>
                    <p><i class="fas fa-dollar-sign mr-2"></i>Total: $${booking.total_amount}</p>
                    ${booking.customer_rating ? `<div class="rating"><i class="fas fa-star"></i> ${booking.customer_rating}/5</div>` : ''}
                </div>
                <div class="history-actions">
                    <button class="btn btn-ghost" onclick="viewBookingDetails(${booking.id})">View Details</button>
                    <button class="btn btn-primary" onclick="rebookService(${booking.service_item_id})">Book Again</button>
                </div>
            </div>
        `;
    });
    html += '</div>';
    
    container.innerHTML = html;
}

async function loadProfileForm() {
    const container = document.getElementById('profileForm');
    if (!container) return;
    
    const profile = currentUser.profile || {};
    
    container.innerHTML = `
        <form id="customerProfileForm" class="profile-form">
            <div class="form-section">
                <h3><i class="fas fa-user mr-2"></i>Personal Information</h3>
                <div class="form-row">
                    <div class="form-group">
                        <label>First Name *</label>
                        <input type="text" name="first_name" value="${profile.first_name || ''}" required>
                    </div>
                    <div class="form-group">
                        <label>Last Name *</label>
                        <input type="text" name="last_name" value="${profile.last_name || ''}" required>
                    </div>
                </div>
                <div class="form-group">
                    <label>Phone Number</label>
                    <input type="tel" name="phone" value="${currentUser.user.phone || ''}">
                </div>
            </div>
            
            <div class="form-section">
                <h3><i class="fas fa-home mr-2"></i>Address Information</h3>
                <div class="form-group">
                    <label>Address Line 1</label>
                    <input type="text" name="address_line1" value="${profile.address_line1 || ''}">
                </div>
                <div class="form-group">
                    <label>Address Line 2</label>
                    <input type="text" name="address_line2" value="${profile.address_line2 || ''}">
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>City</label>
                        <input type="text" name="city" value="${profile.city || ''}">
                    </div>
                    <div class="form-group">
                        <label>State</label>
                        <input type="text" name="state" value="${profile.state || ''}">
                    </div>
                    <div class="form-group">
                        <label>ZIP Code</label>
                        <input type="text" name="zip_code" value="${profile.zip_code || ''}">
                    </div>
                </div>
            </div>
            
            <div class="form-actions">
                <button type="submit" class="btn btn-primary">
                    <i class="fas fa-save mr-2"></i>Save Changes
                </button>
            </div>
        </form>
    `;
    
    // Set up form submission
    document.getElementById('customerProfileForm').addEventListener('submit', handleProfileUpdate);
}

async function loadActiveJobs() {
    try {
        const response = await axios.get('/api/bookings/pro/active');
        if (response.data.success) {
            renderActiveJobs(response.data.data);
        } else {
            showError('Failed to load active jobs');
        }
    } catch (error) {
        console.error('Error loading active jobs:', error);
        document.getElementById('activeJobsList').innerHTML = `
            <div class="empty-state">
                <i class="fas fa-briefcase"></i>
                <h3>No active jobs</h3>
                <p>New jobs will appear here when customers book your services</p>
            </div>
        `;
    }
}

function renderActiveJobs(jobs) {
    const container = document.getElementById('activeJobsList');
    if (!container) return;
    
    if (jobs.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-briefcase"></i>
                <h3>No active jobs</h3>
                <p>New jobs will appear here when customers book your services</p>
                <div class="availability-reminder">
                    <p><i class="fas fa-lightbulb mr-2"></i>Make sure your availability is turned on to receive jobs!</p>
                </div>
            </div>
        `;
        return;
    }
    
    let html = '<div class="jobs-list">';
    jobs.forEach(job => {
        html += `
            <div class="job-card job-status-${job.status}">
                <div class="job-header">
                    <h3><i class="fas fa-wrench mr-2"></i>${job.service_name}</h3>
                    <span class="status-badge status-${job.status}">${job.status.toUpperCase()}</span>
                </div>
                <div class="job-details">
                    <p><i class="fas fa-user mr-2"></i>Customer: ${job.customer_name}</p>
                    <p><i class="fas fa-map-marker-alt mr-2"></i>${job.service_address_line1}, ${job.service_city}</p>
                    <p><i class="fas fa-calendar mr-2"></i>Scheduled: ${dayjs(job.scheduled_at).format('MMM DD, YYYY h:mm A')}</p>
                    <p><i class="fas fa-dollar-sign mr-2"></i>Diagnostic Fee: $${job.diagnostic_fee}</p>
                    ${job.issue_description ? `<p><i class="fas fa-clipboard-list mr-2"></i>${job.issue_description}</p>` : ''}
                </div>
                <div class="job-actions">
                    ${job.status === 'assigned' ? `<button class="btn btn-primary" onclick="acceptJob(${job.id})">Accept Job</button>` : ''}
                    ${job.status === 'accepted' ? `<button class="btn btn-primary" onclick="startJob(${job.id})">Start Job</button>` : ''}
                    ${job.status === 'in_progress' ? `<button class="btn btn-success" onclick="completeJob(${job.id})">Complete Job</button>` : ''}
                    <button class="btn btn-ghost" onclick="viewJobDetails(${job.id})">View Details</button>
                    <button class="btn btn-ghost" onclick="contactCustomer(${job.customer_id})">Contact Customer</button>
                </div>
            </div>
        `;
    });
    html += '</div>';
    
    container.innerHTML = html;
}

async function loadJobHistory() {
    try {
        const response = await axios.get('/api/bookings/pro/history');
        if (response.data.success) {
            renderJobHistory(response.data.data);
        } else {
            showError('Failed to load job history');
        }
    } catch (error) {
        console.error('Error loading job history:', error);
        document.getElementById('jobHistoryList').innerHTML = `
            <div class="empty-state">
                <i class="fas fa-history"></i>
                <h3>No job history</h3>
                <p>Completed jobs will appear here</p>
            </div>
        `;
    }
}

function renderJobHistory(jobs) {
    const container = document.getElementById('jobHistoryList');
    if (!container) return;
    
    if (jobs.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-history"></i>
                <h3>No job history</h3>
                <p>Completed jobs will appear here</p>
            </div>
        `;
        return;
    }
    
    let html = '<div class="job-history-list">';
    jobs.forEach(job => {
        html += `
            <div class="job-history-card">
                <div class="job-header">
                    <h3><i class="fas fa-wrench mr-2"></i>${job.service_name}</h3>
                    <span class="completion-date">${dayjs(job.completed_at).format('MMM DD, YYYY')}</span>
                </div>
                <div class="job-details">
                    <p><i class="fas fa-user mr-2"></i>Customer: ${job.customer_name}</p>
                    <p><i class="fas fa-map-marker-alt mr-2"></i>${job.service_address_line1}, ${job.service_city}</p>
                    <p><i class="fas fa-dollar-sign mr-2"></i>Earnings: $${job.pro_earnings}</p>
                    ${job.pro_rating ? `<div class="rating"><i class="fas fa-star"></i> ${job.pro_rating}/5</div>` : ''}
                </div>
                <div class="job-actions">
                    <button class="btn btn-ghost" onclick="viewJobDetails(${job.id})">View Details</button>
                </div>
            </div>
        `;
    });
    html += '</div>';
    
    container.innerHTML = html;
}

async function loadEarnings() {
    try {
        const response = await axios.get('/api/bookings/pro/earnings');
        if (response.data.success) {
            renderEarnings(response.data.data);
        } else {
            showError('Failed to load earnings data');
        }
    } catch (error) {
        console.error('Error loading earnings:', error);
        document.getElementById('earningsData').innerHTML = `
            <div class="empty-state">
                <i class="fas fa-dollar-sign"></i>
                <h3>No earnings data</h3>
                <p>Complete jobs to start earning</p>
            </div>
        `;
    }
}

function renderEarnings(earnings) {
    const container = document.getElementById('earningsData');
    if (!container) return;
    
    container.innerHTML = `
        <div class="earnings-overview">
            <div class="earnings-stats">
                <div class="stat-card">
                    <h3><i class="fas fa-calendar-week mr-2"></i>This Week</h3>
                    <div class="stat-number">$${earnings.thisWeek || '0.00'}</div>
                </div>
                <div class="stat-card">
                    <h3><i class="fas fa-calendar-alt mr-2"></i>This Month</h3>
                    <div class="stat-number">$${earnings.thisMonth || '0.00'}</div>
                </div>
                <div class="stat-card">
                    <h3><i class="fas fa-chart-line mr-2"></i>Total Earned</h3>
                    <div class="stat-number">$${earnings.total || '0.00'}</div>
                </div>
            </div>
            
            <div class="earnings-details">
                <h3><i class="fas fa-list mr-2"></i>Recent Payments</h3>
                <div class="payments-list">
                    ${earnings.recentPayments && earnings.recentPayments.length > 0 ? 
                        earnings.recentPayments.map(payment => `
                            <div class="payment-item">
                                <div class="payment-info">
                                    <span class="service-name">${payment.service_name}</span>
                                    <span class="payment-date">${dayjs(payment.date).format('MMM DD, YYYY')}</span>
                                </div>
                                <div class="payment-amount">+$${payment.amount}</div>
                            </div>
                        `).join('') : 
                        '<p class="no-payments">No recent payments</p>'
                    }
                </div>
            </div>
            
            <div class="payout-info">
                <h3><i class="fas fa-credit-card mr-2"></i>Payout Information</h3>
                <p>Earnings are automatically paid out weekly on Fridays via Stripe Connect.</p>
                <button class="btn btn-secondary" onclick="managePayout()">Manage Payout Method</button>
            </div>
        </div>
    `;
}

async function loadProProfileForm() {
    const container = document.getElementById('proProfileForm');
    if (!container) return;
    
    const profile = currentUser.profile || {};
    
    container.innerHTML = `
        <form id="proProfileUpdateForm" class="profile-form">
            <div class="form-section">
                <h3><i class="fas fa-user mr-2"></i>Personal Information</h3>
                <div class="form-row">
                    <div class="form-group">
                        <label>First Name *</label>
                        <input type="text" name="first_name" value="${profile.first_name || ''}" required>
                    </div>
                    <div class="form-group">
                        <label>Last Name *</label>
                        <input type="text" name="last_name" value="${profile.last_name || ''}" required>
                    </div>
                </div>
                <div class="form-group">
                    <label>Phone Number</label>
                    <input type="tel" name="phone" value="${currentUser.user.phone || ''}">
                </div>
            </div>
            
            <div class="form-section">
                <h3><i class="fas fa-building mr-2"></i>Business Information</h3>
                <div class="form-group">
                    <label>Company Name</label>
                    <input type="text" name="company_name" value="${profile.company_name || ''}">
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>License Number *</label>
                        <input type="text" name="license_number" value="${profile.license_number || ''}" required>
                    </div>
                    <div class="form-group">
                        <label>License State *</label>
                        <input type="text" name="license_state" value="${profile.license_state || ''}" required>
                    </div>
                </div>
            </div>
            
            <div class="form-section">
                <h3><i class="fas fa-map-marker-alt mr-2"></i>Service Area</h3>
                <div class="form-group">
                    <label>Business Address</label>
                    <input type="text" name="business_address" value="${profile.business_address || ''}">
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>City</label>
                        <input type="text" name="city" value="${profile.city || ''}">
                    </div>
                    <div class="form-group">
                        <label>State</label>
                        <input type="text" name="state" value="${profile.state || ''}">
                    </div>
                    <div class="form-group">
                        <label>ZIP Code</label>
                        <input type="text" name="zip_code" value="${profile.zip_code || ''}">
                    </div>
                </div>
                <div class="form-group">
                    <label>Service Radius (miles)</label>
                    <input type="number" name="service_radius_miles" value="${profile.service_radius_miles || 25}" min="1" max="100">
                </div>
            </div>
            
            <div class="form-actions">
                <button type="submit" class="btn btn-primary">
                    <i class="fas fa-save mr-2"></i>Save Changes
                </button>
            </div>
        </form>
    `;
    
    // Set up form submission
    document.getElementById('proProfileUpdateForm').addEventListener('submit', handleProfileUpdate);
}

async function loadDocuments() {
    const container = document.getElementById('documentsSection');
    if (!container) return;
    
    container.innerHTML = `
        <div class="documents-overview">
            <div class="verification-status">
                <h3><i class="fas fa-shield-check mr-2"></i>Verification Status</h3>
                <div class="status-grid">
                    <div class="status-item">
                        <i class="fas fa-id-card"></i>
                        <span>Identity Verified</span>
                        <span class="status-badge status-verified">✓</span>
                    </div>
                    <div class="status-item">
                        <i class="fas fa-certificate"></i>
                        <span>License Verified</span>
                        <span class="status-badge status-pending">Pending</span>
                    </div>
                    <div class="status-item">
                        <i class="fas fa-shield-alt"></i>
                        <span>Insurance Verified</span>
                        <span class="status-badge status-pending">Pending</span>
                    </div>
                    <div class="status-item">
                        <i class="fas fa-user-check"></i>
                        <span>Background Check</span>
                        <span class="status-badge status-pending">Pending</span>
                    </div>
                </div>
            </div>
            
            <div class="document-upload">
                <h3><i class="fas fa-upload mr-2"></i>Upload Documents</h3>
                <div class="upload-sections">
                    <div class="upload-item">
                        <h4>Professional License</h4>
                        <p>Upload a clear photo of your professional license</p>
                        <button class="btn btn-secondary" onclick="uploadDocument('license')">
                            <i class="fas fa-camera mr-2"></i>Upload License
                        </button>
                    </div>
                    <div class="upload-item">
                        <h4>Insurance Certificate</h4>
                        <p>Upload your current liability insurance certificate</p>
                        <button class="btn btn-secondary" onclick="uploadDocument('insurance')">
                            <i class="fas fa-camera mr-2"></i>Upload Insurance
                        </button>
                    </div>
                    <div class="upload-item">
                        <h4>ID Verification</h4>
                        <p>Upload a government-issued photo ID</p>
                        <button class="btn btn-secondary" onclick="uploadDocument('id')">
                            <i class="fas fa-camera mr-2"></i>Upload ID
                        </button>
                    </div>
                </div>
            </div>
            
            <div class="verification-help">
                <h3><i class="fas fa-question-circle mr-2"></i>Need Help?</h3>
                <p>Having trouble with verification? Contact our support team for assistance.</p>
                <button class="btn btn-ghost" onclick="contactSupport()">
                    <i class="fas fa-envelope mr-2"></i>Contact Support
                </button>
            </div>
        </div>
    `;
}

function uploadDocument(type) {
    showSuccess(`Document upload for ${type} coming soon!`);
}

function contactSupport() {
    showSuccess('Support contact coming soon!');
}

function viewBookingDetails(bookingId) {
    // Open modal with booking details
    showBookingDetailsModal(bookingId);
}

async function showBookingDetailsModal(bookingId) {
    try {
        const response = await axios.get(`/api/bookings/${bookingId}`);
        if (response.data.success) {
            const booking = response.data.data;
            
            const modal = document.createElement('div');
            modal.className = 'modal';
            modal.style.display = 'block';
            modal.innerHTML = `
                <div class="modal-content booking-details-modal">
                    <span class="close" onclick="this.closest('.modal').remove()">&times;</span>
                    <h2><i class="fas fa-info-circle mr-2"></i>Booking Details</h2>
                    <div class="booking-info">
                        <div class="info-section">
                            <h3><i class="fas fa-wrench mr-2"></i>Service Information</h3>
                            <p><strong>Service:</strong> ${booking.service_name}</p>
                            <p><strong>Status:</strong> <span class="status-badge status-${booking.status}">${booking.status.toUpperCase()}</span></p>
                            <p><strong>Booking Date:</strong> ${dayjs(booking.created_at).format('MMM DD, YYYY h:mm A')}</p>
                            ${booking.scheduled_at ? `<p><strong>Scheduled:</strong> ${dayjs(booking.scheduled_at).format('MMM DD, YYYY h:mm A')}</p>` : ''}
                        </div>
                        
                        <div class="info-section">
                            <h3><i class="fas fa-map-marker-alt mr-2"></i>Location</h3>
                            <p>${booking.service_address_line1}</p>
                            ${booking.service_address_line2 ? `<p>${booking.service_address_line2}</p>` : ''}
                            <p>${booking.service_city}, ${booking.service_state} ${booking.service_zip_code}</p>
                        </div>
                        
                        <div class="info-section">
                            <h3><i class="fas fa-dollar-sign mr-2"></i>Pricing</h3>
                            <p><strong>Diagnostic Fee:</strong> $${booking.diagnostic_fee}</p>
                            ${booking.service_fee ? `<p><strong>Service Fee:</strong> $${booking.service_fee}</p>` : ''}
                            ${booking.total_amount ? `<p><strong>Total:</strong> $${booking.total_amount}</p>` : ''}
                        </div>
                        
                        ${booking.issue_description ? `
                            <div class="info-section">
                                <h3><i class="fas fa-clipboard-list mr-2"></i>Issue Description</h3>
                                <p>${booking.issue_description}</p>
                            </div>
                        ` : ''}
                        
                        ${currentUser.user.role === 'customer' && booking.pro_name ? `
                            <div class="info-section">
                                <h3><i class="fas fa-user mr-2"></i>Professional</h3>
                                <p><strong>Name:</strong> ${booking.pro_name}</p>
                                ${booking.pro_phone ? `<p><strong>Phone:</strong> ${booking.pro_phone}</p>` : ''}
                            </div>
                        ` : ''}
                    </div>
                    
                    <div class="modal-actions">
                        ${booking.status === 'pending' || booking.status === 'scheduled' ? 
                            `<button class="btn btn-danger" onclick="cancelBooking(${booking.id})">Cancel Booking</button>` : ''}
                        <button class="btn btn-secondary" onclick="this.closest('.modal').remove()">Close</button>
                    </div>
                </div>
            `;
            
            document.body.appendChild(modal);
        }
    } catch (error) {
        console.error('Error loading booking details:', error);
        showError('Failed to load booking details');
    }
}

async function cancelBooking(bookingId) {
    if (!confirm('Are you sure you want to cancel this booking? This action cannot be undone.')) {
        return;
    }
    
    try {
        const response = await axios.post(`/api/bookings/${bookingId}/cancel`);
        if (response.data.success) {
            showSuccess('Booking cancelled successfully');
            // Refresh the current dashboard section
            if (currentUser.user.role === 'customer') {
                loadCustomerBookings();
            } else {
                loadActiveJobs();
            }
            // Close any open modals
            document.querySelectorAll('.modal').forEach(modal => modal.remove());
        } else {
            showError(response.data.error || 'Failed to cancel booking');
        }
    } catch (error) {
        console.error('Error cancelling booking:', error);
        showError('Failed to cancel booking');
    }
}

async function updateProAvailability(isAvailable) {
    try {
        const response = await axios.post('/api/pro/availability', { available: isAvailable });
        if (response.data.success) {
            showSuccess(`Availability ${isAvailable ? 'enabled' : 'disabled'}`);
        } else {
            showError('Failed to update availability');
            // Revert toggle on failure
            document.getElementById('availabilityToggle').checked = !isAvailable;
        }
    } catch (error) {
        console.error('Error updating availability:', error);
        showError('Failed to update availability');
        // Revert toggle on failure
        document.getElementById('availabilityToggle').checked = !isAvailable;
    }
}

function showProfile() {
    if (currentUser.user.role === 'customer') {
        showDashboard('profile');
    } else {
        showProDashboard('profile');
    }
}

// Profile update handler
async function handleProfileUpdate(event) {
    event.preventDefault();
    
    const submitBtn = event.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Saving...';
    
    try {
        const formData = new FormData(event.target);
        const profileData = Object.fromEntries(formData.entries());
        
        const response = await axios.post('/api/profile/update', profileData);
        if (response.data.success) {
            currentUser.profile = { ...currentUser.profile, ...profileData };
            showSuccess('Profile updated successfully');
        } else {
            showError(response.data.error || 'Failed to update profile');
        }
    } catch (error) {
        console.error('Error updating profile:', error);
        showError('Failed to update profile');
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="fas fa-save mr-2"></i>Save Changes';
    }
}

// Utility function to rebook a service
function rebookService(serviceItemId) {
    // Pre-select the service and show booking flow
    showBookingFlow(null, serviceItemId);
}

// Job management functions for pros
async function acceptJob(jobId) {
    try {
        const response = await axios.post(`/api/bookings/${jobId}/accept`);
        if (response.data.success) {
            showSuccess('Job accepted successfully');
            loadActiveJobs();
        } else {
            showError(response.data.error || 'Failed to accept job');
        }
    } catch (error) {
        console.error('Error accepting job:', error);
        showError('Failed to accept job');
    }
}

async function startJob(jobId) {
    try {
        const response = await axios.post(`/api/bookings/${jobId}/start`);
        if (response.data.success) {
            showSuccess('Job started successfully');
            loadActiveJobs();
        } else {
            showError(response.data.error || 'Failed to start job');
        }
    } catch (error) {
        console.error('Error starting job:', error);
        showError('Failed to start job');
    }
}

async function completeJob(jobId) {
    // Show completion form
    showJobCompletionModal(jobId);
}

function showJobCompletionModal(jobId) {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.style.display = 'block';
    modal.innerHTML = `
        <div class="modal-content job-completion-modal">
            <span class="close" onclick="this.closest('.modal').remove()">&times;</span>
            <h2><i class="fas fa-check-circle mr-2"></i>Complete Job</h2>
            <form id="jobCompletionForm">
                <div class="form-group">
                    <label>Service Fee *</label>
                    <input type="number" name="service_fee" step="0.01" min="0" required placeholder="Enter the service fee">
                </div>
                <div class="form-group">
                    <label>Work Summary</label>
                    <textarea name="work_summary" rows="4" placeholder="Describe what was done..."></textarea>
                </div>
                <div class="form-group">
                    <label>Parts Used (optional)</label>
                    <textarea name="parts_used" rows="2" placeholder="List any parts or materials used..."></textarea>
                </div>
                <div class="form-actions">
                    <button type="submit" class="btn btn-success">
                        <i class="fas fa-check mr-2"></i>Complete Job
                    </button>
                    <button type="button" class="btn btn-secondary" onclick="this.closest('.modal').remove()">Cancel</button>
                </div>
            </form>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // Handle form submission
    document.getElementById('jobCompletionForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const formData = new FormData(e.target);
        const completionData = Object.fromEntries(formData.entries());
        
        try {
            const response = await axios.post(`/api/bookings/${jobId}/complete`, completionData);
            if (response.data.success) {
                showSuccess('Job completed successfully');
                loadActiveJobs();
                modal.remove();
            } else {
                showError(response.data.error || 'Failed to complete job');
            }
        } catch (error) {
            console.error('Error completing job:', error);
            showError('Failed to complete job');
        }
    });
}

function viewJobDetails(jobId) {
    viewBookingDetails(jobId);
}

function contactCustomer(customerId) {
    // Open messaging/contact modal
    showSuccess('Contact feature coming soon!');
}

function managePayout() {
    // Open payout management modal
    showSuccess('Payout management coming soon!');
}

// Welcome/Onboarding flow for new users
function showWelcomeFlow() {
    if (!currentUser) return;
    
    // Check if user needs onboarding
    const needsOnboarding = !currentUser.profile || 
        !currentUser.profile.first_name || 
        !currentUser.profile.last_name ||
        (currentUser.user.role === 'customer' && !currentUser.profile.zip_code) ||
        (currentUser.user.role === 'pro' && !currentUser.profile.license_number);
    
    if (needsOnboarding) {
        showOnboardingModal();
    }
}

function showOnboardingModal() {
    const modal = document.createElement('div');
    modal.className = 'modal onboarding-modal';
    modal.style.display = 'block';
    
    const isCustomer = currentUser.user.role === 'customer';
    
    modal.innerHTML = `
        <div class="modal-content">
            <div class="onboarding-header">
                <h2><i class="fas fa-star mr-2"></i>Welcome to A-Serve!</h2>
                <p>Let's complete your profile to get started</p>
            </div>
            <form id="onboardingForm" class="onboarding-form">
                <div class="form-section">
                    <h3><i class="fas fa-user mr-2"></i>Personal Information</h3>
                    <div class="form-row">
                        <div class="form-group">
                            <label>First Name *</label>
                            <input type="text" name="first_name" value="${currentUser.profile?.first_name || ''}" required>
                        </div>
                        <div class="form-group">
                            <label>Last Name *</label>
                            <input type="text" name="last_name" value="${currentUser.profile?.last_name || ''}" required>
                        </div>
                    </div>
                </div>
                
                ${isCustomer ? `
                    <div class="form-section">
                        <h3><i class="fas fa-home mr-2"></i>Service Location</h3>
                        <div class="form-group">
                            <label>ZIP Code *</label>
                            <input type="text" name="zip_code" value="${currentUser.profile?.zip_code || ''}" required placeholder="Where do you need services?">
                        </div>
                    </div>
                ` : `
                    <div class="form-section">
                        <h3><i class="fas fa-tools mr-2"></i>Professional Information</h3>
                        <div class="form-group">
                            <label>Company Name</label>
                            <input type="text" name="company_name" value="${currentUser.profile?.company_name || ''}" placeholder="Your business name">
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label>License Number *</label>
                                <input type="text" name="license_number" value="${currentUser.profile?.license_number || ''}" required>
                            </div>
                            <div class="form-group">
                                <label>License State *</label>
                                <input type="text" name="license_state" value="${currentUser.profile?.license_state || ''}" required>
                            </div>
                        </div>
                        <div class="form-group">
                            <label>Service ZIP Code *</label>
                            <input type="text" name="zip_code" value="${currentUser.profile?.zip_code || ''}" required placeholder="Where do you provide services?">
                        </div>
                    </div>
                `}
                
                <div class="form-actions">
                    <button type="submit" class="btn btn-primary">
                        <i class="fas fa-check mr-2"></i>Complete Setup
                    </button>
                </div>
            </form>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // Handle onboarding form submission
    document.getElementById('onboardingForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const formData = new FormData(e.target);
        const profileData = Object.fromEntries(formData.entries());
        
        try {
            const response = await axios.post('/api/profile/update', profileData);
            if (response.data.success) {
                currentUser.profile = { ...currentUser.profile, ...profileData };
                showSuccess('Profile setup completed!');
                modal.remove();
                
                // Show appropriate next steps
                if (isCustomer) {
                    setTimeout(() => {
                        showSuccess('Ready to book your first service!');
                    }, 1000);
                } else {
                    setTimeout(() => {
                        showSuccess('Profile completed! You can now receive job requests.');
                    }, 1000);
                }
            } else {
                showError(response.data.error || 'Failed to update profile');
            }
        } catch (error) {
            console.error('Error updating profile:', error);
            showError('Failed to complete setup');
        }
    });
}

// Global function for testing
window.testAIBooking = function() {
    console.log('Testing AI Booking...');
    showAIBooking();
};

// Make showAIBooking globally accessible for debugging
window.showAIBooking = showAIBooking;

// AI Booking Functions
function showAIBooking() {
    console.log('showAIBooking() called');
    
    const modal = document.getElementById('aiBookingModal');
    if (!modal) {
        console.error('AI Booking modal not found!');
        alert('AI Booking modal not found. Please refresh the page.');
        return;
    }
    
    console.log('Opening AI Booking modal...');
    showModal(modal);
    
    // Initialize AI chat if not already done
    if (!aiConversation) {
        console.log('Initializing AI chat...');
        initializeAIChat();
    }
    
    // Set up event listeners for AI chat
    console.log('Setting up AI chat listeners...');
    setupAIChatListeners();
    
    console.log('AI Booking modal opened successfully');
}

// Make showAIBooking globally accessible for debugging
window.showAIBooking = showAIBooking;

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