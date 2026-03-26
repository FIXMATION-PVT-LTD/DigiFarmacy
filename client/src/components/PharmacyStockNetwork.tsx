import React, { useState, useEffect } from 'react';
import { Search, MapPin, Phone, TrendingUp, AlertCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface MedicineSearchResult {
  id: string;
  medicine: {
    gtin: string;
    name: string;
    batch: string;
    expiry: string;
    quantity: number;
    price: number;
    isPromotional: boolean;
    discount?: number;
  };
  pharmacy: {
    id: string;
    name: string;
    phone: string;
    email: string;
    latitude: number;
    longitude: number;
    distanceKm: number;
  };
  dataConfidence: string;
  lastUpdated: string;
}

interface PharmacyNearby {
  id: string;
  name: string;
  phone: string;
  email: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
}

export default function PharmacyStockNetwork() {
  const [searchMedicine, setSearchMedicine] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radius, setRadius] = useState('5');
  const [results, setResults] = useState<MedicineSearchResult[]>([]);
  const [nearbyPharmacies, setNearbyPharmacies] = useState<PharmacyNearby[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'search' | 'nearby'>('search');
  const [locationName, setLocationName] = useState('');

  // Get user's current location
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        position => {
          const lat = position.coords.latitude.toFixed(6);
          const lon = position.coords.longitude.toFixed(6);
          setLatitude(lat);
          setLongitude(lon);
          
          // Try to get location name using reverse geocoding
          reverseGeocode(lat, lon);
        },
        error => {
          console.error('Error getting location:', error);
          toast.error('Unable to access your location. Please enable location services.');
        }
      );
    }
  }, []);

  const reverseGeocode = async (lat: string, lon: string) => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`
      );
      const data = await response.json();
      if (data.address?.city || data.address?.town) {
        setLocationName(data.address.city || data.address.town);
      }
    } catch (error) {
      console.error('Error reverse geocoding:', error);
    }
  };

  const handleSearchMedicines = async () => {
    if (!searchMedicine.trim()) {
      toast.error('Please enter a medicine name');
      return;
    }

    if (!latitude || !longitude) {
      toast.error('Location not available. Please enable location services.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(
        `/api/pharmacy-network/search?medicine=${encodeURIComponent(searchMedicine)}&latitude=${latitude}&longitude=${longitude}&radius=${radius}`
      );

      if (!response.ok) {
        throw new Error('Search failed');
      }

      const data = await response.json();
      setResults(data.results);

      if (data.results.length === 0) {
        toast.info('No pharmacies found with this medicine nearby');
      } else {
        toast.success(`Found ${data.results.length} pharmacies with ${searchMedicine}`);
      }
    } catch (error) {
      console.error('Error searching medicines:', error);
      toast.error('Failed to search medicines');
    } finally {
      setLoading(false);
    }
  };

  const handleSearchNearby = async () => {
    if (!latitude || !longitude) {
      toast.error('Location not available. Please enable location services.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(
        `/api/pharmacy-network/nearby?latitude=${latitude}&longitude=${longitude}&radius=${radius}`
      );

      if (!response.ok) {
        throw new Error('Search failed');
      }

      const data = await response.json();
      setNearbyPharmacies(data.nearbyPharmacies);

      if (data.nearbyPharmacies.length === 0) {
        toast.info('No pharmacies found within the specified radius');
      } else {
        toast.success(`Found ${data.nearbyPharmacies.length} nearby pharmacies`);
      }
    } catch (error) {
      console.error('Error fetching nearby pharmacies:', error);
      toast.error('Failed to fetch nearby pharmacies');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">Pharmacy Stock Network</h1>
        <p className="text-gray-600 mt-2">
          Search for medicines across nearby pharmacies
          {locationName && ` • ${locationName}`}
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-2 border-b">
        <button
          onClick={() => setActiveTab('search')}
          className={`px-4 py-3 font-medium border-b-2 transition ${
            activeTab === 'search'
              ? 'border-blue-500 text-blue-600'
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          Search Medicine
        </button>
        <button
          onClick={() => setActiveTab('nearby')}
          className={`px-4 py-3 font-medium border-b-2 transition ${
            activeTab === 'nearby'
              ? 'border-blue-500 text-blue-600'
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          Nearby Pharmacies
        </button>
      </div>

      {/* Search Controls */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="w-5 h-5" />
            {activeTab === 'search' ? 'Find Medicines' : 'Find Pharmacies'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Location Info */}
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-md text-sm">
            <p>📍 <strong>Your location:</strong> {latitude ? `${latitude}, ${longitude}` : 'Getting location...'}</p>
          </div>

          {/* Search Inputs */}
          {activeTab === 'search' && (
            <div>
              <label className="block text-sm font-medium mb-2">Medicine Name</label>
              <Input
                placeholder="e.g., Paracetamol, Aspirin, Amoxicillin..."
                value={searchMedicine}
                onChange={e => setSearchMedicine(e.target.value)}
                onKeyPress={e => e.key === 'Enter' && handleSearchMedicines()}
              />
            </div>
          )}

          {/* Radius Selector */}
          <div>
            <label className="block text-sm font-medium mb-2">Search Radius (km)</label>
            <select
              value={radius}
              onChange={e => setRadius(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
            >
              <option value="1">1 km</option>
              <option value="2">2 km</option>
              <option value="5">5 km</option>
              <option value="10">10 km</option>
              <option value="15">15 km</option>
              <option value="20">20 km</option>
            </select>
          </div>

          {/* Search Button */}
          <Button
            onClick={activeTab === 'search' ? handleSearchMedicines : handleSearchNearby}
            disabled={loading}
            className="w-full"
          >
            {loading ? 'Searching...' : `Search ${activeTab === 'search' ? 'Medicines' : 'Pharmacies'}`}
          </Button>
        </CardContent>
      </Card>

      {/* Results */}
      <div className="space-y-4">
        {activeTab === 'search' && results.length > 0 && (
          <div>
            <h3 className="text-lg font-semibold mb-4">
              Results ({results.length})
            </h3>
            {results.map(result => (
              <Card key={result.id} className="mb-4 hover:shadow-lg transition">
                <CardContent className="pt-6">
                  {/* Medicine Info */}
                  <div className="mb-4 pb-4 border-b">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <h4 className="text-lg font-semibold text-blue-700">
                          {result.medicine.name}
                        </h4>
                        <p className="text-sm text-gray-600">
                          Batch: {result.medicine.batch} • Expiry: {result.medicine.expiry}
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-bold text-green-600">
                          {result.medicine.quantity}
                        </div>
                        <p className="text-xs text-gray-600">tablets available</p>
                      </div>
                    </div>

                    {result.medicine.isPromotional && (
                      <Badge className="bg-red-500 hover:bg-red-600">
                        {result.medicine.discount}% OFF
                      </Badge>
                    )}

                    <p className="text-sm mt-2">
                      <strong>Price:</strong> LKR {result.medicine.price.toFixed(2)} per tablet
                    </p>
                  </div>

                  {/* Pharmacy Info */}
                  <div className="space-y-2">
                    <h5 className="font-semibold text-gray-900">{result.pharmacy.name}</h5>
                    
                    <div className="flex items-center gap-2 text-sm text-gray-700">
                      <MapPin className="w-4 h-4" />
                      <span>{result.pharmacy.distanceKm} km away</span>
                    </div>

                    <div className="flex items-center gap-2 text-sm text-gray-700">
                      <Phone className="w-4 h-4" />
                      <a href={`tel:${result.pharmacy.phone}`} className="text-blue-600 hover:underline">
                        {result.pharmacy.phone}
                      </a>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-gray-600 mt-3">
                      {result.dataConfidence === 'REAL_TIME' && (
                        <span className="flex items-center gap-1">
                          <TrendingUp className="w-3 h-3 text-green-600" />
                          Real-time data
                        </span>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {activeTab === 'nearby' && nearbyPharmacies.length > 0 && (
          <div>
            <h3 className="text-lg font-semibold mb-4">
              Nearby Pharmacies ({nearbyPharmacies.length})
            </h3>
            {nearbyPharmacies.map(pharmacy => (
              <Card key={pharmacy.id} className="mb-4 hover:shadow-lg transition">
                <CardContent className="pt-6">
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="text-lg font-semibold text-blue-700">
                        {pharmacy.name}
                      </h4>
                      <div className="space-y-1 mt-2 text-sm">
                        <div className="flex items-center gap-2 text-gray-700">
                          <MapPin className="w-4 h-4" />
                          {pharmacy.distanceKm} km away
                        </div>
                        <div className="flex items-center gap-2 text-gray-700">
                          <Phone className="w-4 h-4" />
                          <a href={`tel:${pharmacy.phone}`} className="text-blue-600 hover:underline">
                            {pharmacy.phone}
                          </a>
                        </div>
                      </div>
                    </div>
                    <Button variant="outline" size="sm">
                      View
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Empty State */}
        {activeTab === 'search' && results.length === 0 && (
          <Card className="border-dashed">
            <CardContent className="pt-12 pb-12 text-center">
              <Search className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-600">
                {searchMedicine ? 'No results found. Try a different medicine or location.' : 'Enter a medicine name to search'}
              </p>
            </CardContent>
          </Card>
        )}

        {activeTab === 'nearby' && nearbyPharmacies.length === 0 && (
          <Card className="border-dashed">
            <CardContent className="pt-12 pb-12 text-center">
              <MapPin className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-600">
                No pharmacies found nearby. Try increasing the search radius.
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Info Box */}
      <Card className="bg-blue-50 border-blue-200">
        <CardContent className="pt-6">
          <div className="flex gap-3">
            <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-blue-900">Real-time Stock Updates</p>
              <p className="text-blue-800 mt-1">
                Stock information updates every 5 minutes from pharmacies in the network. Call ahead to confirm availability.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
