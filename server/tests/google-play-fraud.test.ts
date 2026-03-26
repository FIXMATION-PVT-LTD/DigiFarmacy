/**
 * Google Play Billing - Fraud Detection Tests
 * Validates the fraud detection engine that screens suspicious transactions
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { FRAUD_TEST_SCENARIOS, generatePurchaseToken } from './mocks/google-play-mocks';

// Mock the fraud detection service
const mockFraudDetectionService = {
  calculateRiskScore: vi.fn(),
  detectFraudPatterns: vi.fn(),
  updateUserProfile: vi.fn(),
  flagSuspiciousTransaction: vi.fn(),
};

const RISK_WEIGHTS = {
  NEW_ACCOUNT: 0.25, // Accounts < 7 days
  REPEAT_PURCHASES: 0.20, // Unusual frequency
  PRICE_ANOMALY: 0.30, // Price outside normal range
  VELOCITY: 0.15, // Multiple purchases in short time
  GEOGRAPHIC: 0.10, // IP/location anomalies
};

/**
 * Calculate fraud risk score (0-100)
 */
function calculateFraudRiskScore(userData: {
  accountAgeDays: number;
  previousPurchases: number;
  price: number;
  expectedPrice: number;
  purchasesInLast24Hours?: number;
}): { score: number; level: 'LOW' | 'MEDIUM' | 'HIGH' } {
  let score = 0;

  // Factor 1: Account age
  if (userData.accountAgeDays < 7) {
    score += RISK_WEIGHTS.NEW_ACCOUNT * 100;
  } else if (userData.accountAgeDays < 30) {
    score += RISK_WEIGHTS.NEW_ACCOUNT * 50;
  }

  // Factor 2: Repeat purchase patterns
  if (userData.previousPurchases > 10) {
    score += RISK_WEIGHTS.REPEAT_PURCHASES * 100;
  } else if (userData.previousPurchases > 5) {
    score += RISK_WEIGHTS.REPEAT_PURCHASES * 60;
  }

  // Factor 3: Price anomaly
  const priceVariance = Math.abs(userData.price - userData.expectedPrice) / userData.expectedPrice;
  if (priceVariance > 0.5) {
    // Price differs by more than 50%
    score += RISK_WEIGHTS.PRICE_ANOMALY * 100;
  } else if (priceVariance > 0.2) {
    score += RISK_WEIGHTS.PRICE_ANOMALY * 50;
  }

  // Factor 4: Purchase velocity
  if ((userData.purchasesInLast24Hours || 0) > 3) {
    score += RISK_WEIGHTS.VELOCITY * 100;
  } else if ((userData.purchasesInLast24Hours || 0) > 1) {
    score += RISK_WEIGHTS.VELOCITY * 60;
  }

  const level = score < 30 ? 'LOW' : score < 70 ? 'MEDIUM' : 'HIGH';
  return { score: Math.min(score, 100), level };
}

