// Fast 3-Step Booking - Simplified Implementation
// Target: Issue → Time → Confirm in <1.5s total

let fastBookingData = {
  currentStep: 1,
  serviceId: null,
  selectedSlot: null,
  quote: null,
  availability: [],
  bookingId: null,
  startTime: null
};

// Initialize when DOM loads
document.addEventListener('DOMContentLoaded', function() {
  const fastBookBtn = document.getElementById('fastBookBtn');
  if (fastBookBtn) {
    fastBookBtn.addEventListener('click', showFastBookModal);
  }
});

function showFastBookModal() {
  console.log('showFastBookModal called');
  
  // Create modal if it doesn't exist
  if (!document.getElementById('fastBookModal')) {
    console.log('Creating fast book modal...');
    createFastBookModal();
  }
  
  resetFastBooking();
  const modal = document.getElementById('fastBookModal');
  
  if (!modal) {
    alert('Fast booking modal could not be created. Please refresh the page.');
    return;
  }
  
  console.log('Showing fast book modal');
  showModal(modal);
  goToStep(1);
}

// Fallback function if showModal doesn't exist
function showModal(modal) {
  if (modal) {
    modal.style.display = 'block';
  }
}

function resetFastBooking() {
  fastBookingData = {
    currentStep: 1,
    serviceId: null,
    selectedSlot: null,
    quote: null,
    availability: [],
    bookingId: null,
    startTime: performance.now()
  };
  updateProgressIndicator();
}

