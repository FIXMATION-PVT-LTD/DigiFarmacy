import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { db } from '../db';
import {
  pharmacyStockVisibility,
  pharmacyDetails,
  profiles,
  inventoryTransactions,
} from '@shared/schema';
import { eq, and, sql, ilike, desc, lte } from 'drizzle-orm';

const router = Router();

// Simple in-memory cache for stock visibility (invalidate every 5 minutes)
const stockCache = new Map<string, { data: any; timestamp: number }>();
const CACHE_DURATION_MS = 5 * 60 * 1000; // 5 minutes

function getCacheKey(pharmacyId: string): string {
  return `stock_${pharmacyId}`;
}

function isCacheValid(timestamp: number): boolean {
  return Date.now() - timestamp < CACHE_DURATION_MS;
}

/**
 * POST /update-stock
 * Publish pharmacy's current stock to the network
 * Called after daily reconciliation or whenever stock changes
 */
router.post('/update-stock', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req.user as any)?.id;
    const { date } = req.body;

    if (!date) {
      return res.status(400).json({ error: 'Date is required' });
    }

    // Get pharmacy ID for this user
    const pharmacy = await db.query.pharmacyDetails.findFirst({
      where: eq(pharmacyDetails.userId, userId),
    });

    if (!pharmacy) {
      return res.status(403).json({ error: 'No pharmacy associated with this user' });
    }

    // Get all medicines from inventory transactions for this date
    const medicines = await db
      .select({
        gtin: inventoryTransactions.gtin,
        medicineName: inventoryTransactions.medicineName,
        batchNumber: inventoryTransactions.batchNumber,
        expiryDate: inventoryTransactions.expiryDate,
        tabletsPerStrip: inventoryTransactions.tabletsPerStrip,
        quantityReceived: sql<number>`COALESCE(SUM(CASE WHEN ${inventoryTransactions.transactionType} = 'MANUAL_RECEIPT' THEN ${inventoryTransactions.tabletsReceived} ELSE 0 END), 0)`,
        quantitySold: sql<number>`COALESCE(SUM(CASE WHEN ${inventoryTransactions.transactionType} = 'MANUAL_SALE' THEN ${inventoryTransactions.tabletsSold} ELSE 0 END), 0)`,
      })
      .from(inventoryTransactions)
      .where(
        and(
          eq(inventoryTransactions.pharmacyId, pharmacy.id),
          eq(inventoryTransactions.date, date)
        )
      )
      .groupBy(
        inventoryTransactions.gtin,
        inventoryTransactions.medicineName,
        inventoryTransactions.batchNumber,
        inventoryTransactions.expiryDate,
        inventoryTransactions.tabletsPerStrip
      );

    // Calculate available quantity and publish to network
    const stockUpdates = medicines.map(m => {
      const quantityReceived = (m.quantityReceived as unknown as number) || 0;
      const quantitySold = (m.quantitySold as unknown as number) || 0;
      const quantityAvailable = Math.max(0, quantityReceived - quantitySold);

      return {
        pharmacyId: pharmacy.id,
        gtin: m.gtin,
        medicineName: m.medicineName,
        batchNumber: m.batchNumber,
        quantityAvailable,
        tabletsPerStrip: m.tabletsPerStrip,
        unitPrice: 0, // Default price, should be updated from pricing table
        isPromotional: false,
        promotionDiscount: null,
        promotionEndDate: null,
        expiryDate: m.expiryDate,
        confidenceLevel: 'REAL_TIME' as const,
      };
    });

    // Remove expired visibility records for this pharmacy
    await db.delete(pharmacyStockVisibility)
      .where(
        and(
          eq(pharmacyStockVisibility.pharmacyId, pharmacy.id),
          sql`${pharmacyStockVisibility.expiryDate} < NOW()`
        )
      );

    // Upsert stock visibility (update if exists, insert if not)
    for (const stock of stockUpdates) {
      const existing = await db.query.pharmacyStockVisibility.findFirst({
        where: and(
          eq(pharmacyStockVisibility.pharmacyId, pharmacy.id),
          eq(pharmacyStockVisibility.gtin, stock.gtin),
          eq(pharmacyStockVisibility.batchNumber, stock.batchNumber)
        ),
      });

      if (existing) {
        await db.update(pharmacyStockVisibility)
          .set({
            quantityAvailable: stock.quantityAvailable,
            confidenceLevel: 'REAL_TIME',
            updatedAt: new Date(),
          })
          .where(eq(pharmacyStockVisibility.id, existing.id));
      } else {
        await db.insert(pharmacyStockVisibility).values(stock);
      }
    }

    // Invalidate cache for this pharmacy
    stockCache.delete(getCacheKey(pharmacy.id));

    return res.json({
      success: true,
      message: 'Stock published to network',
      medicinesPublished: stockUpdates.length,
    });
  } catch (error) {
    console.error('Error updating stock:', error);
    return res.status(500).json({ error: 'Failed to update stock' });
  }
});

