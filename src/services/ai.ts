import OpenAI from 'openai';
import { AIBookingIntent, AIMessage, ServiceCategory, ServiceItem } from '../types';

export class AIBookingService {
  private openai: OpenAI;

  constructor(apiKey: string) {
    this.openai = new OpenAI({
      apiKey: apiKey
    });
  }

  async extractBookingIntent(userMessage: string, context?: any): Promise<AIBookingIntent> {
    try {
      const systemPrompt = `
You are an AI assistant for A-Serve, a home repair booking platform. Extract booking information from user messages.

Available services:
- Plumbing: leaks, clogs, toilet repair, water heater, pipe repair, faucet repair
- Electrical: outlets, circuit breakers, light fixtures, ceiling fans, panel upgrades, wiring
- HVAC: AC repair, heating repair, duct cleaning, thermostat, filter replacement, tune-ups
- Handyman: drywall, doors, windows, cabinets, painting, shelving

Extract these fields:
- trade: "plumbing", "electrical", "hvac", or "handyman"
- service_type: specific service needed
- urgency: "standard", "urgent", or "emergency" 
- zip_code: if mentioned
- preferred_time: if mentioned (relative times like "today", "tomorrow", "this afternoon")
- notes: additional details

Return JSON only. If information is unclear, set confidence lower.
      `;

      const completion = await this.openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage }
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "extract_booking_intent",
              description: "Extract booking information from user message",
              parameters: {
                type: "object",
                properties: {
                  trade: {
                    type: "string",
                    enum: ["plumbing", "electrical", "hvac", "handyman"],
                    description: "Type of trade service needed"
                  },
                  service_type: {
                    type: "string",
                    description: "Specific service or problem description"
                  },
                  urgency: {
                    type: "string",
                    enum: ["standard", "urgent", "emergency"],
                    description: "How urgent the service is needed"
                  },
                  zip_code: {
                    type: "string",
                    description: "ZIP code for service location"
                  },
                  preferred_time: {
                    type: "string",
                    description: "When the customer wants service"
                  },
                  notes: {
                    type: "string",
                    description: "Additional details or context"
                  },
                  confidence: {
                    type: "number",
                    description: "Confidence score 0-1 for extraction accuracy"
                  }
                },
                required: ["confidence"]
              }
            }
          }
        ],
        tool_choice: { type: "function", function: { name: "extract_booking_intent" } },
        temperature: 0.3
      });

      const toolCall = completion.choices[0]?.message?.tool_calls?.[0];
      if (toolCall && toolCall.function?.name === 'extract_booking_intent') {
        const result = JSON.parse(toolCall.function.arguments);
        return result as AIBookingIntent;
      }

      // Fallback extraction without function calling
      return {
        confidence: 0.1,
        notes: userMessage
      };

    } catch (error) {
      console.error('AI intent extraction error:', error);
      
      // Provide intelligent fallback based on keywords
      const message = userMessage.toLowerCase();
      let fallbackIntent: AIBookingIntent = {
        confidence: 0.6,
        notes: userMessage
      };
      
      // Detect service type from keywords
      if (message.includes('toilet') || message.includes('clog') || message.includes('plumb') || message.includes('leak') || message.includes('pipe') || message.includes('faucet') || message.includes('drain')) {
        fallbackIntent.trade = 'plumbing';
        fallbackIntent.service_type = 'toilet repair';
        if (message.includes('toilet')) fallbackIntent.service_type = 'toilet repair';
        else if (message.includes('leak') || message.includes('faucet')) fallbackIntent.service_type = 'faucet repair';
        else if (message.includes('drain') || message.includes('clog')) fallbackIntent.service_type = 'drain cleaning';
      } else if (message.includes('electric') || message.includes('outlet') || message.includes('power') || message.includes('light') || message.includes('circuit') || message.includes('breaker')) {
        fallbackIntent.trade = 'electrical';
        fallbackIntent.service_type = 'outlet repair';
        if (message.includes('light')) fallbackIntent.service_type = 'light fixture';
        else if (message.includes('outlet')) fallbackIntent.service_type = 'outlet repair';
      } else if (message.includes('hvac') || message.includes('air') || message.includes('heat') || message.includes('ac') || message.includes('cool') || message.includes('thermostat')) {
        fallbackIntent.trade = 'hvac';
        fallbackIntent.service_type = 'AC repair';
        if (message.includes('heat')) fallbackIntent.service_type = 'heating repair';
      } else if (message.includes('door') || message.includes('window') || message.includes('drywall') || message.includes('paint') || message.includes('cabinet')) {
        fallbackIntent.trade = 'handyman';
        fallbackIntent.service_type = 'general repair';
      }
      
      // Detect urgency
      if (message.includes('emergency') || message.includes('urgent') || message.includes('asap') || message.includes('immediately') || message.includes('overflow')) {
        fallbackIntent.urgency = 'urgent';
      } else if (message.includes('today') || message.includes('now')) {
        fallbackIntent.urgency = 'urgent';
      } else {
        fallbackIntent.urgency = 'standard';
      }
      
      return fallbackIntent;
    }
  }

  async generateResponse(
    userMessage: string, 
    intent: AIBookingIntent, 
    context: {
      step: string;
      availableServices?: ServiceItem[];
      pricingQuote?: any;
      availabilitySlots?: any[];
      customerName?: string;
    }
  ): Promise<string> {
    try {
      const systemPrompt = `
You are A-Serve's AI booking assistant. You help customers book home repair services.

Current conversation step: ${context.step}
Customer intent: ${JSON.stringify(intent, null, 2)}

Guidelines:
- Be friendly, professional, and helpful
- Ask one question at a time
- Provide transparent pricing information
- Confirm details before booking
- Use the customer's name if available: ${context.customerName || 'there'}

Response should be conversational and under 100 words.
      `;

      let contextMessage = '';
      
      switch (context.step) {
        case 'intent':
          if (intent.confidence < 0.7) {
            contextMessage = "The user's request is unclear. Ask clarifying questions about what type of home repair they need.";
          } else {
            contextMessage = `User needs ${intent.trade} service. Confirm the specific issue and ask for their address/location.`;
          }
          break;
          
        case 'address':
          contextMessage = "User has provided service details. Now collect their service address and ZIP code.";
          break;
          
        case 'scheduling':
          if (context.availabilitySlots) {
            contextMessage = `Available time slots: ${JSON.stringify(context.availabilitySlots)}. Present top 3 options in a friendly way.`;
          }
          break;
          
        case 'confirmation':
          if (context.pricingQuote) {
            contextMessage = `Pricing quote: ${JSON.stringify(context.pricingQuote)}. Present the total cost breakdown and confirm booking.`;
          }
          break;
      }

      const completion = await this.openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "assistant", content: contextMessage },
          { role: "user", content: userMessage }
        ],
        temperature: 0.7,
        max_tokens: 200
      });

      return completion.choices[0]?.message?.content || "I'm here to help! What can I assist you with today?";

    } catch (error) {
      console.error('AI response generation error:', error);
      
      // Provide intelligent fallback responses based on context
      if (context.step === 'intent' && intent.trade) {
        return `I understand you need ${intent.trade} service${intent.service_type ? ` for ${intent.service_type}` : ''}. Could you please provide your address or ZIP code so I can find qualified professionals in your area?`;
      } else if (context.step === 'address') {
        return `Thank you for the details. What's your preferred date and time for this service? I can check availability for you.`;
      } else if (context.step === 'scheduling' && context.availabilitySlots) {
        return `I found available professionals in your area. Would you like to schedule for today, tomorrow, or later this week?`;
      } else if (context.step === 'confirmation') {
        return `Perfect! I'll help you complete your booking. The diagnostic fee will be charged upfront, and you'll pay for any additional service after the work is completed. Shall we proceed?`;
      } else {
        return `I'm here to help you book a home repair service. What type of issue do you need fixed? For example: plumbing, electrical, HVAC, or general handyman work.`;
      }
    }
  }

  async processVoiceTranscript(transcript: string): Promise<AIBookingIntent> {
    // Process voice transcript similar to text, but with voice-specific considerations
    const cleanedTranscript = transcript
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    return this.extractBookingIntent(cleanedTranscript);
  }

  async suggestServices(query: string, availableServices: ServiceItem[]): Promise<ServiceItem[]> {
    try {
      const serviceDescriptions = availableServices.map(service => 
        `${service.id}: ${service.display_name} - ${service.description}`
      ).join('\n');

      const systemPrompt = `
Match the user's query to the most relevant services from this list:
${serviceDescriptions}

Return up to 3 service IDs that best match the query, ranked by relevance.
      `;

      const completion = await this.openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: query }
        ],
        functions: [
          {
            name: "rank_services",
            description: "Rank services by relevance to user query",
            parameters: {
              type: "object",
              properties: {
                service_ids: {
                  type: "array",
                  items: { type: "number" },
                  description: "Service IDs ranked by relevance"
                }
              },
              required: ["service_ids"]
            }
          }
        ],
        function_call: { name: "rank_services" },
        temperature: 0.3
      });

      const functionCall = completion.choices[0]?.message?.function_call;
      if (functionCall && functionCall.name === 'rank_services') {
        const result = JSON.parse(functionCall.arguments);
        const rankedIds = result.service_ids as number[];
        
        return rankedIds
          .map(id => availableServices.find(service => service.id === id))
          .filter(service => service !== undefined) as ServiceItem[];
      }

      return availableServices.slice(0, 3);

    } catch (error) {
      console.error('Service suggestion error:', error);
      return availableServices.slice(0, 3);
    }
  }
}