function createFastBookModal() {
  const modalHTML = `
    <div id="fastBookModal" class="modal">
      <div class="modal-content fast-booking-modal">
        <div class="modal-header">
          <h2><i class="fas fa-rocket text-yellow-500"></i> Fast Booking</h2>
          <span class="close">&times;</span>
        </div>
        
        <div class="progress-container">
          <div class="progress-bar">
            <div id="progressBar" class="progress-fill" style="width: 33%"></div>
          </div>
          <div class="step-indicators">
            <span id="step1Indicator" class="step-indicator active">
              <i class="fas fa-clipboard-list mr-1"></i>1. Issue
            </span>
            <span id="step2Indicator" class="step-indicator">
              <i class="fas fa-clock mr-1"></i>2. Time
            </span>
            <span id="step3Indicator" class="step-indicator">
              <i class="fas fa-credit-card mr-1"></i>3. Confirm
            </span>
          </div>
        </div>

        <!-- Step 1: Issue -->
        <div id="step1" class="step-content active">
          <h3><i class="fas fa-wrench mr-2 text-blue-600"></i>What needs to be fixed?</h3>
          <textarea id="issueInput" placeholder="Describe your issue (e.g., toilet is clogged, faucet leaking...)" class="w-full p-3 border rounded-lg" rows="3"></textarea>
          
          <div class="mt-4">
            <label class="block mb-2">
              <i class="fas fa-map-marker-alt mr-1 text-red-500"></i>ZIP Code:
            </label>
            <input id="zipInput" type="text" placeholder="12345" maxlength="5" class="w-32 p-2 border rounded text-center">
          </div>
          
          <div class="mt-4">
            <label class="block mb-2">
              <i class="fas fa-tachometer-alt mr-1 text-orange-500"></i>Urgency:
            </label>
            <select id="urgencySelect" class="p-2 border rounded">
              <option value="standard"><i class="fas fa-clock"></i> Standard (within 2 hours)</option>
              <option value="urgent"><i class="fas fa-clock"></i> Urgent (within 1 hour)</option>
              <option value="emergency"><i class="fas fa-exclamation-triangle"></i> Emergency (ASAP)</option>
            </select>
          </div>
          
          <button id="getQuoteBtn" onclick="handleStep1()" class="btn btn-primary w-full mt-6" disabled>
            <i class="fas fa-search mr-2"></i>Get Instant Quote & Times
          </button>
          
          <div class="quick-examples mt-4">
            <p class="text-sm text-gray-600 mb-2">
              <i class="fas fa-lightbulb mr-1 text-yellow-500"></i>Quick examples:
            </p>
            <div class="flex flex-wrap gap-2">
              <button onclick="fillExample('Toilet clogged and won\\'t flush')" class="example-btn">
                <i class="fas fa-toilet mr-1"></i>Toilet
              </button>
              <button onclick="fillExample('Kitchen faucet dripping')" class="example-btn">
                <i class="fas fa-faucet mr-1"></i>Faucet
              </button>
              <button onclick="fillExample('Electrical outlet not working')" class="example-btn">
                <i class="fas fa-plug mr-1"></i>Outlet
              </button>
              <button onclick="fillExample('AC not cooling properly')" class="example-btn">
                <i class="fas fa-snowflake mr-1"></i>AC
              </button>
            </div>
          </div>
        </div>

        <!-- Step 2: Time Selection -->
        <div id="step2" class="step-content">
          <h3><i class="fas fa-calendar-alt mr-2 text-green-600"></i>Choose your time</h3>
          <div id="quoteDisplay" class="quote-card mb-4"></div>
          <div id="slotsContainer" class="slots-grid"></div>
          
          <div class="step-buttons mt-6">
            <button onclick="goToStep(1)" class="btn btn-secondary">
              <i class="fas fa-arrow-left"></i> Back
            </button>
            <button id="selectSlotBtn" onclick="handleStep2()" class="btn btn-primary" disabled>
              Continue to Payment
            </button>
          </div>
        </div>

        <!-- Step 3: Payment -->
        <div id="step3" class="step-content">
          <h3><i class="fas fa-shield-alt mr-2 text-blue-600"></i>Confirm booking & payment</h3>
          
          <div class="booking-summary mb-4">
            <div id="finalSummary"></div>
          </div>
          
          <div class="customer-form mb-4">
            <div class="grid grid-cols-2 gap-3 mb-3">
              <input id="firstName" type="text" placeholder="First Name" class="form-input">
              <input id="lastName" type="text" placeholder="Last Name" class="form-input">
            </div>
            <div class="grid grid-cols-2 gap-3 mb-3">
              <input id="email" type="email" placeholder="Email" class="form-input">
              <input id="phone" type="tel" placeholder="Phone" class="form-input">
            </div>
          </div>
          
          <div class="address-form mb-4">
            <h4 class="font-semibold mb-2">
              <i class="fas fa-home mr-1 text-blue-500"></i>Service Address
            </h4>
            <input id="address" type="text" placeholder="Street Address" class="form-input mb-3">
            <div class="grid grid-cols-3 gap-3">
              <input id="city" type="text" placeholder="City" class="form-input">
              <input id="state" type="text" placeholder="State" class="form-input">
              <input id="serviceZip" type="text" placeholder="ZIP" class="form-input">
            </div>
          </div>
          
          <div class="step-buttons mt-6">
            <button onclick="goToStep(2)" class="btn btn-secondary">
              <i class="fas fa-arrow-left"></i> Back
            </button>
            <button id="confirmBtn" onclick="handleStep3()" class="btn btn-primary">
              Confirm Booking
            </button>
          </div>
        </div>

        <!-- Loading -->
        <div id="loadingState" class="loading-overlay hidden">
          <div class="text-center">
            <div class="relative">
              <i class="fas fa-cog fa-spin text-4xl text-blue-500 mb-4"></i>
              <i class="fas fa-bolt absolute top-0 left-1/2 transform -translate-x-1/2 text-yellow-500 text-lg animate-pulse"></i>
            </div>
            <p id="loadingText" class="font-semibold text-gray-700">
              <i class="fas fa-clock mr-2 text-orange-500"></i>Processing...
            </p>
          </div>
        </div>
      </div>
    </div>
  `;
  
  document.body.insertAdjacentHTML('beforeend', modalHTML);
  
  // Set up input validation
  const issueInput = document.getElementById('issueInput');
  const zipInput = document.getElementById('zipInput');
  
  function validateStep1() {
    const issue = issueInput.value.trim();
    const zip = zipInput.value.trim();
    const isValid = issue.length >= 10 && zip.length === 5;
    document.getElementById('getQuoteBtn').disabled = !isValid;
  }
  
  if (issueInput) issueInput.addEventListener('input', validateStep1);
  if (zipInput) zipInput.addEventListener('input', validateStep1);
}

