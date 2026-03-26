/**
 * @fileoverview Google Play Billing Webhook Handler
 * Processes real-time subscription events from Google Play Console
 * Handles: purchase, renewal, cancellation, refund, grace period, etc.
 */
import { Router, Request, Response } from 'express';
import { db } from '../db';
import { subscriptions } from '@shared/schema';

const router = Router();

interface GooglePlayNotification {
  version: string;
  packageName: string;
  eventTimeMillis: string;
  subscriptionNotification: {
    version: string;
    notificationType: number;
    purchaseToken: string;
    subscriptionId: string;
  };
}

// Notification types from Google Play
const NOTIFICATION_TYPES = {
  SUBSCRIPTION_RECOVERED: 1,
  SUBSCRIPTION_RENEWED: 2,
  SUBSCRIPTION_CANCELED: 3,
  SUBSCRIPTION_PURCHASED: 4,
  SUBSCRIPTION_ON_HOLD: 5,
  SUBSCRIPTION_IN_GRACE_PERIOD: 6,
  SUBSCRIPTION_RESTARTED: 7,
  SUBSCRIPTION_PRICE_CHANGE_CONFIRMED: 8,
  SUBSCRIPTION_DEFERRED: 9,
  SUBSCRIPTION_PAUSED: 10,
  SUBSCRIPTION_PAUSE_SCHEDULE_CHANGED: 11,
  SUBSCRIPTION_REVOKED: 12,
  SUBSCRIPTION_EXPIRED: 13,
};

/**
 * POST /api/webhooks/google-play
 * Handle real-time subscription notifications from Google Play
 */
router.post('/google-play', async (req: Request, res: Response) => {
  try {
    const message = req.body.message;

    if (!message) {
      return res.status(400).json({ error: 'Invalid webhook format' });
    }

    // Decode the message (it comes base64-encoded from Google Cloud Pub/Sub)
    let notification: GooglePlayNotification;
    
    try {
      const decodedData = Buffer.from(message.data, 'base64').toString('utf-8');
      notification = JSON.parse(decodedData);
    } catch (error) {
      console.error('Error decoding webhook message:', error);
      // Still respond 200 to acknowledge receipt
      return res.status(200).json({ acknowledged: true });
    }

    const { subscriptionNotification } = notification;
    const notificationType = subscriptionNotification.notificationType;

    console.log(`📬 Google Play Webhook - Type: ${notificationType}, Subscription: ${subscriptionNotification.subscriptionId}`);

    // Route to appropriate handler based on notification type
    switch (notificationType) {
      case NOTIFICATION_TYPES.SUBSCRIPTION_PURCHASED:
        await handleSubscriptionPurchased(subscriptionNotification);
        break;
      case NOTIFICATION_TYPES.SUBSCRIPTION_RENEWED:
        await handleSubscriptionRenewed(subscriptionNotification);
        break;
      case NOTIFICATION_TYPES.SUBSCRIPTION_CANCELED:
        await handleSubscriptionCanceled(subscriptionNotification);
        break;
      case NOTIFICATION_TYPES.SUBSCRIPTION_EXPIRED:
        await handleSubscriptionExpired(subscriptionNotification);
        break;
      case NOTIFICATION_TYPES.SUBSCRIPTION_ON_HOLD:
        await handleSubscriptionOnHold(subscriptionNotification);
        break;
      case NOTIFICATION_TYPES.SUBSCRIPTION_IN_GRACE_PERIOD:
        await handleSubscriptionInGracePeriod(subscriptionNotification);
        break;
      case NOTIFICATION_TYPES.SUBSCRIPTION_REVOKED:
        await handleSubscriptionRevoked(subscriptionNotification);
        break;
      case NOTIFICATION_TYPES.SUBSCRIPTION_PRICE_CHANGE_CONFIRMED:
        await handlePriceChangeConfirmed(subscriptionNotification);
        break;
      default:
        console.log(`⚠️ Unhandled notification type: ${notificationType}`);
    }

    // Always respond 200 to acknowledge receipt
    res.status(200).json({ acknowledged: true });
  } catch (error) {
    console.error('Error processing webhook:', error);
    // Still respond 200 to prevent Google from retrying
    res.status(200).json({ acknowledged: true });
  }
});

/**
 * Handle subscription purchased event
 */
async function handleSubscriptionPurchased(notification: any) {
  try {
    console.log('✅ Subscription Purchased:', notification.subscriptionId);
    
    // Subscription verification is handled in /api/subscriptions/verify-purchase
    // This webhook just confirms the purchase was processed
    // Database update happens through the verify-purchase endpoint
  } catch (error) {
    console.error('Error handling subscription purchase:', error);
  }
}

/**
 * Handle subscription renewed event
 */
async function handleSubscriptionRenewed(notification: any) {
  try {
    console.log('🔄 Subscription Renewed:', notification.subscriptionId);
    // Database update handled by subscription service
  } catch (error) {
    console.error('Error handling subscription renewal:', error);
  }
}

/**
 * Handle subscription canceled event
 */
async function handleSubscriptionCanceled(notification: any) {
  try {
    console.log('❌ Subscription Canceled:', notification.subscriptionId);
    // Database update handled by subscription service
  } catch (error) {
    console.error('Error handling subscription cancellation:', error);
  }
}

/**
 * Handle subscription expired event
 */
async function handleSubscriptionExpired(notification: any) {
  try {
    console.log('⏰ Subscription Expired:', notification.subscriptionId);
    // Database update handled by subscription service
  } catch (error) {
    console.error('Error handling subscription expiration:', error);
  }
}

/**
 * Handle subscription on hold event
 * Happens when payment fails but is retried
 */
async function handleSubscriptionOnHold(notification: any) {
  try {
    console.log('⏸️ Subscription On Hold:', notification.subscriptionId);
    // Database update handled by subscription service
  } catch (error) {
    console.error('Error handling subscription on hold:', error);
  }
}

/**
 * Handle subscription in grace period event
 * User has payment issues but subscription continues temporarily
 */
async function handleSubscriptionInGracePeriod(notification: any) {
  try {
    console.log('⚠️ Subscription In Grace Period:', notification.subscriptionId);
    // Database update handled by subscription service
  } catch (error) {
    console.error('Error handling grace period:', error);
  }
}

/**
 * Handle subscription revoked event
 * User or admin revoked the subscription
 */
async function handleSubscriptionRevoked(notification: any) {
  try {
    console.log('🚫 Subscription Revoked:', notification.subscriptionId);
    // Database update handled by subscription service
  } catch (error) {
    console.error('Error handling subscription revocation:', error);
  }
}

/**
 * Handle price change confirmed event
 * User confirmed a subscription price change
 */
async function handlePriceChangeConfirmed(notification: any) {
  try {
    console.log('💰 Price Change Confirmed:', notification.subscriptionId);
    // Database update handled by subscription service
  } catch (error) {
    console.error('Error handling price change:', error);
  }
}

export default router;
