/**
 * @fileoverview Google Play Billing Service for Capacitor
 * Handles in-app subscription purchases through Google Play Console
 */
import { Capacitor } from '@capacitor/core';
import { InAppPurchase } from '@capacitor-community/in-app-purchase';

export interface GooglePlayProduct {
  id: string;
  title: string;
  description: string;
  price: string;
  currency: string;
  priceAmountMicros: number;
  priceCurrencyCode: string;
}

export interface GooglePlaySubscription {
  productId: string;
  orderId: string;
  packageName: string;
  purchaseTime: number;
  purchaseState: 'PENDING' | 'PURCHASED';
  purchaseToken: string;
  accountId?: string;
  quantity?: number;
}

export interface BillingResponse {
  success: boolean;
  message: string;
  data?: any;
  error?: string;
}

class GooglePlayBillingService {
  private isInitialized = false;
  private products: GooglePlayProduct[] = [];
  
  /**
   * Initialize Google Play Billing
   */
  async initialize(): Promise<BillingResponse> {
    try {
      if (Capacitor.getPlatform() !== 'android') {
        return {
          success: false,
          message: 'Google Play Billing only available on Android',
          error: 'PLATFORM_NOT_SUPPORTED'
        };
      }

      // Initialize In-App Purchase plugin
      await InAppPurchase.initialize();
      this.isInitialized = true;

      return {
        success: true,
        message: 'Google Play Billing initialized successfully'
      };
    } catch (error) {
      console.error('Error initializing Google Play Billing:', error);
      return {
        success: false,
        message: 'Failed to initialize Google Play Billing',
        error: String(error)
      };
    }
  }

  /**
   * Get available subscription products
   */
  async getProducts(skuIds: string[]): Promise<BillingResponse> {
    try {
      if (!this.isInitialized) {
        throw new Error('Billing service not initialized');
      }

      // Get products from Google Play
      const products = await InAppPurchase.getProducts({ skus: skuIds });
      this.products = products || [];

      return {
        success: true,
        message: 'Products retrieved successfully',
        data: this.products
      };
    } catch (error) {
      console.error('Error getting products:', error);
      return {
        success: false,
        message: 'Failed to get products',
        error: String(error)
      };
    }
  }

  /**
   * Purchase a subscription
   */
  async purchaseSubscription(skuId: string): Promise<BillingResponse> {
    try {
      if (!this.isInitialized) {
        throw new Error('Billing service not initialized');
      }

      // Start purchase flow
      const purchase = await InAppPurchase.purchase({
        sku: skuId,
        type: 'subs'
      });

      // Verify purchase with backend
      const verificationResponse = await this.verifyPurchaseWithBackend(purchase);

      if (!verificationResponse.success) {
        throw new Error(verificationResponse.message);
      }

      return {
        success: true,
        message: 'Subscription purchased successfully',
        data: {
          orderId: purchase.orderId,
          productId: purchase.productId,
          purchaseToken: purchase.purchaseToken,
          purchaseTime: purchase.purchaseTime
        }
      };
    } catch (error) {
      console.error('Error purchasing subscription:', error);
      return {
        success: false,
        message: 'Failed to purchase subscription',
        error: String(error)
      };
    }
  }

  /**
   * Verify purchase with backend
   */
  private async verifyPurchaseWithBackend(purchase: GooglePlaySubscription): Promise<BillingResponse> {
    try {
      const response = await fetch('/api/subscriptions/verify-purchase', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          packageName: purchase.packageName,
          subscriptionId: purchase.productId,
          token: purchase.purchaseToken,
          orderId: purchase.orderId
        })
      });

      if (!response.ok) {
        throw new Error(`Verification failed: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        success: true,
        message: 'Purchase verified successfully',
        data
      };
    } catch (error) {
      console.error('Error verifying purchase:', error);
      return {
        success: false,
        message: 'Failed to verify purchase',
        error: String(error)
      };
    }
  }

  /**
   * Get user's active subscriptions
   */
  async getSubscriptions(): Promise<BillingResponse> {
    try {
      if (!this.isInitialized) {
        throw new Error('Billing service not initialized');
      }

      // Fetch subscriptions from backend
      const response = await fetch('/api/subscriptions/status', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error(`Failed to get subscriptions: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        success: true,
        message: 'Subscriptions retrieved successfully',
        data
      };
    } catch (error) {
      console.error('Error getting subscriptions:', error);
      return {
        success: false,
        message: 'Failed to get subscriptions',
        error: String(error)
      };
    }
  }

  /**
   * Cancel a subscription
   */
  async cancelSubscription(subscriptionId: string): Promise<BillingResponse> {
    try {
      const response = await fetch('/api/subscriptions/cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          subscriptionId,
          reason: 'user-request'
        })
      });

      if (!response.ok) {
        throw new Error(`Cancellation failed: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        success: true,
        message: 'Subscription cancelled successfully',
        data
      };
    } catch (error) {
      console.error('Error cancelling subscription:', error);
      return {
        success: false,
        message: 'Failed to cancel subscription',
        error: String(error)
      };
    }
  }

  /**
   * Restore purchases (for app reinstall, etc.)
   */
  async restorePurchases(): Promise<BillingResponse> {
    try {
      if (!this.isInitialized) {
        throw new Error('Billing service not initialized');
      }

      // Fetch from backend (most reliable way to restore)
      const response = await fetch('/api/subscriptions/restore', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error(`Restore failed: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        success: true,
        message: 'Purchases restored successfully',
        data
      };
    } catch (error) {
      console.error('Error restoring purchases:', error);
      return {
        success: false,
        message: 'Failed to restore purchases',
        error: String(error)
      };
    }
  }

  /**
   * Get user's account status and subscription info
   */
  async getAccountStatus(): Promise<BillingResponse> {
    try {
      const response = await fetch('/api/subscriptions/account-status', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error(`Failed to get account status: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        success: true,
        message: 'Account status retrieved',
        data
      };
    } catch (error) {
      console.error('Error getting account status:', error);
      return {
        success: false,
        message: 'Failed to get account status',
        error: String(error)
      };
    }
  }
}

export default new GooglePlayBillingService();
