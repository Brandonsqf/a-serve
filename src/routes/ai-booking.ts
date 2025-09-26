import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { 
  EnhancedBindings, 
  AIConversation, 
  AIMessage, 
  AIBookingIntent, 
  User,
  ApiResponse,
  PricingQuote,
  AvailabilitySlot
} from '../types';
import { getAuthenticatedUser } from '../utils/auth';
import { AIBookingService } from '../services/ai';
import { PricingService } from '../services/pricing';
import { AvailabilityService } from '../services/availability';
import { getAllServiceCategories, getServiceItemsByCategory, createBooking, findCustomerProfileByUserId } from '../utils/database';

const aiBooking = new Hono<{ Bindings: EnhancedBindings }>();

// Validation schemas
const chatMessageSchema = z.object({
  message: z.string().min(1, 'Message cannot be empty'),
  conversation_id: z.string().optional()
});

const voiceTranscriptSchema = z.object({
  transcript: z.string().min(1, 'Transcript cannot be empty'),
  conversation_id: z.string().optional(),
  phone_number: z.string().optional()
});

// POST /ai-booking/chat - Process chat message for booking
aiBooking.post('/chat', zValidator('json', chatMessageSchema), async (c) => {
  try {
    const user = await getAuthenticatedUser(c);
    const { message, conversation_id } = c.req.valid('json');
    
    // Initialize AI service
    const aiService = new AIBookingService(c.env.OPENAI_API_KEY);
    const pricingService = new PricingService(c.env);
    const availabilityService = new AvailabilityService(c.env);

    // Get or create conversation
    let conversation = conversation_id ? await getConversation(c.env.KV_SESSIONS, conversation_id) : null;
    
    if (!conversation) {
      conversation = {
        id: uuidv4(),
        customer_id: user?.id,
        messages: [],
        current_step: 'intent',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
    }

    // Add user message to conversation
    const userMessage: AIMessage = {
      id: uuidv4(),
      role: 'user',
      content: message,
      timestamp: new Date().toISOString()
    };
    conversation.messages.push(userMessage);

    // Extract booking intent from message
    const intent = await aiService.extractBookingIntent(message, conversation.extracted_intent);
    
    // Update conversation with extracted intent
    if (intent.confidence > 0.3) {
      conversation.extracted_intent = {
        ...conversation.extracted_intent,
        ...intent
      };
    }

    // Determine next step and generate response
    let aiResponse = '';
    let metadata: any = {};

    switch (conversation.current_step) {
      case 'intent':
        if (intent.confidence > 0.7 && intent.trade) {
          // Move to address collection
          conversation.current_step = 'address';
          aiResponse = await aiService.generateResponse(message, intent, {
            step: 'address',
            customerName: user?.email?.split('@')[0]
          });
        } else {
          // Need more clarification
          aiResponse = await aiService.generateResponse(message, intent, {
            step: 'intent'
          });
        }
        break;

      case 'address':
        // Check if we have enough info to get pricing
        if (conversation.extracted_intent?.trade && conversation.extracted_intent?.service_type) {
          try {
            const quote = await pricingService.getQuoteForIntent(conversation.extracted_intent);
            if (quote) {
              metadata.pricing_quote = quote;
              conversation.current_step = 'scheduling';
              
              aiResponse = await aiService.generateResponse(message, intent, {
                step: 'scheduling',
                pricingQuote: quote,
                customerName: user?.email?.split('@')[0]
              });
            } else {
              aiResponse = "I couldn't find an exact match for that service. Let me help you find the right option.";
              // TODO: Show service selection options
            }
          } catch (error) {
            console.error('Pricing error in AI flow:', error);
            aiResponse = "Let me get you a quote for that service. Can you provide your ZIP code?";
          }
        } else {
          aiResponse = await aiService.generateResponse(message, intent, {
            step: 'address'
          });
        }
        break;

      case 'scheduling':
        // Get availability slots
        if (conversation.extracted_intent?.zip_code) {
          try {
            const quote = metadata.pricing_quote || await pricingService.getQuoteForIntent(conversation.extracted_intent);
            
            if (quote) {
              const slots = await availabilityService.findAvailableSlots(
                quote.service_item_id,
                conversation.extracted_intent.zip_code,
                conversation.extracted_intent.urgency
              );
              
              if (slots.length > 0) {
                metadata.availability_slots = slots;
                conversation.current_step = 'confirmation';
                
                aiResponse = await aiService.generateResponse(message, intent, {
                  step: 'confirmation',
                  availabilitySlots: slots,
                  pricingQuote: quote,
                  customerName: user?.email?.split('@')[0]
                });
              } else {
                aiResponse = "I don't see any available pros in your area right now. Would you like me to check a different time or put you on our waitlist?";
              }
            }
          } catch (error) {
            console.error('Availability error in AI flow:', error);
            aiResponse = "Let me check our pro availability. What's your preferred time for the service?";
          }
        } else {
          aiResponse = "I'll need your ZIP code to find available pros in your area.";
        }
        break;

      case 'confirmation':
        // Handle booking confirmation
        if (message.toLowerCase().includes('confirm') || message.toLowerCase().includes('book')) {
          if (user && user.role === 'customer') {
            const booking = await createBookingFromConversation(c.env, conversation, user.id);
            if (booking) {
              conversation.current_step = 'completed';
              conversation.booking_id = booking.id;
              
              aiResponse = `Perfect! I've created your booking #${booking.id}. You'll receive a confirmation shortly with your pro's details and estimated arrival time.`;
            } else {
              aiResponse = "I'm sorry, there was an issue creating your booking. Please try again or contact our support team.";
            }
          } else {
            aiResponse = "You'll need to sign in to complete your booking. Would you like me to help you create an account?";
          }
        } else {
          aiResponse = await aiService.generateResponse(message, intent, {
            step: 'confirmation',
            customerName: user?.email?.split('@')[0]
          });
        }
        break;

      case 'completed':
        aiResponse = `Your booking #${conversation.booking_id} is all set! Is there anything else I can help you with?`;
        break;
    }

    // Create AI response message
    const assistantMessage: AIMessage = {
      id: uuidv4(),
      role: 'assistant',
      content: aiResponse,
      timestamp: new Date().toISOString(),
      metadata: Object.keys(metadata).length > 0 ? metadata : undefined
    };
    conversation.messages.push(assistantMessage);
    conversation.updated_at = new Date().toISOString();

    // Store updated conversation
    await storeConversation(c.env.KV_SESSIONS, conversation);

    return c.json<ApiResponse>({
      success: true,
      data: {
        conversation_id: conversation.id,
        message: assistantMessage,
        current_step: conversation.current_step,
        extracted_intent: conversation.extracted_intent,
        metadata: metadata
      }
    });

  } catch (error) {
    console.error('AI chat error:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to process chat message'
    }, 500);
  }
});

