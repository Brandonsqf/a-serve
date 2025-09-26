import Stripe from 'stripe';
import { PaymentIntent, StripeConnect, EnhancedBindings } from '../types';

export class PaymentService {
  private stripe: Stripe;

  constructor(secretKey: string) {
    this.stripe = new Stripe(secretKey, {
      apiVersion: '2024-06-20' as any
    });
  }

  async createPaymentIntent(
    amount: number, 
    currency: string = 'usd',
    metadata: any
  ): Promise<PaymentIntent | null> {
    try {
      const paymentIntent = await this.stripe.paymentIntents.create({
        amount: Math.round(amount * 100), // Convert to cents
        currency: currency,
        automatic_payment_methods: {
          enabled: true,
        },
        payment_method_options: {
          // Enable Apple Pay
          us_bank_account: {
            verification_method: 'automatic'
          },
          // Configure cards for Apple Pay/Google Pay
          card: {
            request_three_d_secure: 'automatic'
          }
        },
        capture_method: 'manual', // Hold funds until service completion
        metadata: metadata,
        description: `A-Serve booking #${metadata.booking_id || 'unknown'}`
      });

      return {
        id: paymentIntent.id,
        client_secret: paymentIntent.client_secret!,
        amount: amount,
        currency: currency,
        status: paymentIntent.status,
        metadata: metadata
      };

    } catch (error) {
      console.error('Payment intent creation error:', error);
      return null;
    }
  }

  async capturePayment(paymentIntentId: string, finalAmount?: number): Promise<boolean> {
    try {
      const captureParams: Stripe.PaymentIntentCaptureParams = {};
      
      if (finalAmount) {
        captureParams.amount_to_capture = Math.round(finalAmount * 100);
      }

      await this.stripe.paymentIntents.capture(paymentIntentId, captureParams);
      return true;

    } catch (error) {
      console.error('Payment capture error:', error);
      return false;
    }
  }

  async refundPayment(
    paymentIntentId: string, 
    amount?: number, 
    reason?: 'duplicate' | 'fraudulent' | 'requested_by_customer'
  ): Promise<boolean> {
    try {
      const refundParams: Stripe.RefundCreateParams = {
        payment_intent: paymentIntentId
      };

      if (amount) {
        refundParams.amount = Math.round(amount * 100);
      }

      if (reason) {
        refundParams.reason = reason;
      }

      await this.stripe.refunds.create(refundParams);
      return true;

    } catch (error) {
      console.error('Payment refund error:', error);
      return false;
    }
  }

  async createConnectedAccount(
    email: string, 
    businessInfo: {
      business_name: string;
      first_name: string;
      last_name: string;
      phone?: string;
      address?: {
        line1: string;
        city: string;
        state: string;
        postal_code: string;
      };
    }
  ): Promise<string | null> {
    try {
      const account = await this.stripe.accounts.create({
        type: 'express',
        email: email,
        business_type: 'individual',
        individual: {
          first_name: businessInfo.first_name,
          last_name: businessInfo.last_name,
          email: email,
          phone: businessInfo.phone,
          address: businessInfo.address
        },
        business_profile: {
          name: businessInfo.business_name,
          product_description: 'Home repair and maintenance services'
        },
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true }
        }
      });