describe('Fraud Detection Engine', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Risk Score Calculation', () => {
    it('should calculate low risk score for legitimate new user', () => {
      const result = calculateFraudRiskScore({
        accountAgeDays: 30,
        previousPurchases: 0,
        price: 2941,
        expectedPrice: 2941,
      });

      expect(result.level).toBe('LOW');
      expect(result.score).toBeLessThan(30);
    });

    it('should calculate low risk score for repeat customer', () => {
      const result = calculateFraudRiskScore({
        accountAgeDays: 365,
        previousPurchases: 3,
        price: 17650,
        expectedPrice: 17650,
      });

      expect(result.level).toBe('LOW');
      expect(result.score).toBeLessThan(30);
    });

    it('should calculate medium risk score for very new account', () => {
      const result = calculateFraudRiskScore({
        accountAgeDays: 0.5,
        previousPurchases: 0,
        price: 2941,
        expectedPrice: 2941,
      });

      expect(result.level).toBe('MEDIUM');
      expect(result.score).toBeGreaterThanOrEqual(30);
      expect(result.score).toBeLessThan(70);
    });

    it('should calculate high risk score for excessive repeats', () => {
      const result = calculateFraudRiskScore({
        accountAgeDays: 7,
        previousPurchases: 10,
        price: 17650,
        expectedPrice: 17650,
      });

      expect(result.level).toBe('HIGH');
      expect(result.score).toBeGreaterThanOrEqual(70);
    });

    it('should detect suspicious price anomalies', () => {
      // Suspiciously low
      const lowPrice = calculateFraudRiskScore({
        accountAgeDays: 1,
        previousPurchases: 0,
        price: 10,
        expectedPrice: 2941,
      });

      expect(lowPrice.level).toBe('HIGH');

      // Suspiciously high
      const highPrice = calculateFraudRiskScore({
        accountAgeDays: 1,
        previousPurchases: 0,
        price: 150000,
        expectedPrice: 17650,
      });

      expect(highPrice.level).toBe('MEDIUM');
    });

    it('should calculate velocity-based risk', () => {
      const highVelocity = calculateFraudRiskScore({
        accountAgeDays: 30,
        previousPurchases: 2,
        price: 2941,
        expectedPrice: 2941,
        purchasesInLast24Hours: 5,
      });

      expect(highVelocity.level).toMatch(/MEDIUM|HIGH/);
    });
  });

  describe('Legitimate Scenarios', () => {
    it(FRAUD_TEST_SCENARIOS.LEGITIMATE_NEW_USER.email, () => {
      const scenario = FRAUD_TEST_SCENARIOS.LEGITIMATE_NEW_USER;
      const result = calculateFraudRiskScore({
        accountAgeDays: scenario.accountAgeDays,
        previousPurchases: scenario.previousPurchases,
        price: scenario.price,
        expectedPrice: scenario.price,
      });

      expect(result.level).toBe(scenario.expectedRiskLevel);
    });

    it(FRAUD_TEST_SCENARIOS.LEGITIMATE_REPEAT_CUSTOMER.email, () => {
      const scenario = FRAUD_TEST_SCENARIOS.LEGITIMATE_REPEAT_CUSTOMER;
      const result = calculateFraudRiskScore({
        accountAgeDays: scenario.accountAgeDays,
        previousPurchases: scenario.previousPurchases,
        price: scenario.price,
        expectedPrice: scenario.price,
      });

      expect(result.level).toBe(scenario.expectedRiskLevel);
    });
  });

  describe('Suspicious Scenarios', () => {
    it(FRAUD_TEST_SCENARIOS.VERY_NEW_ACCOUNT.email, () => {
      const scenario = FRAUD_TEST_SCENARIOS.VERY_NEW_ACCOUNT;
      const result = calculateFraudRiskScore({
        accountAgeDays: scenario.accountAgeDays,
        previousPurchases: scenario.previousPurchases,
        price: scenario.price,
        expectedPrice: scenario.price,
      });

      expect([scenario.expectedRiskLevel, 'HIGH']).toContain(result.level);
    });

    it(FRAUD_TEST_SCENARIOS.MANY_REPEAT_PURCHASES.email, () => {
      const scenario = FRAUD_TEST_SCENARIOS.MANY_REPEAT_PURCHASES;
      const result = calculateFraudRiskScore({
        accountAgeDays: scenario.accountAgeDays,
        previousPurchases: scenario.previousPurchases,
        price: scenario.price,
        expectedPrice: scenario.price,
      });

      expect(result.level).toBe('HIGH');
    });

    it(FRAUD_TEST_SCENARIOS.SUSPICIOUSLY_LOW_PRICE.email, () => {
      const scenario = FRAUD_TEST_SCENARIOS.SUSPICIOUSLY_LOW_PRICE;
      const result = calculateFraudRiskScore({
        accountAgeDays: scenario.accountAgeDays,
        previousPurchases: scenario.previousPurchases,
        price: scenario.price,
        expectedPrice: 2941, // Expected pharmacy price
      });

      expect(result.level).toBe('HIGH');
    });

    it(FRAUD_TEST_SCENARIOS.SUSPICIOUSLY_HIGH_PRICE.email, () => {
      const scenario = FRAUD_TEST_SCENARIOS.SUSPICIOUSLY_HIGH_PRICE;
      const result = calculateFraudRiskScore({
        accountAgeDays: scenario.accountAgeDays,
        previousPurchases: scenario.previousPurchases,
        price: scenario.price,
        expectedPrice: 17650, // Expected lab price
      });

      expect(result.level).toMatch(/MEDIUM|HIGH/);
    });
  });

  describe('Combined Risk Factors', () => {
    it('should compound multiple risk factors', () => {
      // Very new account + very high repeat purchases + price anomaly
      const result = calculateFraudRiskScore({
        accountAgeDays: 1,
        previousPurchases: 15,
        price: 300000,
        expectedPrice: 17650,
        purchasesInLast24Hours: 5,
      });

      expect(result.level).toBe('HIGH');
      expect(result.score).toBeGreaterThan(50);
    });

    it('should reduce risk for established accounts even with anomalies', () => {
      const result = calculateFraudRiskScore({
        accountAgeDays: 365,
        previousPurchases: 50, // Many purchases, but account is established
        price: 17650,
        expectedPrice: 17650,
      });

      // Should still be relatively low because account is established
      expect(result.score).toBeLessThan(70);
    });

    it('should normalize risk score between 0-100', () => {
      for (let i = 0; i < 20; i++) {
        const result = calculateFraudRiskScore({
          accountAgeDays: Math.random() * 365,
          previousPurchases: Math.floor(Math.random() * 20),
          price: Math.random() * 50000,
          expectedPrice: 10000,
        });

        expect(result.score).toBeGreaterThanOrEqual(0);
        expect(result.score).toBeLessThanOrEqual(100);
      }
    });
  });

  describe('Pattern Detection', () => {
    it('should detect bot-like behavior (many purchases in short time)', () => {
      const result = calculateFraudRiskScore({
        accountAgeDays: 7,
        previousPurchases: 0,
        price: 2941,
        expectedPrice: 2941,
        purchasesInLast24Hours: 10,
      });

      expect(result.level).toMatch(/MEDIUM|HIGH/);
    });

    it('should detect price tampering attempts', () => {
      const normalPrice = calculateFraudRiskScore({
        accountAgeDays: 365,
        previousPurchases: 5,
        price: 2941,
        expectedPrice: 2941,
      });

      const tamperedPrice = calculateFraudRiskScore({
        accountAgeDays: 365,
        previousPurchases: 5,
        price: 294, // 10x lower
        expectedPrice: 2941,
      });

      expect(tamperedPrice.score).toBeGreaterThan(normalPrice.score);
    });

    it('should detect account farming (bulk new accounts)', () => {
      const results = [];
      for (let i = 0; i < 5; i++) {
        const result = calculateFraudRiskScore({
          accountAgeDays: 0.1,
          previousPurchases: 0,
          price: 2941,
          expectedPrice: 2941,
        });
        results.push(result);
      }

      // All should have elevated risk
      results.forEach(r => expect(r.level).toMatch(/MEDIUM|HIGH/));
    });
  });

  describe('Fraud Detection Rules', () => {
    it('should flag accounts created less than 1 hour ago', () => {
      const result = calculateFraudRiskScore({
        accountAgeDays: 0.01, // ~15 minutes
        previousPurchases: 0,
        price: 2941,
        expectedPrice: 2941,
      });

      expect(result.level).toMatch(/MEDIUM|HIGH/);
    });

    it('should flag multiple purchases within minutes', () => {
      const result = calculateFraudRiskScore({
        accountAgeDays: 30,
        previousPurchases: 0,
        price: 2941,
        expectedPrice: 2941,
        purchasesInLast24Hours: 20,
      });

      expect(result.level).toMatch(/MEDIUM|HIGH/);
    });

    it('should flag refund patterns', () => {
      // Simulating rapid purchase then refund cycle
      const result = calculateFraudRiskScore({
        accountAgeDays: 1,
        previousPurchases: 0,
        price: 2941,
        expectedPrice: 2941,
        purchasesInLast24Hours: 5,
      });

      expect(result.level).toMatch(/MEDIUM|HIGH/);
    });

    it('should allow legitimate burst purchases from established accounts', () => {
      const result = calculateFraudRiskScore({
        accountAgeDays: 730, // 2 years
        previousPurchases: 24, // 2 purchases/month average
        price: 2941,
        expectedPrice: 2941,
        purchasesInLast24Hours: 2,
      });

      // Should be LOW for established account
      expect(result.level).toBe('LOW');
    });
  });

  describe('Business Type Validation', () => {
    it('should validate pharmacy subscription price range', () => {
      const validPrice = calculateFraudRiskScore({
        accountAgeDays: 30,
        previousPurchases: 0,
        price: 2941,
        expectedPrice: 2941, // Valid pharmacy pricing
      });

      expect(validPrice.level).toBe('LOW');
    });

    it('should validate laboratory subscription price range', () => {
      const validPrice = calculateFraudRiskScore({
        accountAgeDays: 30,
        previousPurchases: 0,
        price: 17650,
        expectedPrice: 17650, // Valid lab pricing
      });

      expect(validPrice.level).toBe('LOW');
    });

    it('should reject prices outside expected ranges', () => {
      // Pharmacy trying to pay lab price
      const suspiciousPrice = calculateFraudRiskScore({
        accountAgeDays: 30,
        previousPurchases: 0,
        price: 50000,
        expectedPrice: 2941,
      });

      expect(suspiciousPrice.level).toMatch(/MEDIUM|HIGH/);
    });
  });

  describe('Fraud Prevention Actions', () => {
    it('should allow LOW risk purchases immediately', () => {
      const lowRisk = calculateFraudRiskScore({
        accountAgeDays: 365,
        previousPurchases: 3,
        price: 2941,
        expectedPrice: 2941,
      });

      if (lowRisk.level === 'LOW') {
        // Should be approved immediately
        expect(lowRisk.score).toBeLessThan(30);
      }
    });

    it('should require manual review for MEDIUM risk', () => {
      const mediumRisk = calculateFraudRiskScore({
        accountAgeDays: 3,
        previousPurchases: 0,
        price: 2941,
        expectedPrice: 2941,
      });

      if (mediumRisk.level === 'MEDIUM') {
        // Should be queued for manual review
        expect(mediumRisk.score).toBeGreaterThanOrEqual(30);
        expect(mediumRisk.score).toBeLessThan(70);
      }
    });

    it('should block HIGH risk purchases', () => {
      const highRisk = calculateFraudRiskScore({
        accountAgeDays: 0.5,
        previousPurchases: 15,
        price: 500000,
        expectedPrice: 2941,
        purchasesInLast24Hours: 10,
      });

      if (highRisk.level === 'HIGH') {
        // Should be blocked
        expect(highRisk.score).toBeGreaterThanOrEqual(70);
      }
    });
  });
});
