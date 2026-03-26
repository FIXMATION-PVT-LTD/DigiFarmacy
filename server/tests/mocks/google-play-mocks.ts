/**
 * Google Play Billing - Mock Data & Utilities
 * Provides realistic test data for all subscription scenarios
 */

import crypto from 'crypto';

export const GOOGLE_PLAY_PACKAGE_NAME = 'com.digifarmacy.app';
export const PHARMA_SUBSCRIPTION_ID = 'pharmacy_monthly';
export const LAB_SUBSCRIPTION_ID = 'laboratory_annual';

/**
 * Generate a realistic Google Play purchase token
 */
export function generatePurchaseToken(type: 'valid' | 'invalid' | 'expired' = 'valid'): string {
  const baseToken = crypto.randomBytes(128).toString('base64').replace(/\//g, '_').replace(/\+/g, '-').slice(0, 150);
  
  if (type === 'invalid') {
    return 'invalid_token_' + Math.random();
  }
  if (type === 'expired') {
    return 'expired_' + baseToken;
  }
  return baseToken;
}

/**
 * Generate realistic Google Play order ID
 */
export function generateOrderId(): string {
  return `GPA.${Date.now()}-${Math.random().toString(36).substring(7)}`;
}

/**
 * Generate realistic subscription purchase response
 */
export function generateSubscriptionPurchaseResponse(options: {
  autoRenewing?: boolean;
  paymentState?: number; // 1 = Paid, 0 = Free trial
  acknowledgementState?: number; // 0 = Unacknowledged, 1 = Acknowledged
  cancelled?: boolean;
  expiryDaysFromNow?: number;
} = {}) {
  const {
    autoRenewing = true,
    paymentState = 1,
    acknowledgementState = 1,
    cancelled = false,
    expiryDaysFromNow = 30,
  } = options;

  const now = Date.now();
  const expiryTime = now + expiryDaysFromNow * 24 * 60 * 60 * 1000;

  return {
    kind: 'androidpublisher#subscriptionPurchase',
    developerId: '5552231830137641991',
    packageName: GOOGLE_PLAY_PACKAGE_NAME,
    subscriptionId: PHARMA_SUBSCRIPTION_ID,
    token: generatePurchaseToken('valid'),
    startTimeMillis: String(now - 7 * 24 * 60 * 60 * 1000), // Started 7 days ago
    expiryTimeMillis: String(expiryTime),
    autoRenewing,
    priceCurrencyCode: 'LKR',
    priceAmountMicros: '294100000', // LKR 2,941
    countryCode: 'LK',
    developerPayload: 'developer_payload_' + crypto.randomBytes(8).toString('hex'),
    paymentState,
    ...(cancelled && { 
      cancellationTimeMillis: String(now - 1 * 24 * 60 * 60 * 1000),
      cancelReason: 0,
    }),
    orderId: generateOrderId(),
    linkedPurchaseToken: '',
    productId: PHARMA_SUBSCRIPTION_ID,
    profileName: 'Test Profile',
    profileId: 'test_profile_id',
    purchaseType: 0,
    acknowledgementState,
  };
}

/**
 * Subscription states for testing
 */
export const SUBSCRIPTION_STATES = {
  ACTIVE: generateSubscriptionPurchaseResponse({
    autoRenewing: true,
    paymentState: 1,
    expiryDaysFromNow: 25,
  }),
  
  EXPIRING_SOON: generateSubscriptionPurchaseResponse({
    autoRenewing: true,
    paymentState: 1,
    expiryDaysFromNow: 2,
  }),
  
  EXPIRED: generateSubscriptionPurchaseResponse({
    autoRenewing: false,
    paymentState: 1,
    expiryDaysFromNow: -1,
  }),

  CANCELLED: generateSubscriptionPurchaseResponse({
    autoRenewing: false,
    paymentState: 1,
    cancelled: true,
    expiryDaysFromNow: 15,
  }),

  TRIAL: generateSubscriptionPurchaseResponse({
    autoRenewing: true,
    paymentState: 0, // Not paid (free trial)
    expiryDaysFromNow: 14,
  }),

  UNACKNOWLEDGED: generateSubscriptionPurchaseResponse({
    autoRenewing: true,
    paymentState: 1,
    acknowledgementState: 0,
    expiryDaysFromNow: 30,
  }),
};

/**
 * Google Play webhook notification payloads (13 types)
 */
export const WEBHOOK_NOTIFICATIONS = {
  SUBSCRIPTION_PURCHASED: {
    version: '1.0',
    packageName: GOOGLE_PLAY_PACKAGE_NAME,
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: '1.0',
      notificationType: 4, // SUBSCRIPTION_PURCHASED
      purchaseToken: generatePurchaseToken('valid'),
      subscriptionId: PHARMA_SUBSCRIPTION_ID,
    },
  },

  SUBSCRIPTION_RENEWED: {
    version: '1.0',
    packageName: GOOGLE_PLAY_PACKAGE_NAME,
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: '1.0',
      notificationType: 2, // SUBSCRIPTION_RENEWED
      purchaseToken: generatePurchaseToken('valid'),
      subscriptionId: PHARMA_SUBSCRIPTION_ID,
    },
  },

  SUBSCRIPTION_CANCELED: {
    version: '1.0',
    packageName: GOOGLE_PLAY_PACKAGE_NAME,
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: '1.0',
      notificationType: 3, // SUBSCRIPTION_CANCELED
      purchaseToken: generatePurchaseToken('valid'),
      subscriptionId: PHARMA_SUBSCRIPTION_ID,
    },
  },

  SUBSCRIPTION_EXPIRED: {
    version: '1.0',
    packageName: GOOGLE_PLAY_PACKAGE_NAME,
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: '1.0',
      notificationType: 13, // SUBSCRIPTION_EXPIRED
      purchaseToken: generatePurchaseToken('valid'),
      subscriptionId: PHARMA_SUBSCRIPTION_ID,
    },
  },

  SUBSCRIPTION_ON_HOLD: {
    version: '1.0',
    packageName: GOOGLE_PLAY_PACKAGE_NAME,
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: '1.0',
      notificationType: 5, // SUBSCRIPTION_ON_HOLD
      purchaseToken: generatePurchaseToken('valid'),
      subscriptionId: PHARMA_SUBSCRIPTION_ID,
    },
  },

  SUBSCRIPTION_IN_GRACE_PERIOD: {
    version: '1.0',
    packageName: GOOGLE_PLAY_PACKAGE_NAME,
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: '1.0',
      notificationType: 6, // SUBSCRIPTION_IN_GRACE_PERIOD
      purchaseToken: generatePurchaseToken('valid'),
      subscriptionId: PHARMA_SUBSCRIPTION_ID,
    },
  },

  SUBSCRIPTION_RECOVERED: {
    version: '1.0',
    packageName: GOOGLE_PLAY_PACKAGE_NAME,
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: '1.0',
      notificationType: 1, // SUBSCRIPTION_RECOVERED
      purchaseToken: generatePurchaseToken('valid'),
      subscriptionId: PHARMA_SUBSCRIPTION_ID,
    },
  },

  SUBSCRIPTION_RESTARTED: {
    version: '1.0',
    packageName: GOOGLE_PLAY_PACKAGE_NAME,
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: '1.0',
      notificationType: 7, // SUBSCRIPTION_RESTARTED
      purchaseToken: generatePurchaseToken('valid'),
      subscriptionId: PHARMA_SUBSCRIPTION_ID,
    },
  },

  SUBSCRIPTION_PRICE_CHANGE_CONFIRMED: {
    version: '1.0',
    packageName: GOOGLE_PLAY_PACKAGE_NAME,
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: '1.0',
      notificationType: 8, // SUBSCRIPTION_PRICE_CHANGE_CONFIRMED
      purchaseToken: generatePurchaseToken('valid'),
      subscriptionId: PHARMA_SUBSCRIPTION_ID,
    },
  },

  SUBSCRIPTION_DEFERRED: {
    version: '1.0',
    packageName: GOOGLE_PLAY_PACKAGE_NAME,
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: '1.0',
      notificationType: 9, // SUBSCRIPTION_DEFERRED
      purchaseToken: generatePurchaseToken('valid'),
      subscriptionId: PHARMA_SUBSCRIPTION_ID,
    },
  },

  SUBSCRIPTION_PAUSED: {
    version: '1.0',
    packageName: GOOGLE_PLAY_PACKAGE_NAME,
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: '1.0',
      notificationType: 10, // SUBSCRIPTION_PAUSED
      purchaseToken: generatePurchaseToken('valid'),
      subscriptionId: PHARMA_SUBSCRIPTION_ID,
    },
  },

  SUBSCRIPTION_PAUSE_SCHEDULE_CHANGED: {
    version: '1.0',
    packageName: GOOGLE_PLAY_PACKAGE_NAME,
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: '1.0',
      notificationType: 11, // SUBSCRIPTION_PAUSE_SCHEDULE_CHANGED
      purchaseToken: generatePurchaseToken('valid'),
      subscriptionId: PHARMA_SUBSCRIPTION_ID,
    },
  },

  SUBSCRIPTION_REVOKED: {
    version: '1.0',
    packageName: GOOGLE_PLAY_PACKAGE_NAME,
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: '1.0',
      notificationType: 12, // SUBSCRIPTION_REVOKED
      purchaseToken: generatePurchaseToken('valid'),
      subscriptionId: PHARMA_SUBSCRIPTION_ID,
    },
  },
};

