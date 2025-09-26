import { Hono } from 'hono';
import { Bindings, ServiceCategory, ServiceItem, ApiResponse } from '../types';
import { getAllServiceCategories, getServiceItemsByCategory, findServiceItemById } from '../utils/database';

const services = new Hono<{ Bindings: Bindings }>();

// GET /services/categories - Get all service categories
services.get('/categories', async (c) => {
  try {
    const categories = await getAllServiceCategories(c.env.DB);
    
    return c.json<ApiResponse<ServiceCategory[]>>({
      success: true,
      data: categories
    });
  } catch (error) {
    console.error('Error fetching categories:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to fetch service categories'
    }, 500);
  }
});

// GET /services/categories/:categoryId/items - Get service items by category
services.get('/categories/:categoryId/items', async (c) => {
  try {
    const categoryId = parseInt(c.req.param('categoryId'));
    
    if (isNaN(categoryId)) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Invalid category ID'
      }, 400);
    }

    const items = await getServiceItemsByCategory(c.env.DB, categoryId);
    
    return c.json<ApiResponse<ServiceItem[]>>({
      success: true,
      data: items
    });
  } catch (error) {
    console.error('Error fetching service items:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to fetch service items'
    }, 500);
  }
});

// GET /services/items/:itemId - Get specific service item
services.get('/items/:itemId', async (c) => {
  try {
    const itemId = parseInt(c.req.param('itemId'));
    
    if (isNaN(itemId)) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Invalid item ID'
      }, 400);
    }

    const item = await findServiceItemById(c.env.DB, itemId);
    
    if (!item) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Service item not found'
      }, 404);
    }

    return c.json<ApiResponse<ServiceItem>>({
      success: true,
      data: item
    });
  } catch (error) {
    console.error('Error fetching service item:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to fetch service item'
    }, 500);
  }
});

// GET /services/all - Get all categories with their items (useful for frontend)
services.get('/all', async (c) => {
  try {
    const categories = await getAllServiceCategories(c.env.DB);
    
    // Fetch items for each category
    const categoriesWithItems = await Promise.all(
      categories.map(async (category) => {
        const items = await getServiceItemsByCategory(c.env.DB, category.id);
        return {
          ...category,
          items
        };
      })
    );
    
    return c.json<ApiResponse>({
      success: true,
      data: categoriesWithItems
    });
  } catch (error) {
    console.error('Error fetching all services:', error);
    return c.json<ApiResponse>({
      success: false,
      error: 'Failed to fetch services'
    }, 500);
  }
});

export default services;