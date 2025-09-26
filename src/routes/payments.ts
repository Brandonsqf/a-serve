// Enhanced Payment Routes with Apple Pay/Google Pay Support

import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { PaymentService } from '../services/payment';
import { EnhancedBindings } from '../types';

const payments = new Hono<{ Bindings: EnhancedBindings }>();

// Apple Pay domain verification
payments.get('/.well-known/apple-developer-merchantid-domain-association', (c) => {
  // This file should be served for Apple Pay domain verification
  // In production, you'd place the actual verification file in public/.well-known/
  return c.text('Apple Pay domain verification placeholder');
});

// Get payment configuration (including Apple Pay/Google Pay settings)
payments.get('/config', async (c) => {
  try {
    return c.json({
      success: true,
      data: {
        stripe_publishable_key: c.env.STRIPE_PUBLISHABLE_KEY || 'pk_test_demo',
        apple_pay_enabled: true,
        google_pay_enabled: true,
        supported_countries: ['US'],
        supported_currencies: ['USD'],
        merchant_id: 'merchant.com.aserve.app', // Apple Pay merchant ID
        merchant_name: 'A-Serve',
        google_pay_merchant_id: '12345678901234567890' // Google Pay merchant ID
      }
    });
  } catch (error) {
    return c.json({ success: false, error: 'Configuration not available' }, 500);
  }
});

// Create enhanced payment intent with digital wallet support
const createPaymentSchema = z.object({
  amount: z.number().positive(),
  currency: z.string().default('USD'),
  booking_id: z.union([z.string(), z.number()]),
  payment_method_types: z.array(z.string()).optional(),
  enable_digital_wallets: z.boolean().default(true)
});

payments.post('/create-intent', zValidator('json', createPaymentSchema), async (c) => {
  try {
    const { amount, currency, booking_id, enable_digital_wallets } = c.req.valid('json');
    
    const paymentService = new PaymentService(c.env.STRIPE_SECRET_KEY || 'sk_test_demo');
    
    // Enhanced payment intent with digital wallet support
    const paymentIntent = await paymentService.createPaymentIntent(
      amount,
      currency.toLowerCase(),
      { 
        booking_id: booking_id.toString(),
        type: 'diagnostic_fee',
        digital_wallets_enabled: enable_digital_wallets 
      }
    );

    if (!paymentIntent) {
      return c.json({ success: false, error: 'Unable to create payment intent' }, 500);
    }

    return c.json({
      success: true,
      data: {
        client_secret: paymentIntent.client_secret,
        amount: paymentIntent.amount,
        currency: paymentIntent.currency,
        payment_methods: enable_digital_wallets ? 
          ['card', 'apple_pay', 'google_pay'] : 
          ['card']
      }
    });

  } catch (error) {
    console.error('Payment intent creation error:', error);
    return c.json({ success: false, error: 'Payment processing unavailable' }, 500);
  }
});

// Verify payment for fast booking
const verifyPaymentSchema = z.object({
  payment_intent_id: z.string(),
  booking_id: z.union([z.string(), z.number()])
});

payments.post('/verify', zValidator('json', verifyPaymentSchema), async (c) => {
  try {
    const { payment_intent_id, booking_id } = c.req.valid('json');
    
    const paymentService = new PaymentService(c.env.STRIPE_SECRET_KEY || 'sk_test_demo');
    
    // In a real implementation, you'd verify the payment with Stripe
    // For demo purposes, we'll simulate verification
    const isValid = payment_intent_id.includes('pi_') || payment_intent_id === 'fake_payment_intent';
    
    if (isValid) {
      // Update booking payment status
      await c.env.DB.prepare(`
        UPDATE bookings 
        SET payment_intent_id = ?, payment_status = 'authorized'
        WHERE id = ?
      `).bind(payment_intent_id, booking_id).run();
      
      return c.json({ success: true, verified: true });
    } else {
      return c.json({ success: false, error: 'Payment verification failed' }, 400);
    }

  } catch (error) {
    console.error('Payment verification error:', error);
    return c.json({ success: false, error: 'Unable to verify payment' }, 500);
  }
});

// Capture payment after service completion
const capturePaymentSchema = z.object({
  payment_intent_id: z.string(),
  final_amount: z.number().positive().optional(),
  booking_id: z.union([z.string(), z.number()])
});

payments.post('/capture', zValidator('json', capturePaymentSchema), async (c) => {
  try {
    const { payment_intent_id, final_amount, booking_id } = c.req.valid('json');
    
    const paymentService = new PaymentService(c.env.STRIPE_SECRET_KEY || 'sk_test_demo');
    
    const success = await paymentService.capturePayment(payment_intent_id, final_amount);
    
    if (success) {
      // Update booking status
      await c.env.DB.prepare(`
        UPDATE bookings 
        SET payment_status = 'captured', 
            final_amount = ?,
            status = 'completed'
        WHERE id = ?
      `).bind(final_amount || 0, booking_id).run();
      
      return c.json({ success: true });
    } else {
      return c.json({ success: false, error: 'Payment capture failed' }, 500);
    }

  } catch (error) {
    console.error('Payment capture error:', error);
    return c.json({ success: false, error: 'Unable to capture payment' }, 500);
  }
});

// Refund payment
const refundSchema = z.object({
  payment_intent_id: z.string(),
  amount: z.number().positive().optional(),
  reason: z.string().optional(),
  booking_id: z.union([z.string(), z.number()])
});

payments.post('/refund', zValidator('json', refundSchema), async (c) => {
  try {
    const { payment_intent_id, amount, reason, booking_id } = c.req.valid('json');
    
    const paymentService = new PaymentService(c.env.STRIPE_SECRET_KEY || 'sk_test_demo');
    
    const refund = await paymentService.refundPayment(payment_intent_id, amount, reason);
    
    if (refund) {
      // Update booking status
      await c.env.DB.prepare(`
        UPDATE bookings 
        SET payment_status = 'refunded', 
            status = 'cancelled',
            cancellation_reason = ?
        WHERE id = ?
      `).bind(reason || 'Refunded', booking_id).run();
      
      return c.json({ success: true, refund_id: refund.id });
    } else {
      return c.json({ success: false, error: 'Refund failed' }, 500);
    }

  } catch (error) {
    console.error('Refund error:', error);
    return c.json({ success: false, error: 'Unable to process refund' }, 500);
  }
});

// Stripe webhook handler
payments.post('/webhook', async (c) => {
  try {
    const body = await c.req.text();
    const signature = c.req.header('stripe-signature');
    
    if (!signature) {
      return c.json({ error: 'Missing signature' }, 400);
    }

    // In production, verify the webhook signature
    // const event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
    
    // For demo, just log the webhook
    console.log('Webhook received:', body.substring(0, 100));
    
    return c.json({ received: true });

  } catch (error) {
    console.error('Webhook error:', error);
    return c.json({ error: 'Webhook processing failed' }, 400);
  }
});

// Apple Pay session creation (for web)
payments.post('/apple-pay/session', async (c) => {
  try {
    // In production, you'd create an Apple Pay session
    // This requires Apple Pay merchant certificates
    
    return c.json({
      success: true,
      session: {
        // Mock session data
        merchantIdentifier: 'merchant.com.aserve.app',
        displayName: 'A-Serve',
        initiative: 'web',
        initiativeContext: 'aserve.app'
      }
    });

  } catch (error) {
    console.error('Apple Pay session error:', error);
    return c.json({ success: false, error: 'Apple Pay not available' }, 500);
  }
});

export default payments;