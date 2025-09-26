import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { Bindings, User, CustomerProfile, ProProfile, LoginRequest, RegisterRequest, ApiResponse } from '../types';
import { hashPassword, verifyPassword, generateToken, setAuthCookie, clearAuthCookie, getAuthenticatedUser } from '../utils/auth';
import { findUserByEmail, createUser, createCustomerProfile, createProProfile, findCustomerProfileByUserId, findProProfileByUserId } from '../utils/database';

const auth = new Hono<{ Bindings: Bindings }>();

// Validation schemas
const loginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters')
});

const registerSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  phone: z.string().optional(),
  role: z.enum(['customer', 'pro']),
  profile: z.object({
    first_name: z.string().min(1, 'First name is required'),
    last_name: z.string().min(1, 'Last name is required'),
    company_name: z.string().optional(),
    address_line1: z.string().optional(),
    address_line2: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    zip_code: z.string().optional(),
    business_address: z.string().optional(),
    license_number: z.string().optional(),
    license_state: z.string().optional(),
    service_radius_miles: z.number().optional()
  })
});

// POST /auth/login
auth.post('/login', zValidator('json', loginSchema), async (c) => {
  try {
    const { email, password } = c.req.valid('json') as LoginRequest;

    // Find user by email
    const user = await findUserByEmail(c.env.DB, email);
    if (!user) {
      return c.json<ApiResponse>({ 
        success: false, 
        error: 'Invalid email or password' 
      }, 401);
    }

    // Verify password
    if (!user.password_hash || !(await verifyPassword(password, user.password_hash))) {
      return c.json<ApiResponse>({ 
        success: false, 
        error: 'Invalid email or password' 
      }, 401);
    }

    // Generate JWT token
    const token = await generateToken(user);
    
    // Set secure cookie
    setAuthCookie(c, token);

    // Get user profile data
    let profile: CustomerProfile | ProProfile | null = null;
    if (user.role === 'customer') {
      profile = await findCustomerProfileByUserId(c.env.DB, user.id);
    } else if (user.role === 'pro') {
      profile = await findProProfileByUserId(c.env.DB, user.id);
    }

    return c.json<ApiResponse>({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          phone: user.phone,
          role: user.role,
          email_verified: user.email_verified,
          phone_verified: user.phone_verified
        },
        profile,
        token // Include token in response for mobile apps
      },
      message: 'Login successful'
    });

  } catch (error) {
    console.error('Login error:', error);
    return c.json<ApiResponse>({ 
      success: false, 
      error: 'Internal server error' 
    }, 500);
  }
});

// POST /auth/register
auth.post('/register', zValidator('json', registerSchema), async (c) => {
  try {
    const requestData = c.req.valid('json') as RegisterRequest;
    const { email, password, phone, role, profile } = requestData;

    // Check if user already exists
    const existingUser = await findUserByEmail(c.env.DB, email);
    if (existingUser) {
      return c.json<ApiResponse>({ 
        success: false, 
        error: 'User already exists with this email' 
      }, 400);
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Create user
    const newUser = await createUser(c.env.DB, {
      email,
      phone,
      password_hash: passwordHash,
      role,
      email_verified: false,
      phone_verified: false
    });

    if (!newUser) {
      return c.json<ApiResponse>({ 
        success: false, 
        error: 'Failed to create user account' 
      }, 500);
    }

    // Create profile based on role
    let userProfile: CustomerProfile | ProProfile | null = null;
    
    if (role === 'customer') {
      userProfile = await createCustomerProfile(c.env.DB, newUser.id, {
        first_name: profile.first_name,
        last_name: profile.last_name,
        address_line1: profile.address_line1,
        address_line2: profile.address_line2,
        city: profile.city,
        state: profile.state,
        zip_code: profile.zip_code
      });
    } else if (role === 'pro') {
      userProfile = await createProProfile(c.env.DB, newUser.id, {
        company_name: profile.company_name || `${profile.first_name} ${profile.last_name}`,
        first_name: profile.first_name,
        last_name: profile.last_name,
        business_address: profile.business_address,
        city: profile.city,
        state: profile.state,
        zip_code: profile.zip_code,
        license_number: profile.license_number,
        license_state: profile.license_state,
        service_radius_miles: profile.service_radius_miles || 25
      });
    }

    // Generate JWT token
    const token = await generateToken(newUser);
    
    // Set secure cookie
    setAuthCookie(c, token);

    return c.json<ApiResponse>({
      success: true,
      data: {
        user: {
          id: newUser.id,
          email: newUser.email,
          phone: newUser.phone,
          role: newUser.role,
          email_verified: newUser.email_verified,
          phone_verified: newUser.phone_verified
        },
        profile: userProfile,
        token
      },
      message: 'Registration successful'
    });

  } catch (error) {
    console.error('Registration error:', error);
    return c.json<ApiResponse>({ 
      success: false, 
      error: 'Internal server error' 
    }, 500);
  }
});

// POST /auth/logout
auth.post('/logout', async (c) => {
  clearAuthCookie(c);
  return c.json<ApiResponse>({
    success: true,
    message: 'Logout successful'
  });
});

// GET /auth/me - Get current user info
auth.get('/me', async (c) => {
  const user = await getAuthenticatedUser(c);
  
  if (!user) {
    return c.json<ApiResponse>({ 
      success: false, 
      error: 'Not authenticated' 
    }, 401);
  }

  // Get user profile
  let profile: CustomerProfile | ProProfile | null = null;
  if (user.role === 'customer') {
    profile = await findCustomerProfileByUserId(c.env.DB, user.id);
  } else if (user.role === 'pro') {
    profile = await findProProfileByUserId(c.env.DB, user.id);
  }

  return c.json<ApiResponse>({
    success: true,
    data: {
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        role: user.role,
        email_verified: user.email_verified,
        phone_verified: user.phone_verified
      },
      profile
    }
  });
});

export default auth;