import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { EnhancedBindings, PaymentIntent, ApiResponse, User } from '../types';
import { PaymentService } from '../services/payment';
import { requireAuth, requireRole } from '../utils/auth';
import { findBookingById, findCustomerProfileByUserId, findProProfileByUserId } from '../utils/database';

const payments = new Hono<{ Bindings: EnhancedBindings }>();

// Validation schemas
const createPaymentIntentSchema = z.object({
  booking_id: z.number().positive('Booking ID is required'),
  amount: z.number().positive('Amount must be greater than 0')
});

const capturePaymentSchema = z.object({
  payment_intent_id: z.string().min(1, 'Payment intent ID is required'),
  final_amount: z.number().positive().optional()
});

const refundPaymentSchema = z.object({
  payment_intent_id: z.string().min(1, 'Payment intent ID is required'),
  amount: z.number().positive().optional(),
  reason: z.enum(['duplicate', 'fraudulent', 'requested_by_customer']).optional()
});

// POST /payments/create-intent - Create payment intent for booking
payments.post('/create-intent',
  requireAuth,
  requireRole(['customer', 'admin']),
  zValidator('json', createPaymentIntentSchema),
  async (c) => {
    try {
      const user = c.get('user') as User;
      const { booking_id, amount } = c.req.valid('json');

      // Verify booking belongs to customer
      const booking = await findBookingById(c.env.DB, booking_id);
      if (!booking) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Booking not found'
        }, 404);
      }

      // Verify customer ownership (unless admin)
      if (user.role === 'customer') {
        const customerProfile = await findCustomerProfileByUserId(c.env.DB, user.id);
        if (!customerProfile || booking.customer_id !== customerProfile.id) {
          return c.json<ApiResponse>({
            success: false,
            error: 'Access denied to this booking'
          }, 403);
        }
      }

      // Create payment intent
      const paymentService = new PaymentService(c.env.STRIPE_SECRET_KEY);
      const paymentIntent = await paymentService.createPaymentIntent(
        amount,
        'usd',
        {
          booking_id: booking_id.toString(),
          customer_id: user.id.toString()
        }
      );

      if (!paymentIntent) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Failed to create payment intent'
        }, 500);
      }

      // Update booking with payment intent ID
      await c.env.DB.prepare(`
        UPDATE bookings 
        SET stripe_payment_intent_id = ?, 
            payment_status = 'authorized',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(paymentIntent.id, booking_id).run();

      return c.json<ApiResponse<PaymentIntent>>({
        success: true,
        data: paymentIntent,
        message: 'Payment intent created successfully'
      });

    } catch (error) {
      console.error('Payment intent creation error:', error);
      return c.json<ApiResponse>({
        success: false,
        error: 'Failed to create payment intent'
      }, 500);
    }
  }
);

// POST /payments/capture - Capture authorized payment
payments.post('/capture',
  requireAuth,
  requireRole(['pro', 'admin']),
  zValidator('json', capturePaymentSchema),
  async (c) => {
    try {
      const { payment_intent_id, final_amount } = c.req.valid('json');

      const paymentService = new PaymentService(c.env.STRIPE_SECRET_KEY);
      const success = await paymentService.capturePayment(payment_intent_id, final_amount);

      if (!success) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Failed to capture payment'
        }, 400);
      }

      // Update booking payment status
      await c.env.DB.prepare(`
        UPDATE bookings 
        SET payment_status = 'captured',
            final_total = COALESCE(?, final_total),
            updated_at = CURRENT_TIMESTAMP
        WHERE stripe_payment_intent_id = ?
      `).bind(final_amount || null, payment_intent_id).run();

      return c.json<ApiResponse>({
        success: true,
        message: 'Payment captured successfully'
      });

    } catch (error) {
      console.error('Payment capture error:', error);
      return c.json<ApiResponse>({
        success: false,
        error: 'Failed to capture payment'
      }, 500);
    }
  }
);

// POST /payments/refund - Refund payment
payments.post('/refund',
  requireAuth,
  requireRole(['admin']),
  zValidator('json', refundPaymentSchema),
  async (c) => {
    try {
      const { payment_intent_id, amount, reason } = c.req.valid('json');

      const paymentService = new PaymentService(c.env.STRIPE_SECRET_KEY);
      const success = await paymentService.refundPayment(payment_intent_id, amount, reason);

      if (!success) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Failed to process refund'
        }, 400);
      }

      // Update booking payment status
      await c.env.DB.prepare(`
        UPDATE bookings 
        SET payment_status = 'refunded',
            updated_at = CURRENT_TIMESTAMP
        WHERE stripe_payment_intent_id = ?
      `).bind(payment_intent_id).run();

      return c.json<ApiResponse>({
        success: true,
        message: 'Refund processed successfully'
      });

    } catch (error) {
      console.error('Refund processing error:', error);
      return c.json<ApiResponse>({
        success: false,
        error: 'Failed to process refund'
      }, 500);
    }
  }
);

// POST /payments/connect-account - Create Stripe Connect account for pro
payments.post('/connect-account',
  requireAuth,
  requireRole(['pro']),
  async (c) => {
    try {
      const user = c.get('user') as User;
      const proProfile = await findProProfileByUserId(c.env.DB, user.id);
      
      if (!proProfile) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Pro profile not found'
        }, 404);
      }

      // Check if account already exists
      if (proProfile.stripe_connect_id) {
        const paymentService = new PaymentService(c.env.STRIPE_SECRET_KEY);
        const accountStatus = await paymentService.getConnectedAccountStatus(proProfile.stripe_connect_id);
        
        return c.json<ApiResponse>({
          success: true,
          data: {
            account_id: proProfile.stripe_connect_id,
            status: accountStatus,
            message: 'Connect account already exists'
          }
        });
      }

      // Create new Connect account
      const paymentService = new PaymentService(c.env.STRIPE_SECRET_KEY);
      const accountId = await paymentService.createConnectedAccount(
        user.email,
        {
          business_name: proProfile.company_name,
          first_name: proProfile.first_name,
          last_name: proProfile.last_name,
          // TODO: Add phone and address from profile
        }
      );

      if (!accountId) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Failed to create Connect account'
        }, 500);
      }

      // Update pro profile with account ID
      await c.env.DB.prepare(`
        UPDATE pro_profiles 
        SET stripe_connect_id = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(accountId, proProfile.id).run();

      // Create account link for onboarding
      const accountLink = await paymentService.createAccountLink(
        accountId,
        `${c.env.APP_URL || 'http://localhost:3000'}/pro-dashboard?refresh=true`,
        `${c.env.APP_URL || 'http://localhost:3000'}/pro-dashboard?connected=true`
      );

      return c.json<ApiResponse>({
        success: true,
        data: {
          account_id: accountId,
          onboarding_url: accountLink,
          message: 'Connect account created. Complete onboarding to receive payments.'
        }
      });

    } catch (error) {
      console.error('Connect account creation error:', error);
      return c.json<ApiResponse>({
        success: false,
        error: 'Failed to create Connect account'
      }, 500);
    }
  }
);

