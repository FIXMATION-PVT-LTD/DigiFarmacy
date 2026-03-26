import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { AlertCircle, Plus, Trash2, CheckCircle, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

interface MedicineEntry {
  id?: string;
  gtin: string;
  medicineName: string;
  batchNumber: string;
  expiryDate: string;
  tabletsPerStrip: number;
  tabletsReceived: number;
  tabletsSold: number;
  status?: 'pending' | 'submitted' | 'reconciled';
}

interface InventoryVariance {
  medicineId: string;
  medicineName: string;
  manualCount: number;
  scannedCount: number;
  variance: number;
  variancePercent: number;
  status: 'flagged' | 'approved';
}

const DailyInventoryManager: React.FC = () => {
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [entries, setEntries] = useState<MedicineEntry[]>([]);
  const [newEntry, setNewEntry] = useState<MedicineEntry>({
    gtin: '',
    medicineName: '',
    batchNumber: '',
    expiryDate: '',
    tabletsPerStrip: 10,
    tabletsReceived: 0,
    tabletsSold: 0,
  });
  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [variances, setVariances] = useState<InventoryVariance[]>([]);
  const [reconciliationStatus, setReconciliationStatus] = useState<'pending' | 'reconciling' | 'complete'>('pending');

  // Load entries for selected date
  useEffect(() => {
    fetchDailyEntries();
  }, [date]);

  const fetchDailyEntries = async () => {
    try {
      const response = await fetch(`/api/inventory/daily?date=${date}`, {
        credentials: 'include',
      });
      if (response.ok) {
        const data = await response.json();
        setEntries(data.entries || []);
        setVariances(data.variances || []);
      }
    } catch (error) {
      console.error('Error fetching daily entries:', error);
      toast.error('Failed to load daily entries');
    }
  };

  const addEntry = () => {
    if (!newEntry.gtin || !newEntry.medicineName || !newEntry.batchNumber) {
      toast.error('Please fill in all required fields');
      return;
    }

    const entry: MedicineEntry = {
      id: `entry_${Date.now()}`,
      ...newEntry,
      status: 'pending',
    };

    setEntries([...entries, entry]);
    setNewEntry({
      gtin: '',
      medicineName: '',
      batchNumber: '',
      expiryDate: '',
      tabletsPerStrip: 10,
      tabletsReceived: 0,
      tabletsSold: 0,
    });
    toast.success('Entry added');
  };

  const deleteEntry = (id: string | undefined) => {
    if (!id) return;
    setEntries(entries.filter(e => e.id !== id));
    toast.success('Entry removed');
  };

  const submitDaily = async () => {
    if (entries.length === 0) {
      toast.error('Please add at least one entry');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/inventory/daily-submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          date,
          entries,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setEntries(data.entries || entries);
        setVariances(data.variances || []);
        setReconciliationStatus('reconciling');
        toast.success('Daily inventory submitted for reconciliation');
      } else {
        toast.error('Failed to submit daily inventory');
      }
    } catch (error) {
      console.error('Error submitting inventory:', error);
      toast.error('Error submitting inventory');
    } finally {
      setIsSubmitting(false);
    }
  };

  const approveVariance = async (varianceId: string) => {
    try {
      const response = await fetch(`/api/inventory/variance/${varianceId}/approve`, {
        method: 'POST',
        credentials: 'include',
      });

      if (response.ok) {
        setVariances(variances.map(v =>
          v.medicineId === varianceId ? { ...v, status: 'approved' } : v
        ));
        toast.success('Variance approved');
      }
    } catch (error) {
      console.error('Error approving variance:', error);
      toast.error('Failed to approve variance');
    }
  };

  const totalReceivedTablets = entries.reduce((sum, e) => sum + e.tabletsReceived, 0);
  const totalSoldTablets = entries.reduce((sum, e) => sum + e.tabletsSold, 0);
  const flaggedVariances = variances.filter(v => v.status === 'flagged').length;

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">Daily Inventory Manager</h1>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="px-4 py-2 border rounded-lg"
        />
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Total Received</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{totalReceivedTablets}</p>
            <p className="text-xs text-gray-500">tablets</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Total Sold</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{totalSoldTablets}</p>
            <p className="text-xs text-gray-500">tablets</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Entries</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{entries.length}</p>
            <p className="text-xs text-gray-500">medicines</p>
          </CardContent>
        </Card>
      </div>

      {/* Variances Alert */}
      {flaggedVariances > 0 && (
        <Card className="border-yellow-200 bg-yellow-50">
          <CardHeader>
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-yellow-600" />
              <CardTitle className="text-yellow-900">Variance Detected</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {variances.filter(v => v.status === 'flagged').map((variance) => (
              <div key={variance.medicineId} className="flex justify-between items-center p-3 bg-white rounded">
                <div>
                  <p className="font-medium">{variance.medicineName}</p>
                  <p className="text-sm text-gray-600">
                    Manual: {variance.manualCount} | Scanned: {variance.scannedCount} | Variance: {variance.variance} ({variance.variancePercent.toFixed(1)}%)
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => approveVariance(variance.medicineId)}
                >
                  Review & Approve
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Add Entry Form */}
      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>Add Medicine Entry</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium">GTIN (Barcode)</label>
                <Input
                  value={newEntry.gtin}
                  onChange={(e) => setNewEntry({ ...newEntry, gtin: e.target.value })}
                  placeholder="123456789012"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Medicine Name</label>
                <Input
                  value={newEntry.medicineName}
                  onChange={(e) => setNewEntry({ ...newEntry, medicineName: e.target.value })}
                  placeholder="Paracetamol 500mg"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Batch Number</label>
                <Input
                  value={newEntry.batchNumber}
                  onChange={(e) => setNewEntry({ ...newEntry, batchNumber: e.target.value })}
                  placeholder="BATCH-2025-001"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Expiry Date</label>
                <Input
                  type="date"
                  value={newEntry.expiryDate}
                  onChange={(e) => setNewEntry({ ...newEntry, expiryDate: e.target.value })}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Tablets per Strip</label>
                <Input
                  type="number"
                  value={newEntry.tabletsPerStrip}
                  onChange={(e) => setNewEntry({ ...newEntry, tabletsPerStrip: parseInt(e.target.value) })}
                  min="1"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Tablets Received Today</label>
                <Input
                  type="number"
                  value={newEntry.tabletsReceived}
                  onChange={(e) => setNewEntry({ ...newEntry, tabletsReceived: parseInt(e.target.value) })}
                  min="0"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Tablets Sold Today</label>
                <Input
                  type="number"
                  value={newEntry.tabletsSold}
                  onChange={(e) => setNewEntry({ ...newEntry, tabletsSold: parseInt(e.target.value) })}
                  min="0"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={addEntry} className="bg-green-600">
                <Plus className="h-4 w-4 mr-2" />
                Add Entry
              </Button>
              <Button onClick={() => setShowForm(false)} variant="outline">
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {!showForm && (
        <Button onClick={() => setShowForm(true)} className="w-full">
          <Plus className="h-4 w-4 mr-2" />
          Add Medicine Entry
        </Button>
      )}

      {/* Entries List */}
      <Card>
        <CardHeader>
          <CardTitle>Today's Entries ({entries.length})</CardTitle>
          <CardDescription>Manual received/sold tracking for medicines without QR codes</CardDescription>
        </CardHeader>
        <CardContent>
          {entries.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No entries yet. Add one to get started.</p>
          ) : (
            <div className="space-y-3">
              {entries.map((entry) => (
                <div key={entry.id} className="flex justify-between items-center p-4 bg-gray-50 rounded-lg border">
                  <div className="flex-1">
                    <h3 className="font-medium">{entry.medicineName}</h3>
                    <p className="text-sm text-gray-600">
                      Batch: {entry.batchNumber} | Expiry: {entry.expiryDate}
                    </p>
                    <p className="text-sm text-gray-600">
                      📥 Received: {entry.tabletsReceived} | 📤 Sold: {entry.tabletsSold}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Badge variant={entry.status === 'reconciled' ? 'outline' : 'secondary'}>
                      {entry.status || 'pending'}
                    </Badge>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => deleteEntry(entry.id)}
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Submit Button */}
      {entries.length > 0 && (
        <Button
          onClick={submitDaily}
          disabled={isSubmitting || reconciliationStatus === 'complete'}
          className="w-full bg-blue-600 padding-lg h-12"
        >
          {isSubmitting ? 'Submitting...' : reconciliationStatus === 'complete' ? 'Submitted' : 'Submit Daily Inventory'}
        </Button>
      )}

      {/* Reconciliation Status */}
      {reconciliationStatus !== 'pending' && (
        <Card className="bg-blue-50 border-blue-200">
          <CardHeader>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-blue-600" />
              <CardTitle className="text-blue-900">Reconciliation in Progress</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="text-sm text-blue-800">
            The system is now reconciling your manual entries with QR scans. This usually takes 5-10 minutes. You'll receive notifications for any variances.
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default DailyInventoryManager;
