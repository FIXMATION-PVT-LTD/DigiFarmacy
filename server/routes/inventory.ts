import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { db } from '../db';
import {
  inventoryTransactions,
  inventoryVariances,
  pharmacyDetails,
} from '@shared/schema';
import { eq, and, desc, sql, countDistinct, avg } from 'drizzle-orm';

const router = Router();

/**
 * GET /daily?date=YYYY-MM-DD
 * Fetch daily inventory entries and variances for a specific date
 */
router.get('/daily', requireAuth, async (req: Request, res: Response) => {
  try {
    const { date } = req.query;
    const userId = (req.user as any)?.id;

    if (!date || typeof date !== 'string') {
      return res.status(400).json({ error: 'Date parameter required (YYYY-MM-DD format)' });
    }

    // Get pharmacy ID for this user
    const pharmacy = await db.query.pharmacyDetails.findFirst({
      where: eq(pharmacyDetails.userId, userId),
    });

    if (!pharmacy) {
      return res.status(403).json({ error: 'No pharmacy associated with this user' });
    }

    // Fetch entries for the date
    const entries = await db.query.inventoryTransactions.findMany({
      where: and(
        eq(inventoryTransactions.pharmacyId, pharmacy.id),
        eq(inventoryTransactions.date, date)
      ),
      orderBy: desc(inventoryTransactions.createdAt),
    });

    // Fetch variances for the date
    const variances = await db.query.inventoryVariances.findMany({
      where: and(
        eq(inventoryVariances.pharmacyId, pharmacy.id),
        eq(inventoryVariances.date, date),
        eq(inventoryVariances.status, 'flagged')
      ),
      orderBy: desc(inventoryVariances.createdAt),
    });

    return res.json({
      date,
      entries: entries.map(e => ({
        id: e.id,
        gtin: e.gtin,
        medicineName: e.medicineName,
        batchNumber: e.batchNumber,
        expiryDate: e.expiryDate,
        tabletsPerStrip: e.tabletsPerStrip,
        tabletsReceived: e.tabletsReceived,
        tabletsSold: e.tabletsSold,
        tabletsScanned: e.tabletsScanned,
        status: e.reconciliationStatus,
      })),
      variances: variances.map(v => ({
        id: v.id,
        medicineId: v.medicineId,
        medicineName: v.medicineName,
        manualCount: v.manualCount,
        scannedCount: v.scannedCount,
        variancePercent: v.variancePercent,
        status: v.status,
      })),
      totalEntries: entries.length,
      flaggedVariances: variances.length,
    });
  } catch (error) {
    console.error('Error fetching daily entries:', error);
    return res.status(500).json({ error: 'Failed to fetch daily entries' });
  }
});

/**
 * POST /daily-submit
 * Submit daily entries and trigger automatic reconciliation
 */