function goToStep(stepNum) {
  console.log('Going to step:', stepNum);
  
  // Hide all steps
  document.querySelectorAll('.step-content').forEach(step => {
    step.classList.remove('active');
  });
  
  // Show target step
  document.getElementById(`step${stepNum}`).classList.add('active');
  
  // Update progress
  fastBookingData.currentStep = stepNum;
  updateProgressIndicator();
}

function updateProgressIndicator() {
  const progress = (fastBookingData.currentStep / 3) * 100;
  document.getElementById('progressBar').style.width = progress + '%';
  
  // Update step indicators
  for (let i = 1; i <= 3; i++) {
    const indicator = document.getElementById(`step${i}Indicator`);
    indicator.classList.remove('active', 'completed');
    
    if (i < fastBookingData.currentStep) {
      indicator.classList.add('completed');
    } else if (i === fastBookingData.currentStep) {
      indicator.classList.add('active');
    }
  }
}

function setLoading(show, message = 'Processing...') {
  const overlay = document.getElementById('loadingState');
  const text = document.getElementById('loadingText');
  
  if (overlay) {
    overlay.classList.toggle('hidden', !show);
    if (text) text.textContent = message;
  }
}

function fillExample(text) {
  const input = document.getElementById('issueInput');
  if (input) {
    input.value = text;
    input.dispatchEvent(new Event('input')); // Trigger validation
  }
}