// GET /payments/connect-status - Get Connect account status
payments.get('/connect-status',
  requireAuth,
  requireRole(['pro']),
  async (c) => {
    try {
      const user = c.get('user') as User;
      const proProfile = await findProProfileByUserId(c.env.DB, user.id);
      
      if (!proProfile || !proProfile.stripe_connect_id) {
        return c.json<ApiResponse>({
          success: true,
          data: {
            has_account: false,
            message: 'No Connect account found'
          }
        });
      }

      const paymentService = new PaymentService(c.env.STRIPE_SECRET_KEY);
      const accountStatus = await paymentService.getConnectedAccountStatus(proProfile.stripe_connect_id);

      return c.json<ApiResponse>({
        success: true,
        data: {
          has_account: true,
          account_id: proProfile.stripe_connect_id,
          status: accountStatus
        }
      });

    } catch (error) {
      console.error('Connect status check error:', error);
      return c.json<ApiResponse>({
        success: false,
        error: 'Failed to check Connect account status'
      }, 500);
    }
  }
);

// POST /payments/transfer-to-pro - Transfer payment to pro
payments.post('/transfer-to-pro',
  requireAuth,
  requireRole(['admin']), // Only admins can trigger payouts
  zValidator('json', z.object({
    booking_id: z.number().positive('Booking ID is required')
  })),
  async (c) => {
    try {
      const { booking_id } = c.req.valid('json');

      // Get booking and dispatch details
      const bookingData = await c.env.DB.prepare(`
        SELECT b.*, d.pro_id, pp.stripe_connect_id, pp.tier
        FROM bookings b
        JOIN dispatches d ON b.id = d.booking_id
        JOIN pro_profiles pp ON d.pro_id = pp.id
        WHERE b.id = ? AND b.status = 'completed' AND b.payment_status = 'captured'
      `).bind(booking_id).first();

      if (!bookingData) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Booking not found or not ready for payout'
        }, 404);
      }

      if (!bookingData.stripe_connect_id) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Pro has not completed Stripe Connect onboarding'
        }, 400);
      }

      // Calculate earnings breakdown
      const grossAmount = bookingData.final_total || bookingData.diagnostic_fee;
      const platformFee = Math.round(grossAmount * 0.125 * (bookingData.tier === 'gold' ? 0.8 : bookingData.tier === 'silver' ? 0.9 : 1.0));
      const warrantyFee = Math.round(grossAmount * 0.01);
      const netAmount = grossAmount - platformFee - warrantyFee;

      // Transfer to pro
      const paymentService = new PaymentService(c.env.STRIPE_SECRET_KEY);
      const transferId = await paymentService.transferToPro(
        netAmount,
        bookingData.stripe_connect_id,
        {
          booking_id: booking_id.toString(),
          pro_id: bookingData.pro_id.toString(),
          gross_amount: grossAmount,
          platform_fee: platformFee
        }
      );

      if (!transferId) {
        return c.json<ApiResponse>({
          success: false,
          error: 'Failed to transfer payment to pro'
        }, 500);
      }

      return c.json<ApiResponse>({
        success: true,
        data: {
          transfer_id: transferId,
          gross_amount: grossAmount,
          platform_fee: platformFee,
          warranty_fee: warrantyFee,
          net_amount: netAmount
        },
        message: 'Payment transferred to pro successfully'
      });

    } catch (error) {
      console.error('Pro transfer error:', error);
      return c.json<ApiResponse>({
        success: false,
        error: 'Failed to transfer payment to pro'
      }, 500);
    }
  }
);

// POST /payments/webhook - Stripe webhook handler
payments.post('/webhook', async (c) => {
  try {
    const body = await c.req.text();
    const signature = c.req.header('stripe-signature');

    if (!signature) {
      return c.json({ error: 'Missing Stripe signature' }, 400);
    }

    const paymentService = new PaymentService(c.env.STRIPE_SECRET_KEY);
    await paymentService.handleWebhook(body, signature, c.env.STRIPE_WEBHOOK_SECRET, c.env);

    return c.json({ received: true });

  } catch (error) {
    console.error('Webhook error:', error);
    return c.json({ error: 'Webhook processing failed' }, 400);
  }
});

// GET /payments/config - Get client-side payment configuration
payments.get('/config', async (c) => {
  return c.json<ApiResponse>({
    success: true,
    data: {
      publishable_key: c.env.STRIPE_PUBLISHABLE_KEY,
      currency: 'usd',
      country: 'US'
    }
  });
});

export default payments;