import { WebSocketMessage, ChatMessage, LocationUpdate, EnhancedBindings } from '../types';

export class WebSocketService {
  private connections: Map<string, WebSocket> = new Map();
  private bookingChannels: Map<number, Set<string>> = new Map();

  constructor(private env: EnhancedBindings) {}

  async handleWebSocketUpgrade(request: Request): Promise<Response> {
    try {
      const url = new URL(request.url);
      const token = url.searchParams.get('token');
      
      if (!token) {
        return new Response('Missing authentication token', { status: 401 });
      }

      // Verify WebSocket authentication token
      const user = await this.verifyWSToken(token);
      if (!user) {
        return new Response('Invalid token', { status: 401 });
      }

      const webSocketPair = new WebSocketPair();
      const [client, server] = Object.values(webSocketPair);

      const connectionId = this.generateConnectionId();
      
      server.accept();
      this.connections.set(connectionId, server);

      // Set up event handlers
      server.addEventListener('message', (event) => {
        this.handleMessage(connectionId, event.data, user);
      });

      server.addEventListener('close', () => {
        this.handleDisconnect(connectionId);
      });

      server.addEventListener('error', (error) => {
        console.error('WebSocket error:', error);
        this.handleDisconnect(connectionId);
      });

      // Send connection confirmation
      this.sendToConnection(connectionId, {
        type: 'connection_established',
        data: { user_id: user.id, connection_id: connectionId },
        timestamp: new Date().toISOString()
      });

      return new Response(null, {
        status: 101,
        webSocket: client
      });

    } catch (error) {
      console.error('WebSocket upgrade error:', error);
      return new Response('WebSocket upgrade failed', { status: 500 });
    }
  }

  private async verifyWSToken(token: string): Promise<any> {
    try {
      // Decode and verify JWT token (simplified for demo)
      // In production, use proper JWT verification
      const payload = JSON.parse(atob(token.split('.')[1]));
      
      if (payload.exp < Date.now() / 1000) {
        return null;
      }

      return payload;

    } catch (error) {
      console.error('Token verification error:', error);
      return null;
    }
  }

  private generateConnectionId(): string {
    return `conn_${Date.now()}_${Math.random().toString(36).substring(7)}`;
  }

  async handleMessage(connectionId: string, data: string, user: any): Promise<void> {
    try {
      const message = JSON.parse(data);

      switch (message.type) {
        case 'join_booking':
          await this.handleJoinBooking(connectionId, message.booking_id, user);
          break;
          
        case 'leave_booking':
          await this.handleLeaveBooking(connectionId, message.booking_id);
          break;
          
        case 'send_chat':
          await this.handleChatMessage(message.booking_id, message.content, user);
          break;
          
        case 'location_update':
          await this.handleLocationUpdate(message.data, user);
          break;
          
        case 'ping':
          this.sendToConnection(connectionId, {
            type: 'pong',
            timestamp: new Date().toISOString()
          });
          break;

        default:
          console.log('Unknown message type:', message.type);
      }

    } catch (error) {
      console.error('Message handling error:', error);
    }
  }