/**
 * GET /search?medicine=&latitude=&longitude=&radius=5
 * Search for medicines across nearby pharmacies
 * Radius is in kilometers, defaults to 5km
 */
router.get('/search', requireAuth, async (req: Request, res: Response) => {
  try {
    const { medicine, latitude, longitude, radius = '5' } = req.query;
    const userId = (req.user as any)?.id;

    if (!medicine || !latitude || !longitude) {
      return res.status(400).json({
        error: 'medicine, latitude, and longitude parameters are required',
      });
    }

    const radiusKm = parseFloat(radius as string) || 5;

    // Get current user's pharmacy to exclude from results
    const userPharmacy = await db.query.pharmacyDetails.findFirst({
      where: eq(pharmacyDetails.userId, userId),
    });

    // Calculate distance using Haversine formula in SQL
    // Distance in kilometers: 6371 is Earth's radius in km
    const medicineSearch = (medicine as string).toLowerCase();
    const latNum = parseFloat(latitude as string);
    const lonNum = parseFloat(longitude as string);

    const results = await db
      .select({
        id: pharmacyStockVisibility.id,
        pharmacyId: pharmacyStockVisibility.pharmacyId,
        gtin: pharmacyStockVisibility.gtin,
        medicineName: pharmacyStockVisibility.medicineName,
        batchNumber: pharmacyStockVisibility.batchNumber,
        quantityAvailable: pharmacyStockVisibility.quantityAvailable,
        unitPrice: pharmacyStockVisibility.unitPrice,
        expiryDate: pharmacyStockVisibility.expiryDate,
        isPromotional: pharmacyStockVisibility.isPromotional,
        promotionDiscount: pharmacyStockVisibility.promotionDiscount,
        confidenceLevel: pharmacyStockVisibility.confidenceLevel,
        pharmacyName: pharmacyDetails.businessName,
        pharmacyPhone: pharmacyDetails.contactPhone,
        pharmacyEmail: pharmacyDetails.contactEmail,
        latitude: pharmacyDetails.latitude,
        longitude: pharmacyDetails.longitude,
        distance: sql<number>`
          6371 * acos(
            cos(radians(${latNum})) * cos(radians(cast(${pharmacyDetails.latitude} as float))) *
            cos(radians(cast(${pharmacyDetails.longitude} as float)) - radians(${lonNum})) +
            sin(radians(${latNum})) * sin(radians(cast(${pharmacyDetails.latitude} as float)))
          )
        `,
      })
      .from(pharmacyStockVisibility)
      .innerJoin(pharmacyDetails, eq(pharmacyStockVisibility.pharmacyId, pharmacyDetails.id))
      .where(
        and(
          ilike(pharmacyStockVisibility.medicineName, `%${medicineSearch}%`),
          sql`quantityAvailable > 0`,
          sql`6371 * acos(
            cos(radians(${latNum})) * cos(radians(cast(${pharmacyDetails.latitude} as float))) *
            cos(radians(cast(${pharmacyDetails.longitude} as float)) - radians(${lonNum})) +
            sin(radians(${latNum})) * sin(radians(cast(${pharmacyDetails.latitude} as float)))
          ) <= ${radiusKm}`,
          // Exclude user's own pharmacy
          userPharmacy ? sql`${pharmacyStockVisibility.pharmacyId} != ${userPharmacy.id}` : undefined
        )
      )
      .orderBy(sql`distance ASC`);

    return res.json({
      query: {
        medicine,
        latitude: latNum,
        longitude: lonNum,
        radiusKm,
      },
      results: results.map(r => ({
        id: r.id,
        medicine: {
          gtin: r.gtin,
          name: r.medicineName,
          batch: r.batchNumber,
          expiry: r.expiryDate,
          quantity: r.quantityAvailable,
          price: r.unitPrice,
          isPromotional: r.isPromotional,
          discount: r.promotionDiscount,
        },
        pharmacy: {
          id: r.pharmacyId,
          name: r.pharmacyName,
          phone: r.pharmacyPhone,
          email: r.pharmacyEmail,
          latitude: r.latitude,
          longitude: r.longitude,
          distanceKm: Math.round((r.distance as number) * 10) / 10, // Round to 1 decimal
        },
        dataConfidence: r.confidenceLevel,
        lastUpdated: new Date().toISOString(),
      })),
      totalResults: results.length,
    });
  } catch (error) {
    console.error('Error searching medicines:', error);
    return res.status(500).json({ error: 'Failed to search medicines' });
  }
});

