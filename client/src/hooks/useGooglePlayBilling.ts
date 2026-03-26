/**
 * @fileoverview React Hook for Google Play Billing
 * Provides subscription purchase and management functionality
 */
import { useState, useCallback, useEffect } from 'react';
import GooglePlayBillingService, { GooglePlayProduct, BillingResponse } from '@/services/GooglePlayBillingService';
import { Capacitor } from '@capacitor/core';

export interface UseGooglePlayBillingState {
  isInitialized: boolean;
  isLoading: boolean;
  products: GooglePlayProduct[];
  error: string | null;
  activeSubscription: any | null;
}

export interface UseGooglePlayBillingReturn extends UseGooglePlayBillingState {
  initialize: () => Promise<void>;
  getProducts: (skuIds: string[]) => Promise<void>;
  purchaseSubscription: (skuId: string) => Promise<BillingResponse>;
  cancelSubscription: (subscriptionId: string) => Promise<BillingResponse>;
  getSubscriptions: () => Promise<void>;
  restorePurchases: () => Promise<void>;
  getAccountStatus: () => Promise<void>;
}

/**
 * Hook for managing Google Play Billing
 */
export const useGooglePlayBilling = (): UseGooglePlayBillingReturn => {
  const [state, setState] = useState<UseGooglePlayBillingState>({
    isInitialized: false,
    isLoading: false,
    products: [],
    error: null,
    activeSubscription: null
  });

  // Initialize on component mount
  useEffect(() => {
    const initBilling = async () => {
      // Only initialize on Android
      if (Capacitor.getPlatform() !== 'android') {
        console.log('Not on Android, skipping billing initialization');
        return;
      }

      try {
        setState(prev => ({ ...prev, isLoading: true, error: null }));
        const result = await GooglePlayBillingService.initialize();
        
        if (result.success) {
          setState(prev => ({ ...prev, isInitialized: true, isLoading: false }));
        } else {
          setState(prev => ({ ...prev, error: result.message, isLoading: false }));
        }
      } catch (error) {
        setState(prev => ({ 
          ...prev, 
          error: `Initialization failed: ${String(error)}`,
          isLoading: false 
        }));
      }
    };

    initBilling();
  }, []);

  const initialize = useCallback(async () => {
    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      const result = await GooglePlayBillingService.initialize();
      
      if (result.success) {
        setState(prev => ({ ...prev, isInitialized: true, isLoading: false }));
      } else {
        setState(prev => ({ ...prev, error: result.message, isLoading: false }));
      }
    } catch (error) {
      setState(prev => ({ 
        ...prev, 
        error: `Initialization failed: ${String(error)}`,
        isLoading: false 
      }));
    }
  }, []);

  const getProducts = useCallback(async (skuIds: string[]) => {
    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      const result = await GooglePlayBillingService.getProducts(skuIds);
      
      if (result.success) {
        setState(prev => ({ 
          ...prev, 
          products: result.data || [],
          isLoading: false 
        }));
      } else {
        setState(prev => ({ ...prev, error: result.message, isLoading: false }));
      }
    } catch (error) {
      setState(prev => ({ 
        ...prev, 
        error: `Failed to get products: ${String(error)}`,
        isLoading: false 
      }));
    }
  }, []);

  const purchaseSubscription = useCallback(async (skuId: string): Promise<BillingResponse> => {
    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      const result = await GooglePlayBillingService.purchaseSubscription(skuId);
      
      if (result.success) {
        setState(prev => ({ ...prev, isLoading: false }));
        // Refresh subscription status
        await getSubscriptions();
      } else {
        setState(prev => ({ ...prev, error: result.message, isLoading: false }));
      }
      
      return result;
    } catch (error) {
      const errorMessage = `Purchase failed: ${String(error)}`;
      setState(prev => ({ ...prev, error: errorMessage, isLoading: false }));
      return {
        success: false,
        message: errorMessage,
        error: String(error)
      };
    }
  }, []);

  const cancelSubscription = useCallback(async (subscriptionId: string): Promise<BillingResponse> => {
    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      const result = await GooglePlayBillingService.cancelSubscription(subscriptionId);
      
      if (result.success) {
        setState(prev => ({ 
          ...prev, 
          activeSubscription: null,
          isLoading: false 
        }));
      } else {
        setState(prev => ({ ...prev, error: result.message, isLoading: false }));
      }
      
      return result;
    } catch (error) {
      const errorMessage = `Cancellation failed: ${String(error)}`;
      setState(prev => ({ ...prev, error: errorMessage, isLoading: false }));
      return {
        success: false,
        message: errorMessage,
        error: String(error)
      };
    }
  }, []);

  const getSubscriptions = useCallback(async () => {
    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      const result = await GooglePlayBillingService.getSubscriptions();
      
      if (result.success) {
        setState(prev => ({ 
          ...prev, 
          activeSubscription: result.data,
          isLoading: false 
        }));
      } else {
        setState(prev => ({ ...prev, error: result.message, isLoading: false }));
      }
    } catch (error) {
      setState(prev => ({ 
        ...prev, 
        error: `Failed to get subscriptions: ${String(error)}`,
        isLoading: false 
      }));
    }
  }, []);

  const restorePurchases = useCallback(async () => {
    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      const result = await GooglePlayBillingService.restorePurchases();
      
      if (result.success) {
        setState(prev => ({ ...prev, isLoading: false }));
        // Refresh after restore
        await getSubscriptions();
      } else {
        setState(prev => ({ ...prev, error: result.message, isLoading: false }));
      }
    } catch (error) {
      setState(prev => ({ 
        ...prev, 
        error: `Failed to restore purchases: ${String(error)}`,
        isLoading: false 
      }));
    }
  }, []);

  const getAccountStatus = useCallback(async () => {
    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      const result = await GooglePlayBillingService.getAccountStatus();
      
      if (result.success) {
        setState(prev => ({ 
          ...prev, 
          activeSubscription: result.data,
          isLoading: false 
        }));
      } else {
        setState(prev => ({ ...prev, error: result.message, isLoading: false }));
      }
    } catch (error) {
      setState(prev => ({ 
        ...prev, 
        error: `Failed to get account status: ${String(error)}`,
        isLoading: false 
      }));
    }
  }, []);

  return {
    ...state,
    initialize,
    getProducts,
    purchaseSubscription,
    cancelSubscription,
    getSubscriptions,
    restorePurchases,
    getAccountStatus
  };
};

export default useGooglePlayBilling;