  private async handleJoinBooking(connectionId: string, bookingId: number, user: any): Promise<void> {
    // Verify user has access to this booking
    const hasAccess = await this.verifyBookingAccess(bookingId, user.userId);
    
    if (!hasAccess) {
      this.sendToConnection(connectionId, {
        type: 'error',
        data: { message: 'Access denied to booking' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Add connection to booking channel
    if (!this.bookingChannels.has(bookingId)) {
      this.bookingChannels.set(bookingId, new Set());
    }
    this.bookingChannels.get(bookingId)!.add(connectionId);

    // Send current booking status
    const bookingStatus = await this.getBookingStatus(bookingId);
    this.sendToConnection(connectionId, {
      type: 'booking_status',
      booking_id: bookingId,
      data: bookingStatus,
      timestamp: new Date().toISOString()
    });
  }

  private async handleLeaveBooking(connectionId: string, bookingId: number): Promise<void> {
    const channel = this.bookingChannels.get(bookingId);
    if (channel) {
      channel.delete(connectionId);
      if (channel.size === 0) {
        this.bookingChannels.delete(bookingId);
      }
    }
  }

  private async handleChatMessage(bookingId: number, content: string, user: any): Promise<void> {
    try {
      // Store chat message in database
      const chatMessage = await this.env.DB.prepare(`
        INSERT INTO communications (
          booking_id, from_user_id, to_user_id, type, content, status
        )
        VALUES (?, ?, ?, 'chat', ?, 'sent')
      `).bind(bookingId, user.userId, null, content).run();

      if (chatMessage.success) {
        // Broadcast to all connections in the booking channel
        this.broadcastToBooking(bookingId, {
          type: 'chat_message',
          booking_id: bookingId,
          data: {
            id: chatMessage.meta.last_row_id,
            sender_id: user.userId,
            sender_role: user.role,
            content: content,
            created_at: new Date().toISOString()
          },
          timestamp: new Date().toISOString()
        });
      }

    } catch (error) {
      console.error('Chat message error:', error);
    }
  }

  private async handleLocationUpdate(locationData: LocationUpdate, user: any): Promise<void> {
    try {
      // Update pro location in database (if user is a pro)
      if (user.role === 'pro') {
        await this.env.DB.prepare(`
          UPDATE dispatches 
          SET current_location = ?, updated_at = CURRENT_TIMESTAMP
          WHERE booking_id = ? AND pro_id = (
            SELECT id FROM pro_profiles WHERE user_id = ?
          )
        `).bind(
          JSON.stringify({
            latitude: locationData.latitude,
            longitude: locationData.longitude,
            updated_at: new Date().toISOString()
          }),
          locationData.booking_id,
          user.userId
        ).run();

        // Broadcast location update to booking channel
        this.broadcastToBooking(locationData.booking_id, {
          type: 'location_update',
          booking_id: locationData.booking_id,
          data: locationData,
          timestamp: new Date().toISOString()
        });
      }

    } catch (error) {
      console.error('Location update error:', error);
    }
  }

  private handleDisconnect(connectionId: string): void {
    this.connections.delete(connectionId);
    
    // Remove from all booking channels
    for (const [bookingId, connections] of this.bookingChannels.entries()) {
      connections.delete(connectionId);
      if (connections.size === 0) {
        this.bookingChannels.delete(bookingId);
      }
    }
  }

  public broadcastToBooking(bookingId: number, message: WebSocketMessage): void {
    const connections = this.bookingChannels.get(bookingId);
    if (!connections) return;

    const messageString = JSON.stringify(message);
    
    for (const connectionId of connections) {
      this.sendToConnection(connectionId, message);
    }
  }

  private sendToConnection(connectionId: string, message: any): void {
    const connection = this.connections.get(connectionId);
    if (connection && connection.readyState === WebSocket.OPEN) {
      connection.send(JSON.stringify(message));
    }
  }

  private async verifyBookingAccess(bookingId: number, userId: number): Promise<boolean> {
    try {
      // Check if user is customer, assigned pro, or admin for this booking
      const result = await this.env.DB.prepare(`
        SELECT 1 FROM (
          SELECT b.customer_id as user_ref FROM bookings b 
          JOIN customer_profiles cp ON b.customer_id = cp.id
          WHERE b.id = ? AND cp.user_id = ?
          
          UNION
          
          SELECT d.pro_id as user_ref FROM bookings b
          JOIN dispatches d ON b.id = d.booking_id
          JOIN pro_profiles pp ON d.pro_id = pp.id
          WHERE b.id = ? AND pp.user_id = ?
          
          UNION
          
          SELECT u.id as user_ref FROM users u
          WHERE u.id = ? AND u.role = 'admin'
        ) access_check
      `).bind(bookingId, userId, bookingId, userId, userId).first();

      return !!result;

    } catch (error) {
      console.error('Booking access verification error:', error);
      return false;
    }
  }

  private async getBookingStatus(bookingId: number): Promise<any> {
    try {
      const booking = await this.env.DB.prepare(`
        SELECT b.*, 
               si.display_name as service_name,
               d.status as dispatch_status,
               d.eta_minutes,
               d.current_location,
               pp.first_name || ' ' || pp.last_name as pro_name,
               pp.rating_average as pro_rating
        FROM bookings b
        LEFT JOIN service_items si ON b.service_item_id = si.id
        LEFT JOIN dispatches d ON b.id = d.booking_id
        LEFT JOIN pro_profiles pp ON d.pro_id = pp.id
        WHERE b.id = ?
      `).bind(bookingId).first();

      return booking;

    } catch (error) {
      console.error('Booking status retrieval error:', error);
      return null;
    }
  }

  // Public method for external services to send updates
  async sendBookingUpdate(bookingId: number, updateType: string, data: any): Promise<void> {
    this.broadcastToBooking(bookingId, {
      type: 'booking_update',
      booking_id: bookingId,
      data: {
        update_type: updateType,
        ...data
      },
      timestamp: new Date().toISOString()
    });
  }

  async sendDispatchUpdate(bookingId: number, status: string, proData?: any): Promise<void> {
    this.broadcastToBooking(bookingId, {
      type: 'dispatch_update',
      booking_id: bookingId,
      data: {
        status: status,
        pro: proData,
        timestamp: new Date().toISOString()
      },
      timestamp: new Date().toISOString()
    });
  }
}