// Step 1: Get Quote
async function handleStep1() {
  const startTime = performance.now();
  setLoading(true, 'Getting instant quote...');
  
  try {
    const response = await axios.post('/api/fast-booking/intent-quote', {
      issue_description: document.getElementById('issueInput').value,
      urgency: document.getElementById('urgencySelect').value,
      zip_code: document.getElementById('zipInput').value
    });
    
    if (response.data.success) {
      fastBookingData.quote = response.data.data.quote;
      fastBookingData.availability = response.data.data.availability;
      fastBookingData.serviceId = response.data.data.service_id;
      
      const duration = performance.now() - startTime;
      console.log(\`Step 1 completed in \${duration.toFixed(0)}ms\`);
      
      // Track performance
      trackPerformance('quote_generation', duration, {
        service_id: fastBookingData.serviceId,
        zip_code: document.getElementById('zipInput').value,
        urgency: document.getElementById('urgencySelect').value
      });
      
      setLoading(false);
      displayQuoteAndSlots();
      goToStep(2);
    } else {
      setLoading(false);
      alert(response.data.error || 'Unable to get quote');
    }
  } catch (error) {
    setLoading(false);
    console.error('Step 1 error:', error);
    alert('Service temporarily unavailable');
  }
}

function displayQuoteAndSlots() {
  // Display quote
  const quoteDisplay = document.getElementById('quoteDisplay');
  if (quoteDisplay && fastBookingData.quote) {
    const quote = fastBookingData.quote;
    quoteDisplay.innerHTML = \`
      <div class="bg-blue-50 p-4 rounded-lg border">
        <h4 class="font-semibold mb-2">
          <i class="fas fa-calculator mr-2 text-blue-600"></i>Service Quote
        </h4>
        <div class="space-y-2 text-sm">
          <div class="flex justify-between">
            <span><i class="fas fa-search mr-1 text-gray-500"></i>Diagnostic Fee:</span>
            <span class="font-semibold text-green-600">$\${quote.diagnostic_fee}</span>
          </div>
          <div class="flex justify-between">
            <span><i class="fas fa-wrench mr-1 text-gray-500"></i>Service Range:</span>
            <span class="font-semibold">\${quote.service_range}</span>
          </div>
          <div class="flex justify-between border-t pt-2">
            <span><i class="fas fa-dollar-sign mr-1 text-green-500"></i>Total Estimate:</span>
            <span class="font-bold text-blue-600">\${quote.total_range}</span>
          </div>
        </div>
      </div>
    \`;
  }
  
  // Display slots
  const slotsContainer = document.getElementById('slotsContainer');
  if (slotsContainer && fastBookingData.availability) {
    const slotsHTML = fastBookingData.availability.map(slot => \`
      <div class="slot-card cursor-pointer p-3 border rounded-lg hover:border-blue-500 transition-colors" 
           data-slot="\${slot.slot_id}" onclick="selectSlot('\${slot.slot_id}')">
        <div class="font-semibold text-gray-800">
          <i class="far fa-clock mr-2 text-blue-500"></i>\${slot.time}
        </div>
        <div class="text-sm text-gray-600">
          <i class="fas fa-users mr-1 text-green-500"></i>\${slot.pro_count} pros available
        </div>
        <div class="text-sm text-gray-600">
          <i class="fas fa-route mr-1 text-orange-500"></i>ETA: \${slot.eta_minutes} min
        </div>
        <div class="text-sm text-green-600 font-medium">
          <i class="fas fa-tag mr-1"></i>\${slot.estimated_cost}
        </div>
      </div>
    \`).join('');
    
    slotsContainer.innerHTML = slotsHTML;
  }
}

function selectSlot(slotId) {
  // Remove previous selection
  document.querySelectorAll('.slot-card').forEach(card => {
    card.classList.remove('border-blue-500', 'bg-blue-50');
  });
  
  // Highlight selected
  const selectedCard = document.querySelector(\`[data-slot="\${slotId}"]\`);
  if (selectedCard) {
    selectedCard.classList.add('border-blue-500', 'bg-blue-50');
    fastBookingData.selectedSlot = slotId;
    document.getElementById('selectSlotBtn').disabled = false;
  }
}

// Step 2: Reserve Slot
async function handleStep2() {
  const startTime = performance.now();
  setLoading(true, 'Reserving time slot...');
  
  try {
    const response = await axios.post('/api/fast-booking/book-slot', {
      service_id: fastBookingData.serviceId,
      zip_code: document.getElementById('zipInput').value,
      slot_id: fastBookingData.selectedSlot,
      urgency: document.getElementById('urgencySelect').value
    });
    
    if (response.data.success) {
      fastBookingData.bookingId = response.data.data.booking_id;
      fastBookingData.paymentIntent = response.data.data.payment_intent;
      
      const duration = performance.now() - startTime;
      console.log(\`Step 2 completed in \${duration.toFixed(0)}ms\`);
      
      // Track performance
      trackPerformance('slot_booking', duration, {
        service_id: fastBookingData.serviceId,
        slot_id: fastBookingData.selectedSlot
      });
      
      setLoading(false);
      displayFinalSummary();
      goToStep(3);
    } else {
      setLoading(false);
      alert(response.data.error || 'Unable to reserve slot');
    }
  } catch (error) {
    setLoading(false);
    console.error('Step 2 error:', error);
    alert('Unable to reserve time slot');
  }
}

function displayFinalSummary() {
  const summaryEl = document.getElementById('finalSummary');
  if (summaryEl) {
    const selectedSlotEl = document.querySelector(\`[data-slot="\${fastBookingData.selectedSlot}"]\`);
    const slotTime = selectedSlotEl ? selectedSlotEl.querySelector('.font-semibold').textContent : 'Selected time';
    
    summaryEl.innerHTML = \`
      <div class="bg-gray-50 p-4 rounded-lg">
        <h4 class="font-semibold mb-3">Booking Summary</h4>
        <div class="space-y-2 text-sm">
          <div><strong>Issue:</strong> \${document.getElementById('issueInput').value.substring(0, 50)}...</div>
          <div><strong>Time:</strong> \${slotTime}</div>
          <div><strong>Diagnostic Fee:</strong> $\${fastBookingData.quote.diagnostic_fee}</div>
          <div class="text-xs text-gray-600 mt-2">
            Only diagnostic fee charged now. Service costs approved before work begins.
          </div>
        </div>
      </div>
    \`;
    
    // Pre-fill ZIP
    document.getElementById('serviceZip').value = document.getElementById('zipInput').value;
  }
}

// Step 3: Confirm Booking with Enhanced Payment
async function handleStep3() {
  const startTime = performance.now();
  setLoading(true, 'Processing payment...');
  
  try {
    // Create payment intent with digital wallet support
    const paymentResponse = await axios.post('/api/payments/create-intent', {
      amount: fastBookingData.quote.diagnostic_fee,
      currency: 'USD',
      booking_id: fastBookingData.bookingId,
      enable_digital_wallets: true
    });

    if (!paymentResponse.data.success) {
      throw new Error('Unable to create payment');
    }

    const { client_secret } = paymentResponse.data.data;

    // Process payment with Stripe (with Apple Pay/Google Pay support)
    const stripe = Stripe('pk_test_demo_stripe_key_replace_with_real');
    
    // Check if Apple Pay or Google Pay is available
    const paymentRequest = stripe.paymentRequest({
      country: 'US',
      currency: 'usd',
      total: {
        label: 'A-Serve Diagnostic Fee',
        amount: fastBookingData.quote.diagnostic_fee * 100
      },
      requestPayerName: true,
      requestPayerEmail: true,
      requestPayerPhone: true,
    });

    // Try digital wallet payment first
    const canMakePayment = await paymentRequest.canMakePayment();
    
    if (canMakePayment && (canMakePayment.applePay || canMakePayment.googlePay)) {
      // Use digital wallet (Apple Pay or Google Pay)
      await processDigitalWalletPayment(paymentRequest, client_secret);
    } else {
      // Fallback to regular card payment
      await processCardPayment(stripe, client_secret);
    }
    
    // Verify payment
    const verifyResponse = await axios.post('/api/payments/verify', {
      payment_intent_id: client_secret,
      booking_id: fastBookingData.bookingId
    });

    if (!verifyResponse.data.success) {
      throw new Error('Payment verification failed');
    }

    // Confirm booking
    const confirmResponse = await axios.post('/api/fast-booking/confirm', {
      booking_id: fastBookingData.bookingId,
      payment_intent_id: client_secret,
      service_address: {
        street: document.getElementById('address').value,
        city: document.getElementById('city').value,
        state: document.getElementById('state').value,
        zip_code: document.getElementById('serviceZip').value
      },
      access_notes: ''
    });
    
    if (confirmResponse.data.success) {
      const duration = performance.now() - startTime;
      const totalTime = performance.now() - fastBookingData.startTime;
      
      console.log(\`Step 3 completed in \${duration.toFixed(0)}ms\`);
      console.log(\`🚀 Total booking time: \${(totalTime / 1000).toFixed(1)} seconds\`);
      
      showSuccess(confirmResponse.data.data, totalTime);
    } else {
      setLoading(false);
      alert(confirmResponse.data.error || 'Unable to confirm booking');
    }
    
  } catch (error) {
    setLoading(false);
    console.error('Step 3 error:', error);
    alert('Payment failed: ' + error.message);
  }
}

// Process digital wallet payment (Apple Pay/Google Pay)
async function processDigitalWalletPayment(paymentRequest, clientSecret) {
  return new Promise((resolve, reject) => {
    paymentRequest.on('paymentmethod', async (ev) => {
      try {
        const stripe = Stripe('pk_test_demo_stripe_key_replace_with_real');
        
        const {error} = await stripe.confirmPayment({
          clientSecret: clientSecret,
          payment_method: ev.paymentMethod.id
        });

        if (error) {
          ev.complete('fail');
          reject(error);
        } else {
          ev.complete('success');
          resolve(true);
        }
      } catch (err) {
        ev.complete('fail');
        reject(err);
      }
    });

    // Show the payment request dialog
    paymentRequest.show().catch(reject);
  });
}

// Process regular card payment
async function processCardPayment(stripe, clientSecret) {
  // For demo purposes, simulate successful card payment
  // In production, you'd collect card details and confirm payment
  return new Promise((resolve) => {
    setTimeout(() => {
      console.log('Card payment processed (simulated)');
      resolve(true);
    }, 1500);
  });
}

function showSuccess(bookingData, totalTime) {
  setLoading(false);
  
  const modalContent = document.querySelector('.fast-booking-modal .modal-content');
  modalContent.innerHTML = \`
    <div class="text-center p-8">
      <div class="text-6xl text-green-500 mb-4">
        <i class="fas fa-check-circle"></i>
      </div>
      <h2 class="text-2xl font-bold mb-2">Booking Confirmed!</h2>
      <p class="text-gray-600 mb-6">Your pro will be dispatched within \${bookingData.dispatch_eta}</p>
      
      <div class="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
        <div class="text-sm space-y-2">
          <div><strong>Booking ID:</strong> #\${bookingData.booking_id}</div>
          <div><strong>Total Time:</strong> \${(totalTime / 1000).toFixed(1)} seconds ⚡</div>
        </div>
      </div>
      
      <div class="space-y-3">
        <button onclick="closeModal(document.getElementById('fastBookModal'))" class="btn btn-primary w-full">
          Close
        </button>
        <p class="text-sm text-gray-500">
          Need help? Call \${bookingData.support_phone}
        </p>
      </div>
    </div>
  \`;
}

// Performance tracking function
async function trackPerformance(eventType, duration, metadata = {}) {
  try {
    await axios.post('/api/analytics/track', {
      event_type: eventType,
      duration_ms: Math.round(duration),
      metadata: {
        ...metadata,
        user_agent: navigator.userAgent,
        step: fastBookingData.currentStep
      },
      success: true
    });
  } catch (error) {
    console.warn('Performance tracking failed:', error);
  }
}

// Enhanced success display with performance metrics
function showSuccess(bookingData, totalTime) {
  setLoading(false);
  
  // Track final completion
  trackPerformance('booking_complete', totalTime, {
    service_id: fastBookingData.serviceId,
    booking_id: fastBookingData.bookingId,
    payment_method: 'digital_wallet_or_card'
  });
  
  const modalContent = document.querySelector('.fast-booking-modal .modal-content');
  modalContent.innerHTML = \`
    <div class="text-center p-8">
      <div class="text-6xl text-green-500 mb-4 animate-bounce">
        <i class="fas fa-check-circle"></i>
      </div>
      <h2 class="text-2xl font-bold mb-2">
        <i class="fas fa-star mr-2 text-yellow-500"></i>Booking Confirmed!
      </h2>
      <p class="text-gray-600 mb-6">
        <i class="fas fa-truck mr-1 text-blue-500"></i>Your pro will be dispatched within \${bookingData.dispatch_eta}
      </p>
      
      <div class="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
        <div class="text-sm space-y-2">
          <div>
            <i class="fas fa-hashtag mr-1 text-blue-500"></i>
            <strong>Booking ID:</strong> #\${bookingData.booking_id}
          </div>
          <div>
            <i class="fas fa-stopwatch mr-1 text-orange-500"></i>
            <strong>Total Time:</strong> \${(totalTime / 1000).toFixed(1)} seconds
          </div>
          <div class="text-xs text-green-600 mt-2">
            <i class="fas \${totalTime < 1500 ? 'fa-trophy' : 'fa-target'} mr-1"></i>
            \${totalTime < 1500 ? '🎯 Beat 1.5s target!' : 'Target: <1.5s for full flow'}
          </div>
        </div>
      </div>
      
      <div class="space-y-3">
        <button onclick="closeModal(document.getElementById('fastBookModal'))" class="btn btn-primary w-full">
          <i class="fas fa-times mr-2"></i>Close
        </button>
        <button onclick="viewAnalytics()" class="btn btn-secondary w-full">
          <i class="fas fa-chart-line mr-2"></i> View Performance Analytics
        </button>
        <p class="text-sm text-gray-500">
          <i class="fas fa-phone mr-1 text-green-500"></i>
          Need help? Call \${bookingData.support_phone}
        </p>
      </div>
    </div>
  \`;
}

// View analytics dashboard
async function viewAnalytics() {
  try {
    const response = await axios.get('/api/analytics/dashboard');
    if (response.data.success) {
      const data = response.data.data;
      alert(\`Performance Dashboard:
📊 Avg Quote Time: \${data.performance.avg_quote_time}ms (Target: 1500ms)
📈 Success Rate: \${data.performance.success_rate}% (Target: 95%)
🎯 Total Bookings Today: \${data.performance.total_bookings}
\${data.alerts.length > 0 ? '⚠️ Alerts: ' + data.alerts.join(', ') : '✅ All targets met!'}\`);
    }
  } catch (error) {
    console.error('Analytics error:', error);
  }
}

// Make functions globally available
window.showFastBookModal = showFastBookModal;
window.goToStep = goToStep;
window.fillExample = fillExample;
window.selectSlot = selectSlot;
window.handleStep1 = handleStep1;
window.handleStep2 = handleStep2;
window.handleStep3 = handleStep3;
window.viewAnalytics = viewAnalytics;