// POST /ai-booking/voice - Process voice transcript for booking
aiBooking.post('/voice', zValidator('json', voiceTranscriptSchema), async (c) => {
  try {
    const user = await getAuthenticatedUser(c);
    const { transcript, conversation_id, phone_number } = c.req.valid('json');
    
    const aiService = new AIBookingService(c.env.OPENAI_API_KEY);
    
    // Process voice transcript similar to chat
    const intent = await aiService.processVoiceTranscript(transcript);
    
    // Create or update conversation
    let conversation = conversation_id ? await getConversation(c.env.KV_SESSIONS, conversation_id) : null;
    
    if (!conversation) {
      conversation = {
        id: uuidv4(),
        customer_id: user?.id,
        messages: [],
        current_step: 'intent',
        extracted_intent: intent,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
    }

    // Generate appropriate response
    const aiResponse = await aiService.generateResponse(transcript, intent, {
      step: conversation.current_step,
      customerName: phone_number ? `caller ${phone_number.slice(-4)}` : 'there'
    });

    const assistantMessage: AIMessage = {
      id: uuidv4(),
      role: 'assistant',
      content: aiResponse,
      timestamp: new Date().toISOString()
    };
    
    conversation.messages.push({
      id: uuidv4(),
      role: 'user',
      content: transcript,
      timestamp: new Date().toISOString()
    }, assistantMessage);
    
    await storeConversation(c.env.KV_SESSIONS, conversation);

    return c.json<ApiResponse>({
      success: true,
      data: {
        conversation_id: conversation.id,
        response: aiResponse,
        intent: intent,
        current_step: conversation.current_step
      }
    });

  } catch (error) {
    console.error('Voice processing error:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to process voice transcript'
    }, 500);
  }
});