/**
 * GET /nearby?latitude=&longitude=&radius=5
 * Get all available medicines from nearby pharmacies
 */
router.get('/nearby', requireAuth, async (req: Request, res: Response) => {
  try {
    const { latitude, longitude, radius = '5' } = req.query;
    const userId = (req.user as any)?.id;

    if (!latitude || !longitude) {
      return res.status(400).json({
        error: 'latitude and longitude parameters are required',
      });
    }

    const radiusKm = parseFloat(radius as string) || 5;
    const latNum = parseFloat(latitude as string);
    const lonNum = parseFloat(longitude as string);

    // Get current user's pharmacy to exclude from results
    const userPharmacy = await db.query.pharmacyDetails.findFirst({
      where: eq(pharmacyDetails.userId, userId),
    });

    const results = await db
      .select({
        pharmacyId: pharmacyStockVisibility.pharmacyId,
        pharmacyName: pharmacyDetails.businessName,
        pharmacyPhone: pharmacyDetails.contactPhone,
        pharmacyEmail: pharmacyDetails.contactEmail,
        latitude: pharmacyDetails.latitude,
        longitude: pharmacyDetails.longitude,
        medicine: sql<string>`json_build_object(
          'gtin', ${pharmacyStockVisibility.gtin},
          'name', ${pharmacyStockVisibility.medicineName},
          'batch', ${pharmacyStockVisibility.batchNumber},
          'quantity', ${pharmacyStockVisibility.quantityAvailable},
          'price', ${pharmacyStockVisibility.unitPrice},
          'expiry', ${pharmacyStockVisibility.expiryDate}
        )`,
        distance: sql<number>`
          6371 * acos(
            cos(radians(${latNum})) * cos(radians(cast(${pharmacyDetails.latitude} as float))) *
            cos(radians(cast(${pharmacyDetails.longitude} as float)) - radians(${lonNum})) +
            sin(radians(${latNum})) * sin(radians(cast(${pharmacyDetails.latitude} as float)))
          )
        `,
      })
      .from(pharmacyStockVisibility)
      .innerJoin(pharmacyDetails, eq(pharmacyStockVisibility.pharmacyId, pharmacyDetails.id))
      .where(
        and(
          sql`${pharmacyStockVisibility.quantityAvailable} > 0`,
          sql`6371 * acos(
            cos(radians(${latNum})) * cos(radians(cast(${pharmacyDetails.latitude} as float))) *
            cos(radians(cast(${pharmacyDetails.longitude} as float)) - radians(${lonNum})) +
            sin(radians(${latNum})) * sin(radians(cast(${pharmacyDetails.latitude} as float)))
          ) <= ${radiusKm}`,
          userPharmacy ? sql`${pharmacyStockVisibility.pharmacyId} != ${userPharmacy.id}` : undefined
        )
      )
      .orderBy(sql`distance ASC`)
      .limit(50);

    return res.json({
      query: {
        latitude: latNum,
        longitude: lonNum,
        radiusKm,
      },
      nearbyPharmacies: results.map(r => ({
        id: r.pharmacyId,
        name: r.pharmacyName,
        phone: r.pharmacyPhone,
        email: r.pharmacyEmail,
        latitude: r.latitude,
        longitude: r.longitude,
        distanceKm: Math.round((r.distance as number) * 10) / 10,
      })),
      totalPharmacies: results.length,
    });
  } catch (error) {
    console.error('Error fetching nearby pharmacies:', error);
    return res.status(500).json({ error: 'Failed to fetch nearby pharmacies' });
  }
});

/**
 * GET /health
 * Check if pharmacy stock network is reachable
 */
router.get('/health', (req: Request, res: Response) => {
  return res.json({
    status: 'ok',
    service: 'pharmacy-network',
    cacheSize: stockCache.size,
    timestamp: new Date().toISOString(),
  });
});

export default router;