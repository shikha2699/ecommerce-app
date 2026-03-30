import React, { createContext, useContext, useState, useEffect } from 'react';
import attemptTracker from '../utils/attemptTracker';
import { useSnackbar } from './SnackbarContext';

// Create cart context for managing shopping cart state
const CartContext = createContext();

// Custom hook to use cart context
export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};

// Cart provider component
export const CartProvider = ({ children }) => {
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const { showSuccess, showError } = useSnackbar();

  // Load cart from localStorage on app initialization
  useEffect(() => {
    const savedCart = localStorage.getItem('ecommerce_cart');
    if (savedCart) {
      try {
        const parsedCart = JSON.parse(savedCart);
        setCartItems(parsedCart);
      } catch (error) {
        console.error('Error parsing saved cart data:', error);
        localStorage.removeItem('ecommerce_cart');
      }
    }
  }, []);

  // Save cart to localStorage whenever it changes
  useEffect(() => {
    localStorage.setItem('ecommerce_cart', JSON.stringify(cartItems));
  }, [cartItems]);

  // Add item to cart with quantity management - implements fail/success pattern
  const addToCart = async (product, quantity = 1) => {
    const normalizedQuantity = Number(quantity);
    const safeProduct = product && typeof product === 'object' ? product : null;
    const safeTitle = safeProduct?.title || 'item';

    // Validate inputs up front so we fail predictably (and never throw due to missing product fields).
    // This prevents unexpected unhandled rejections when callers pass incomplete data.
    if (!safeProduct || safeProduct.id == null) {
      const errorMessage = 'Invalid product. Unable to add to cart.';
      showError(errorMessage);
      throw new Error(errorMessage);
    }

    if (!Number.isFinite(normalizedQuantity) || normalizedQuantity <= 0) {
      const errorMessage = 'Invalid quantity. Unable to add to cart.';
      showError(errorMessage);
      throw new Error(errorMessage);
    }

    // Check if fail mode is enabled from navbar checkbox
    const failModeEnabled = attemptTracker.getFailMode();
    
    // Generate error based on checkbox flag in navbar
    if (failModeEnabled) {
      // Make a real API call that will fail
      const errorMessage = `Failed to add ${safeTitle} to cart. Please try again.`;
      showError(errorMessage);
      
      // Make the API call that will fail
      try {
        await fetch('/api/cart/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId: safeProduct.id, quantity: normalizedQuantity })
        });
      } catch (fetchError) {
        // Intentionally swallow the network error here: fail-mode always throws `errorMessage`
        // so callers get a consistent, user-friendly error.
        if (import.meta?.env?.DEV) {
          console.error('Fail-mode cart add request failed:', fetchError);
        }
      }
      
      // If we reach here, the API call succeeded (which shouldn't happen), but we still want to fail
      throw new Error(errorMessage);
    }
    
    // Success - add item to cart (only reaches here if fail mode is disabled)
    setCartItems(prevItems => {
      const existingItem = prevItems.find(item => item.id === safeProduct.id);
      
      if (existingItem) {
        // Update quantity if item already exists
        return prevItems.map(item =>
          item.id === safeProduct.id
            ? { ...item, quantity: item.quantity + normalizedQuantity }
            : item
        );
      } else {
        // Add new item to cart
        return [...prevItems, { ...safeProduct, quantity: normalizedQuantity }];
      }
    });
    
    // Show success message only if we reach here (fail mode is disabled)
    showSuccess(`${safeTitle} added to cart (${normalizedQuantity} ${normalizedQuantity === 1 ? 'item' : 'items'})`);
    return true; // Indicate success
  };

  // Remove item from cart completely - implements fail/success pattern
  const removeFromCart = async (productId) => {
    // Check if fail mode is enabled from navbar checkbox
    const failModeEnabled = attemptTracker.getFailMode();
    
    // Generate error based on checkbox flag in navbar
    if (failModeEnabled) {
      // Make a real API call that will fail
      const errorMessage = `Failed to remove item from cart. Please try again.`;
      showError(errorMessage);
      
      // Make the API call that will fail
      await fetch(`/api/cart/remove/${productId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
      });
      
      // If we reach here, the API call succeeded (which shouldn't happen), but we still want to fail
      throw new Error(errorMessage);
    }
    
    setCartItems(prevItems => {
      const newItems = prevItems.filter(item => item.id !== productId);
      return newItems;
    });
    
    // Show success message only if we reach here (fail mode is disabled)
    showSuccess(`Item removed from cart successfully!`);
  };

  // Update item quantity - implements fail/success pattern
  const updateQuantity = async (productId, quantity) => {
    // Check if fail mode is enabled from navbar checkbox
    const failModeEnabled = attemptTracker.getFailMode();
    
    // Generate error based on checkbox flag in navbar
    if (failModeEnabled) {
      // Make a real API call that will fail
      const errorMessage = `Failed to update quantity. Please try again.`;
      showError(errorMessage);
      
      // Make the API call that will fail
      await fetch(`/api/cart/update/${productId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity })
      });
      
      // If we reach here, the API call succeeded (which shouldn't happen), but we still want to fail
      throw new Error(errorMessage);
    }
    
    if (quantity <= 0) {
      await removeFromCart(productId);
      return;
    }
    
    setCartItems(prevItems => {
      const newItems = prevItems.map(item =>
        item.id === productId ? { ...item, quantity } : item
      );
      return newItems;
    });
  };

  // Clear entire cart - implements fail/success pattern
  const clearCart = async () => {
    // Check if fail mode is enabled from navbar checkbox
    const failModeEnabled = attemptTracker.getFailMode();
    
    // Generate error based on checkbox flag in navbar
    if (failModeEnabled) {
      // Make a real API call that will fail
      const errorMessage = `Failed to clear cart. Please try again.`;
      showError(errorMessage);
      
      // Make the API call that will fail
      await fetch('/api/cart/clear', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
      });
      
      // If we reach here, the API call succeeded (which shouldn't happen), but we still want to fail
      throw new Error(errorMessage);
    }
    
    // Success - clear cart (only reaches here if fail mode is disabled)
    setCartItems([]);
    
    // Show success message only if we reach here (fail mode is disabled)
    showSuccess(`Cart cleared successfully!`);
  };

  // Calculate cart totals
  const getCartTotal = () => {
    return cartItems.reduce((total, item) => {
      return total + (item.price * item.quantity);
    }, 0);
  };

  // Get total number of items in cart
  const getCartItemCount = () => {
    return cartItems.reduce((count, item) => count + item.quantity, 0);
  };

  // Check if cart is empty
  const isCartEmpty = () => {
    return cartItems.length === 0;
  };

  // Get cart item by ID
  const getCartItem = (productId) => {
    return cartItems.find(item => item.id === productId);
  };

  // Context value object
  const value = {
    cartItems,
    loading,
    addToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    getCartTotal,
    getCartItemCount,
    isCartEmpty,
    getCartItem,
  };

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  );
};