/**
 * Fraud detection test scenarios
 */
export const FRAUD_TEST_SCENARIOS = {
  // Legitimate purchases
  LEGITIMATE_NEW_USER: {
    email: 'pharmacy@legit.lk',
    businessType: 'pharmacy' as const,
    price: 2941,
    accountAgeDays: 30,
    previousPurchases: 0,
    expectedRiskLevel: 'LOW' as const,
  },

  LEGITIMATE_REPEAT_CUSTOMER: {
    email: 'lab@example.lk',
    businessType: 'laboratory' as const,
    price: 17650,
    accountAgeDays: 365,
    previousPurchases: 3,
    expectedRiskLevel: 'LOW' as const,
  },

  // Suspicious patterns
  VERY_NEW_ACCOUNT: {
    email: 'pharmacy@suspicious.lk',
    businessType: 'pharmacy' as const,
    price: 2941,
    accountAgeDays: 0.5, // Less than 1 day
    previousPurchases: 0,
    expectedRiskLevel: 'MEDIUM' as const,
  },

  MANY_REPEAT_PURCHASES: {
    email: 'lab@abuse.lk',
    businessType: 'laboratory' as const,
    price: 17650,
    accountAgeDays: 7,
    previousPurchases: 10, // Unusually high
    expectedRiskLevel: 'HIGH' as const,
  },

  SUSPICIOUSLY_LOW_PRICE: {
    email: 'pharmacy@fraud.lk',
    businessType: 'pharmacy' as const,
    price: 10, // Way too low
    accountAgeDays: 1,
    previousPurchases: 0,
    expectedRiskLevel: 'HIGH' as const,
  },

  SUSPICIOUSLY_HIGH_PRICE: {
    email: 'lab@fraud.lk',
    businessType: 'laboratory' as const,
    price: 150000, // Way too high
    accountAgeDays: 1,
    previousPurchases: 0,
    expectedRiskLevel: 'MEDIUM' as const,
  },
};

/**
 * Encode webhook payload (base64 encoding like Google Cloud Pub/Sub)
 */
export function encodeWebhookPayload(payload: any): string {
  const json = JSON.stringify(payload);
  return Buffer.from(json).toString('base64');
}

/**
 * Create full webhook message format (as received from Google Cloud Pub/Sub)
 */
export function createWebhookMessage(notificationPayload: any) {
  return {
    message: {
      data: encodeWebhookPayload(notificationPayload),
      messageId: 'message-' + crypto.randomBytes(8).toString('hex'),
      publishTime: new Date().toISOString(),
    },
  };
}