router.post('/daily-submit', requireAuth, async (req: Request, res: Response) => {
  try {
    const { date, entries } = req.body;
    const userId = (req.user as any)?.id;

    if (!date || !Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ error: 'Date and entries are required' });
    }

    // Get pharmacy ID for this user
    const pharmacy = await db.query.pharmacyDetails.findFirst({
      where: eq(pharmacyDetails.userId, userId),
    });

    if (!pharmacy) {
      return res.status(403).json({ error: 'No pharmacy associated with this user' });
    }

    // Insert all entries
    for (const entry of entries) {
      const existingEntry = await db.query.inventoryTransactions.findFirst({
        where: and(
          eq(inventoryTransactions.pharmacyId, pharmacy.id),
          eq(inventoryTransactions.date, date),
          eq(inventoryTransactions.gtin, entry.gtin),
          eq(inventoryTransactions.transactionType, 'MANUAL_RECEIPT')
        ),
      });

      if (!existingEntry) {
        await db.insert(inventoryTransactions).values({
          pharmacyId: pharmacy.id,
          date,
          transactionType: 'MANUAL_RECEIPT',
          gtin: entry.gtin,
          medicineName: entry.medicineName,
          batchNumber: entry.batchNumber,
          expiryDate: entry.expiryDate || null,
          tabletsPerStrip: entry.tabletsPerStrip || 10,
          tabletsReceived: entry.tabletsReceived || 0,
          tabletsSold: entry.tabletsSold || 0,
          userId,
          status: 'submitted',
        });
      } else {
        await db.update(inventoryTransactions)
          .set({
            tabletsReceived: entry.tabletsReceived || 0,
            tabletsSold: entry.tabletsSold || 0,
            status: 'submitted',
          })
          .where(eq(inventoryTransactions.id, existingEntry.id));
      }
    }

    // Calculate totals by GTIN
    const manualTotals = await db
      .select({
        gtin: inventoryTransactions.gtin,
        totalReceived: sql<number>`SUM(${inventoryTransactions.tabletsReceived})`,
        medicineName: inventoryTransactions.medicineName,
      })
      .from(inventoryTransactions)
      .where(
        and(
          eq(inventoryTransactions.pharmacyId, pharmacy.id),
          eq(inventoryTransactions.date, date),
          eq(inventoryTransactions.transactionType, 'MANUAL_RECEIPT')
        )
      )
      .groupBy(inventoryTransactions.gtin, inventoryTransactions.medicineName);

    const scannedTotals = await db
      .select({
        gtin: inventoryTransactions.gtin,
        totalScanned: sql<number>`SUM(${inventoryTransactions.tabletsScanned})`,
      })
      .from(inventoryTransactions)
      .where(
        and(
          eq(inventoryTransactions.pharmacyId, pharmacy.id),
          eq(inventoryTransactions.date, date),
          eq(inventoryTransactions.transactionType, 'SCAN')
        )
      )
      .groupBy(inventoryTransactions.gtin);

    // Create maps for faster lookup
    const manualMap = new Map(manualTotals.map(m => [m.gtin, m]));
    const scannedMap = new Map(scannedTotals.map(s => [s.gtin, s]));

    // Calculate variances and flag if needed
    for (const [gtin, manualData] of manualMap.entries()) {
      const scannedData = scannedMap.get(gtin);
      const manualCount = (manualData.totalReceived as unknown as number) || 0;
      const scannedCount = (scannedData?.totalScanned as unknown as number) || 0;
      const variance = Math.abs(manualCount - scannedCount);
      const variancePercent = manualCount > 0 ? (variance / manualCount) * 100 : 0;

      // Flag if variance > 5%
      if (variancePercent > 5) {
        const existingVariance = await db.query.inventoryVariances.findFirst({
          where: and(
            eq(inventoryVariances.pharmacyId, pharmacy.id),
            eq(inventoryVariances.date, date),
            eq(inventoryVariances.medicineId, gtin)
          ),
        });

        if (!existingVariance) {
          await db.insert(inventoryVariances).values({
            pharmacyId: pharmacy.id,
            date,
            medicineId: gtin,
            medicineName: manualData.medicineName,
            manualCount,
            scannedCount,
            variance,
            variancePercent: variancePercent.toString(),
            status: 'flagged',
          });
        } else {
          await db.update(inventoryVariances)
            .set({
              manualCount,
              scannedCount,
              variance,
              variancePercent: variancePercent.toString(),
              status: 'flagged',
            })
            .where(
              and(
                eq(inventoryVariances.pharmacyId, pharmacy.id),
                eq(inventoryVariances.date, date),
                eq(inventoryVariances.medicineId, gtin)
              )
            );
        }
      }
    }

    return res.json({
      success: true,
      message: 'Daily inventory submitted and reconciled',
      entriesProcessed: entries.length,
    });
  } catch (error) {
    console.error('Error submitting daily inventory:', error);
    return res.status(500).json({ error: 'Failed to submit daily inventory' });
  }
});

/**
 * POST /variance/:medicineId/approve
 * Approve a flagged variance
 */
router.post('/variance/:medicineId/approve', requireAuth, async (req: Request, res: Response) => {
  try {
    const { medicineId } = req.params;
    const { date, notes } = req.body;
    const userId = (req.user as any)?.id;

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

    await db.update(inventoryVariances)
      .set({
        status: 'approved',
        reviewedAt: new Date(),
        reviewedBy: userId,
        notes,
      })
      .where(
        and(
          eq(inventoryVariances.pharmacyId, pharmacy.id),
          eq(inventoryVariances.date, date),
          eq(inventoryVariances.medicineId, medicineId)
        )
      );

    return res.json({ success: true, message: 'Variance approved' });
  } catch (error) {
    console.error('Error approving variance:', error);
    return res.status(500).json({ error: 'Failed to approve variance' });
  }
});

/**
 * GET /daily-summary
 * Get performance metrics over last 30 days
 */
router.get('/daily-summary', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req.user as any)?.id;

    // Get pharmacy ID for this user
    const pharmacy = await db.query.pharmacyDetails.findFirst({
      where: eq(pharmacyDetails.userId, userId),
    });

    if (!pharmacy) {
      return res.status(403).json({ error: 'No pharmacy associated with this user' });
    }

    const summary = await db
      .select({
        date: inventoryVariances.date,
        medicinesTracked: countDistinct(inventoryVariances.medicineId),
        flaggedVariances: sql<number>`COUNT(CASE WHEN ${inventoryVariances.status} = 'flagged' THEN 1 END)`,
        avgVariancePercent: avg(inventoryVariances.variancePercent),
      })
      .from(inventoryVariances)
      .where(eq(inventoryVariances.pharmacyId, pharmacy.id))
      .groupBy(inventoryVariances.date)
      .orderBy(desc(inventoryVariances.date))
      .limit(30);

    return res.json({
      summary,
      totalRecords: summary.length,
    });
  } catch (error) {
    console.error('Error fetching summary:', error);
    return res.status(500).json({ error: 'Failed to fetch summary' });
  }
});

export default router;