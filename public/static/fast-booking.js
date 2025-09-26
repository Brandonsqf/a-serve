// Ultra-Fast 3-Step Booking Frontend
// Target: <1.5s total booking time (Issue → Time → Confirm)

class FastBooking {
  constructor() {
    this.currentStep = 1;
    this.bookingData = {};
    this.startTime = null;
    this.stepTimes = {};
    
    // Stripe integration
    this.stripe = null;
    this.elements = null;
    this.cardElement = null;
    
    this.initializeStripe();
    this.setupEventListeners();
  }

  async initializeStripe() {
    try {
      // Get Stripe public key
      const response = await axios.get('/api/payments/config');
      if (response.data.success) {
        this.stripe = Stripe(response.data.data.publishable_key);
      }
    } catch (error) {
      console.error('Stripe initialization error:', error);
    }
  }

  setupEventListeners() {
    // Fast booking trigger
    const fastBookBtn = document.getElementById('fastBookBtn');
    if (fastBookBtn) {
      fastBookBtn.addEventListener('click', () => this.startFastBooking());
    }

    // Enter key support for inputs
    document.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && e.target.matches('.fast-input')) {
        this.handleEnterKey(e);
      }
    });
  }

  startFastBooking() {
    this.startTime = Date.now();
    this.stepTimes = {};
    
    const modal = document.getElementById('fastBookingModal');
    if (!modal) {
      this.createFastBookingModal();
    }
    
    this.showStep1();
    document.getElementById('fastBookingModal').style.display = 'block';
  }

  createFastBookingModal() {
    const modalHTML = `
      <div id="fastBookingModal" class="modal">
        <div class="modal-content fast-booking-container">
          <!-- Step Progress Bar -->
          <div class="step-progress">
            <div class="step step-1 active" data-step="1">
              <div class="step-number">1</div>
              <div class="step-label">Issue</div>
            </div>
            <div class="step-line"></div>
            <div class="step step-2" data-step="2">
              <div class="step-number">2</div>
              <div class="step-label">Time</div>
            </div>
            <div class="step-line"></div>
            <div class="step step-3" data-step="3">
              <div class="step-number">3</div>
              <div class="step-label">Confirm</div>
            </div>
          </div>

          <!-- Performance Timer -->
          <div class="performance-timer">
            <i class="fas fa-stopwatch"></i>
            <span id="performanceTimer">0.0s</span>
          </div>

          <!-- Step Content Container -->
          <div id="stepContent" class="step-content">
            <!-- Dynamic content will be inserted here -->
          </div>

          <!-- Close button -->
          <span class="close">&times;</span>
        </div>
      </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    
    // Add event listeners
    document.querySelector('#fastBookingModal .close').addEventListener('click', () => {
      this.closeFastBooking();
    });
    
    // Start performance timer
    this.startPerformanceTimer();
  }

  startPerformanceTimer() {
    this.performanceInterval = setInterval(() => {
      if (this.startTime) {
        const elapsed = (Date.now() - this.startTime) / 1000;
        document.getElementById('performanceTimer').textContent = elapsed.toFixed(1) + 's';
        
        // Color coding for speed
        const timer = document.getElementById('performanceTimer');
        if (elapsed < 1.0) {
          timer.className = 'fast';
        } else if (elapsed < 2.0) {
          timer.className = 'medium';
        } else {
          timer.className = 'slow';
        }
      }
    }, 100);
  }

  showStep1() {
    this.currentStep = 1;
    this.updateStepProgress();
    
    const content = `
      <div class="step1-content">
        <h2>What needs to be fixed?</h2>
        <p class="step-subtitle">Describe your issue in your own words</p>
        
        <div class="issue-input-container">
          <textarea 
            id="issueDescription" 
            class="fast-input issue-textarea" 
            placeholder="E.g., My toilet is clogged and won't flush..."
            maxlength="500"
            autofocus
          ></textarea>
          <div class="char-counter">
            <span id="charCount">0</span>/500
          </div>
        </div>

        <div class="urgency-selector">
          <label>Urgency level:</label>
          <div class="urgency-options">
            <label class="urgency-option">
              <input type="radio" name="urgency" value="standard" checked>
              <div class="urgency-card">
                <div class="urgency-icon">🕐</div>
                <div class="urgency-title">Standard</div>
                <div class="urgency-desc">Next available</div>
              </div>
            </label>
            <label class="urgency-option">
              <input type="radio" name="urgency" value="urgent">
              <div class="urgency-card">
                <div class="urgency-icon">⚡</div>
                <div class="urgency-title">Urgent</div>
                <div class="urgency-desc">Same day (+25%)</div>
              </div>
            </label>
            <label class="urgency-option">
              <input type="radio" name="urgency" value="emergency">
              <div class="urgency-card">
                <div class="urgency-icon">🚨</div>
                <div class="urgency-title">Emergency</div>
                <div class="urgency-desc">ASAP (+50%)</div>
              </div>
            </label>
          </div>
        </div>

        <div class="zip-input-container">
          <input 
            type="text" 
            id="zipCode" 
            class="fast-input zip-input" 
            placeholder="ZIP Code (e.g. 78701)"
            pattern="\\d{5}"
            maxlength="5"
          >
          <button id="getQuoteBtn" class="btn btn-primary btn-large" disabled>
            Get Instant Quote & Times
            <i class="fas fa-arrow-right"></i>
          </button>
        </div>

        <div class="step1-features">
          <div class="feature">
            <i class="fas fa-shield-alt"></i>
            Licensed & insured pros
          </div>
          <div class="feature">
            <i class="fas fa-clock"></i>
            &lt;1.5s booking process
          </div>
          <div class="feature">
            <i class="fas fa-money-back"></i>
            30-day warranty
          </div>
        </div>
      </div>
    `;
    
    document.getElementById('stepContent').innerHTML = content;
    this.setupStep1Listeners();
  }

  setupStep1Listeners() {
    const issueInput = document.getElementById('issueDescription');
    const zipInput = document.getElementById('zipCode');
    const getQuoteBtn = document.getElementById('getQuoteBtn');
    const charCount = document.getElementById('charCount');
    
    // Character counter
    issueInput.addEventListener('input', () => {
      charCount.textContent = issueInput.value.length;
      this.validateStep1();
    });
    
    // ZIP code validation
    zipInput.addEventListener('input', () => {
      zipInput.value = zipInput.value.replace(/\D/g, '').slice(0, 5);
      this.validateStep1();
    });
    
    // Auto-advance on valid ZIP
    zipInput.addEventListener('input', () => {
      if (zipInput.value.length === 5 && issueInput.value.trim().length > 10) {
        setTimeout(() => getQuoteBtn.click(), 500);
      }
    });
    
    // Get quote button
    getQuoteBtn.addEventListener('click', () => this.processStep1());
  }

  validateStep1() {
    const issueInput = document.getElementById('issueDescription');
    const zipInput = document.getElementById('zipCode');
    const getQuoteBtn = document.getElementById('getQuoteBtn');
    
    const issueValid = issueInput.value.trim().length >= 10;
    const zipValid = /^\d{5}$/.test(zipInput.value);
    
    getQuoteBtn.disabled = !(issueValid && zipValid);
    getQuoteBtn.classList.toggle('pulse', issueValid && zipValid);
  }

  async processStep1() {
    const stepStart = Date.now();
    
    try {
      const issueDescription = document.getElementById('issueDescription').value.trim();
      const urgency = document.querySelector('input[name="urgency"]:checked').value;
      const zipCode = document.getElementById('zipCode').value;
      
      // Show loading state
      this.showLoadingStep('Analyzing issue and finding pros...');
      
      const response = await axios.post('/api/fast-booking/intent-quote', {
        issue_description: issueDescription,
        urgency: urgency,
        zip_code: zipCode
      });
      
      if (response.data.success) {
        this.stepTimes.step1 = Date.now() - stepStart;
        this.bookingData = {
          issue_description: issueDescription,
          urgency: urgency,
          zip_code: zipCode,
          service_id: response.data.data.service_id,
          quote: response.data.data.quote,
          availability: response.data.data.availability
        };
        
        this.showStep2();
      } else {
        this.showError('Unable to process your request. Please try again.');
      }
      
    } catch (error) {
      console.error('Step 1 error:', error);
      this.showError('Service temporarily unavailable. Please try again.');
    }
  }

  showStep2() {
    this.currentStep = 2;
    this.updateStepProgress();
    
    const { quote, availability } = this.bookingData;
    
    const content = `
      <div class="step2-content">
        <h2>Choose Your Time</h2>
        <p class="step-subtitle">Select from available time slots</p>
        
        <!-- Quote Summary -->
        <div class="quote-summary">
          <div class="quote-card">
            <div class="service-match">
              <i class="fas fa-check-circle"></i>
              Service matched: <strong>${this.getServiceName()}</strong>
            </div>
            <div class="pricing-row">
              <div class="price-item">
                <span class="price-label">Diagnostic Visit</span>
                <span class="price-value">$${quote.diagnostic_fee}</span>
              </div>
              <div class="price-item">
                <span class="price-label">Service Range</span>
                <span class="price-value">${quote.service_range}</span>
              </div>
              <div class="price-total">
                <span class="price-label">Total Range</span>
                <span class="price-value">${quote.total_range}</span>
              </div>
            </div>
            <div class="urgency-badge urgency-${this.bookingData.urgency}">
              ${quote.urgency_badge} Priority
            </div>
          </div>
        </div>

        <!-- Time Slots -->
        <div class="time-slots">
          <h3>Available Times</h3>
          <div class="slots-grid">
            ${availability.map((slot, index) => `
              <div class="time-slot" data-slot-id="${slot.slot_id}">
                <div class="slot-time">${slot.time}</div>
                <div class="slot-eta">ETA: ${slot.eta_minutes} min</div>
                <div class="slot-pros">${slot.pro_count} pros available</div>
                <div class="slot-rating">
                  <i class="fas fa-star"></i>
                  ${slot.avg_rating.toFixed(1)}
                </div>
                ${index === 0 ? '<div class="slot-badge">Recommended</div>' : ''}
              </div>
            `).join('')}
          </div>
        </div>

        <button id="continueToPaymentBtn" class="btn btn-primary btn-large" disabled>
          Continue to Payment
          <i class="fas fa-arrow-right"></i>
        </button>
      </div>
    `;
    
    document.getElementById('stepContent').innerHTML = content;
    this.setupStep2Listeners();
  }

  setupStep2Listeners() {
    const slots = document.querySelectorAll('.time-slot');
    const continueBtn = document.getElementById('continueToPaymentBtn');
    
    slots.forEach(slot => {
      slot.addEventListener('click', () => {
        slots.forEach(s => s.classList.remove('selected'));
        slot.classList.add('selected');
        continueBtn.disabled = false;
        this.bookingData.selected_slot = slot.dataset.slotId;
      });
    });
    
    continueBtn.addEventListener('click', () => this.processStep2());
  }

  async processStep2() {
    const stepStart = Date.now();
    
    try {
      this.showLoadingStep('Reserving your time slot...');
      
      const response = await axios.post('/api/fast-booking/book-slot', {
        service_id: this.bookingData.service_id,
        zip_code: this.bookingData.zip_code,
        slot_id: this.bookingData.selected_slot,
        urgency: this.bookingData.urgency
      });
      
      if (response.data.success) {
        this.stepTimes.step2 = Date.now() - stepStart;
        this.bookingData.booking_id = response.data.data.booking_id;
        this.bookingData.payment_intent = response.data.data.payment_intent;
        
        this.showStep3();
      } else {
        this.showError('Unable to reserve time slot. Please try again.');
      }
      
    } catch (error) {
      console.error('Step 2 error:', error);
      this.showError('Unable to reserve time slot. Please try again.');
    }
  }

  showStep3() {
    this.currentStep = 3;
    this.updateStepProgress();
    
    const content = `
      <div class="step3-content">
        <h2>Complete Your Booking</h2>
        <p class="step-subtitle">Secure payment to confirm your service</p>
        
        <!-- Booking Summary -->
        <div class="booking-summary">
          <div class="summary-card">
            <h4>Booking Details</h4>
            <div class="summary-item">
              <span>Service:</span>
              <span>${this.getServiceName()}</span>
            </div>
            <div class="summary-item">
              <span>Time Slot:</span>
              <span>${this.getSelectedSlotTime()}</span>
            </div>
            <div class="summary-item">
              <span>Urgency:</span>
              <span>${this.bookingData.urgency.toUpperCase()}</span>
            </div>
            <div class="summary-item total">
              <span>Diagnostic Hold:</span>
              <span>$${this.bookingData.payment_intent.amount}</span>
            </div>
            <div class="payment-note">
              <i class="fas fa-info-circle"></i>
              Only diagnostic fee charged now. Final service cost after completion.
            </div>
          </div>
        </div>

        <!-- Service Address -->
        <div class="address-section">
          <h4>Service Address</h4>
          <div class="address-grid">
            <input type="text" id="streetAddress" class="fast-input" placeholder="Street Address" required>
            <input type="text" id="city" class="fast-input" placeholder="City" required>
            <input type="text" id="state" class="fast-input" placeholder="State" maxlength="2" required>
            <input type="text" id="zipCodeConfirm" class="fast-input" placeholder="ZIP" value="${this.bookingData.zip_code}" readonly>
          </div>
          <textarea id="accessNotes" class="fast-input" placeholder="Access notes (gate code, parking, etc.)" maxlength="500"></textarea>
        </div>

        <!-- Payment -->
        <div class="payment-section">
          <h4>Payment Method</h4>
          <div class="payment-options">
            <!-- Apple Pay / Google Pay -->
            <div class="payment-option wallet-pay">
              <button id="walletPayBtn" class="wallet-pay-btn">
                <i class="fab fa-apple"></i>
                <i class="fab fa-google"></i>
                Pay with Wallet
              </button>
            </div>
            
            <!-- Credit Card -->
            <div class="payment-option card-pay">
              <div id="cardElement" class="card-element">
                <!-- Stripe Elements will mount here -->
              </div>
            </div>
          </div>
        </div>

        <button id="completeBookingBtn" class="btn btn-success btn-large" disabled>
          <i class="fas fa-shield-alt"></i>
          Secure Booking - $${this.bookingData.payment_intent.amount}
          <i class="fas fa-lock"></i>
        </button>

        <div class="security-badges">
          <div class="security-badge">
            <i class="fas fa-shield-alt"></i>
            256-bit SSL
          </div>
          <div class="security-badge">
            <i class="fab fa-cc-stripe"></i>
            Stripe Secure
          </div>
          <div class="security-badge">
            <i class="fas fa-lock"></i>
            PCI Compliant
          </div>
        </div>
      </div>
    `;
    
    document.getElementById('stepContent').innerHTML = content;
    this.setupStep3Listeners();
    this.setupStripeElements();
  }

  setupStep3Listeners() {
    const addressInputs = document.querySelectorAll('.address-grid input[required]');
    const completeBtn = document.getElementById('completeBookingBtn');
    
    // Validate address inputs
    addressInputs.forEach(input => {
      input.addEventListener('input', () => {
        this.validateStep3();
      });
    });
    
    // Complete booking
    completeBtn.addEventListener('click', () => this.processStep3());
  }

  async setupStripeElements() {
    if (!this.stripe) return;
    
    const appearance = {
      theme: 'stripe',
      variables: {
        colorPrimary: '#2563eb',
      }
    };
    
    this.elements = this.stripe.elements({
      clientSecret: this.bookingData.payment_intent.client_secret,
      appearance
    });
    
    this.cardElement = this.elements.create('card');
    this.cardElement.mount('#cardElement');
    
    this.cardElement.on('change', ({error}) => {
      this.validateStep3();
    });
  }

  validateStep3() {
    const streetAddress = document.getElementById('streetAddress').value.trim();
    const city = document.getElementById('city').value.trim();
    const state = document.getElementById('state').value.trim();
    const completeBtn = document.getElementById('completeBookingBtn');
    
    const addressValid = streetAddress && city && state.length === 2;
    
    completeBtn.disabled = !addressValid;
    completeBtn.classList.toggle('pulse', addressValid);
  }

  async processStep3() {
    const stepStart = Date.now();
    
    try {
      this.showLoadingStep('Processing secure payment...');
      
      // Confirm payment with Stripe
      const {error} = await this.stripe.confirmCardPayment(
        this.bookingData.payment_intent.client_secret,
        {
          payment_method: {
            card: this.cardElement
          }
        }
      );
      
      if (error) {
        this.showError('Payment failed: ' + error.message);
        return;
      }
      
      // Complete booking
      const response = await axios.post('/api/fast-booking/confirm', {
        booking_id: this.bookingData.booking_id,
        payment_intent_id: this.bookingData.payment_intent.client_secret.split('_secret_')[0],
        service_address: {
          street: document.getElementById('streetAddress').value,
          city: document.getElementById('city').value,
          state: document.getElementById('state').value,
          zip_code: document.getElementById('zipCodeConfirm').value
        },
        access_notes: document.getElementById('accessNotes').value
      });
      
      if (response.data.success) {
        this.stepTimes.step3 = Date.now() - stepStart;
        this.showSuccess(response.data.data);
      } else {
        this.showError('Unable to complete booking. Please contact support.');
      }
      
    } catch (error) {
      console.error('Step 3 error:', error);
      this.showError('Unable to process payment. Please try again.');
    }
  }

  showSuccess(bookingData) {
    const totalTime = Date.now() - this.startTime;
    clearInterval(this.performanceInterval);
    
    const content = `
      <div class="success-content">
        <div class="success-icon">
          <i class="fas fa-check-circle"></i>
        </div>
        <h2>Booking Confirmed!</h2>
        <p class="success-subtitle">Your pro is being notified and will contact you soon</p>
        
        <div class="booking-details">
          <div class="detail-item">
            <span class="detail-label">Booking ID:</span>
            <span class="detail-value">#${bookingData.booking_id}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">ETA to Contact:</span>
            <span class="detail-value">${bookingData.dispatch_eta}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">Support:</span>
            <span class="detail-value">${bookingData.support_phone}</span>
          </div>
        </div>

        <div class="performance-stats">
          <div class="stat">
            <div class="stat-value">${(totalTime / 1000).toFixed(1)}s</div>
            <div class="stat-label">Total Time</div>
          </div>
          <div class="stat">
            <div class="stat-value">${(this.stepTimes.step1 / 1000).toFixed(1)}s</div>
            <div class="stat-label">Quote Speed</div>
          </div>
          <div class="stat">
            <div class="stat-value">${(this.stepTimes.step2 / 1000).toFixed(1)}s</div>
            <div class="stat-label">Slot Reserved</div>
          </div>
          <div class="stat">
            <div class="stat-value">${(this.stepTimes.step3 / 1000).toFixed(1)}s</div>
            <div class="stat-label">Payment</div>
          </div>
        </div>

        <div class="success-actions">
          <button class="btn btn-primary" onclick="window.open('${bookingData.tracking_url}', '_blank')">
            <i class="fas fa-map-marker-alt"></i>
            Track Progress
          </button>
          <button class="btn btn-secondary" onclick="fastBooking.closeFastBooking()">
            <i class="fas fa-times"></i>
            Close
          </button>
        </div>
      </div>
    `;
    
    document.getElementById('stepContent').innerHTML = content;
    
    // Update progress to show all complete
    document.querySelectorAll('.step').forEach(step => {
      step.classList.add('completed');
    });
  }

  showLoadingStep(message) {
    const content = `
      <div class="loading-content">
        <div class="loading-spinner">
          <i class="fas fa-spinner fa-spin"></i>
        </div>
        <h3>${message}</h3>
        <div class="loading-dots">
          <span></span>
          <span></span>
          <span></span>
        </div>
      </div>
    `;
    
    document.getElementById('stepContent').innerHTML = content;
  }

  showError(message) {
    const content = `
      <div class="error-content">
        <div class="error-icon">
          <i class="fas fa-exclamation-triangle"></i>
        </div>
        <h3>Oops! Something went wrong</h3>
        <p>${message}</p>
        <button class="btn btn-primary" onclick="fastBooking.goBack()">
          <i class="fas fa-arrow-left"></i>
          Try Again
        </button>
      </div>
    `;
    
    document.getElementById('stepContent').innerHTML = content;
  }

  updateStepProgress() {
    document.querySelectorAll('.step').forEach((step, index) => {
      const stepNum = index + 1;
      if (stepNum < this.currentStep) {
        step.classList.add('completed');
        step.classList.remove('active');
      } else if (stepNum === this.currentStep) {
        step.classList.add('active');
        step.classList.remove('completed');
      } else {
        step.classList.remove('active', 'completed');
      }
    });
  }

  getServiceName() {
    const serviceNames = {
      1: 'Toilet Repair',
      2: 'Faucet Repair',
      5: 'Electrical Outlet',
      9: 'HVAC Service',
      13: 'General Handyman'
    };
    return serviceNames[this.bookingData.service_id] || 'Home Repair Service';
  }

  getSelectedSlotTime() {
    if (!this.bookingData.availability || !this.bookingData.selected_slot) return 'Selected';
    
    const slot = this.bookingData.availability.find(s => s.slot_id === this.bookingData.selected_slot);
    return slot ? slot.time : 'Selected Time';
  }

  goBack() {
    if (this.currentStep > 1) {
      if (this.currentStep === 2) {
        this.showStep1();
      } else if (this.currentStep === 3) {
        this.showStep2();
      }
    }
  }

  handleEnterKey(e) {
    if (e.target.id === 'issueDescription' || e.target.id === 'zipCode') {
      const btn = document.getElementById('getQuoteBtn');
      if (!btn.disabled) btn.click();
    }
  }

  closeFastBooking() {
    document.getElementById('fastBookingModal').style.display = 'none';
    if (this.performanceInterval) {
      clearInterval(this.performanceInterval);
    }
  }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  window.fastBooking = new FastBooking();
});