      return account.id;

    } catch (error) {
      console.error('Connected account creation error:', error);
      return null;
    }
  }

  async createAccountLink(accountId: string, refreshUrl: string, returnUrl: string): Promise<string | null> {
    try {
      const accountLink = await this.stripe.accountLinks.create({
        account: accountId,
        refresh_url: refreshUrl,
        return_url: returnUrl,
        type: 'account_onboarding'
      });

      return accountLink.url;

    } catch (error) {
      console.error('Account link creation error:', error);
      return null;
    }
  }

  async getConnectedAccountStatus(accountId: string): Promise<StripeConnect | null> {
    try {
      const account = await this.stripe.accounts.retrieve(accountId);

      return {
        account_id: account.id,
        charges_enabled: account.charges_enabled,
        payouts_enabled: account.payouts_enabled,
        requirements: {
          currently_due: account.requirements?.currently_due || [],
          eventually_due: account.requirements?.eventually_due || [],
          past_due: account.requirements?.past_due || []
        }
      };

    } catch (error) {
      console.error('Account status check error:', error);
      return null;
    }
  }

  async transferToPro(
    amount: number,
    proAccountId: string,
    metadata: {
      booking_id: string;
      pro_id: string;
      gross_amount: number;
      platform_fee: number;
    }
  ): Promise<string | null> {
    try {
      const transfer = await this.stripe.transfers.create({
        amount: Math.round(amount * 100), // Net amount after fees
        currency: 'usd',
        destination: proAccountId,
        metadata: metadata,
        description: `A-Serve payout for booking #${metadata.booking_id}`
      });

      return transfer.id;

    } catch (error) {
      console.error('Pro transfer error:', error);
      return null;
    }
  }

  async verifyPaymentIntent(paymentIntentId: string): Promise<boolean> {
    try {
      const paymentIntent = await this.stripe.paymentIntents.retrieve(paymentIntentId);
      return paymentIntent.status === 'requires_confirmation' || paymentIntent.status === 'succeeded';
    } catch (error) {
      console.error('Payment intent verification error:', error);
      return false;
    }
  }

  async handleWebhook(
    payload: string, 
    signature: string, 
    webhookSecret: string,
    env: EnhancedBindings
  ): Promise<void> {
    try {
      const event = this.stripe.webhooks.constructEvent(payload, signature, webhookSecret);

      switch (event.type) {
        case 'payment_intent.succeeded':
          await this.handlePaymentSuccess(event.data.object as Stripe.PaymentIntent, env);
          break;
          
        case 'payment_intent.payment_failed':
          await this.handlePaymentFailure(event.data.object as Stripe.PaymentIntent, env);
          break;
          
        case 'account.updated':
          await this.handleAccountUpdate(event.data.object as Stripe.Account, env);
          break;
          
        case 'transfer.created':
          await this.handleTransferCreated(event.data.object as Stripe.Transfer, env);
          break;

        default:
          console.log(`Unhandled event type: ${event.type}`);
      }

    } catch (error) {
      console.error('Webhook handling error:', error);
      throw error;
    }
  }

  private async handlePaymentSuccess(paymentIntent: Stripe.PaymentIntent, env: EnhancedBindings): Promise<void> {
    const bookingId = paymentIntent.metadata.booking_id;
    
    if (bookingId) {
      await env.DB.prepare(`
        UPDATE bookings 
        SET payment_status = 'captured',
            stripe_payment_intent_id = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(paymentIntent.id, bookingId).run();
    }
  }

  private async handlePaymentFailure(paymentIntent: Stripe.PaymentIntent, env: EnhancedBindings): Promise<void> {
    const bookingId = paymentIntent.metadata.booking_id;
    
    if (bookingId) {
      await env.DB.prepare(`
        UPDATE bookings 
        SET payment_status = 'failed',
            status = 'cancelled',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(bookingId).run();
    }
  }

  private async handleAccountUpdate(account: Stripe.Account, env: EnhancedBindings): Promise<void> {
    // Update pro profile with account status
    await env.DB.prepare(`
      UPDATE pro_profiles 
      SET stripe_connect_id = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE stripe_connect_id = ?
    `).bind(account.id, account.id).run();
  }

  private async handleTransferCreated(transfer: Stripe.Transfer, env: EnhancedBindings): Promise<void> {
    const bookingId = transfer.metadata?.booking_id;
    const proId = transfer.metadata?.pro_id;
    
    if (bookingId && proId) {
      // Record payout in database
      await env.DB.prepare(`
        INSERT INTO payouts (
          booking_id, pro_id, gross_amount, platform_fee, 
          stripe_fee, net_amount, stripe_transfer_id, 
          status, processed_at
        )
        VALUES (?, ?, ?, ?, 0, ?, ?, 'completed', CURRENT_TIMESTAMP)
      `).bind(
        bookingId,
        proId,
        parseFloat(transfer.metadata.gross_amount),
        parseFloat(transfer.metadata.platform_fee),
        transfer.amount / 100, // Convert from cents
        transfer.id
      ).run();
    }
  }

  async getPaymentMethods(customerId: string): Promise<Stripe.PaymentMethod[]> {
    try {
      const paymentMethods = await this.stripe.paymentMethods.list({
        customer: customerId,
        type: 'card'
      });

      return paymentMethods.data;

    } catch (error) {
      console.error('Payment methods retrieval error:', error);
      return [];
    }
  }

  async createCustomer(email: string, name?: string, phone?: string): Promise<string | null> {
    try {
      const customer = await this.stripe.customers.create({
        email: email,
        name: name,
        phone: phone
      });

      return customer.id;

    } catch (error) {
      console.error('Customer creation error:', error);
      return null;
    }
  }
}