// GET /ai-booking/conversation/:id - Get conversation history
aiBooking.get('/conversation/:id', async (c) => {
  try {
    const conversationId = c.req.param('id');
    const conversation = await getConversation(c.env.KV_SESSIONS, conversationId);
    
    if (!conversation) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Conversation not found'
      }, 404);
    }

    return c.json<ApiResponse>({
      success: true,
      data: conversation
    });

  } catch (error) {
    console.error('Conversation retrieval error:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to retrieve conversation'
    }, 500);
  }
});

// POST /ai-booking/suggest-services - Get AI service suggestions
aiBooking.post('/suggest-services', 
  zValidator('json', z.object({ query: z.string().min(1) })),
  async (c) => {
    try {
      const { query } = c.req.valid('json');
      const aiService = new AIBookingService(c.env.OPENAI_API_KEY);
      
      // Get all available services
      const categories = await getAllServiceCategories(c.env.DB);
      const allServices = [];
      
      for (const category of categories) {
        const items = await getServiceItemsByCategory(c.env.DB, category.id);
        allServices.push(...items);
      }
      
      // Get AI suggestions
      const suggestions = await aiService.suggestServices(query, allServices);
      
      return c.json<ApiResponse>({
        success: true,
        data: suggestions
      });

    } catch (error) {
      console.error('Service suggestion error:', error);
      return c.json<ApiResponse>({
        success: false,
        error: 'Failed to get service suggestions'
      }, 500);
    }
  }
);

// Helper functions
async function getConversation(kv: KVNamespace, conversationId: string): Promise<AIConversation | null> {
  try {
    const data = await kv.get(`conversation:${conversationId}`);
    return data ? JSON.parse(data) : null;
  } catch (error) {
    console.error('Conversation retrieval error:', error);
    return null;
  }
}

async function storeConversation(kv: KVNamespace, conversation: AIConversation): Promise<void> {
  try {
    await kv.put(
      `conversation:${conversation.id}`, 
      JSON.stringify(conversation),
      { expirationTtl: 86400 } // 24 hours
    );
  } catch (error) {
    console.error('Conversation storage error:', error);
  }
}

async function createBookingFromConversation(
  env: EnhancedBindings, 
  conversation: AIConversation, 
  userId: number
): Promise<any> {
  try {
    const intent = conversation.extracted_intent;
    if (!intent) return null;

    // Get customer profile
    const customerProfile = await findCustomerProfileByUserId(env.DB, userId);
    if (!customerProfile) return null;

    // Find service item
    const pricingService = new PricingService(env);
    const quote = await pricingService.getQuoteForIntent(intent);
    if (!quote) return null;

    // Create booking
    const bookingData = {
      customer_id: customerProfile.id,
      service_item_id: quote.service_item_id,
      urgency: intent.urgency || 'standard',
      service_address_line1: 'Address from conversation', // TODO: Extract from conversation
      service_city: 'City from ZIP',
      service_state: 'State from ZIP',
      service_zip: intent.zip_code || '00000',
      problem_description: intent.notes || intent.service_type || 'Service request from AI booking',
      diagnostic_fee: quote.diagnostic_fee,
      estimated_total_min: quote.total_min,
      estimated_total_max: quote.total_max
    };

    return await createBooking(env.DB, bookingData);

  } catch (error) {
    console.error('Booking creation from conversation error:', error);
    return null;
  }
}

export default aiBooking;