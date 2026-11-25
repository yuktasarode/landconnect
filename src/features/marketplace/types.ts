export type PropertyStatus = 'active' | 'sold' | 'inactive';
export type PropertyType = 'land' | 'residential' | 'commercial' | 'agricultural' | 'other';

export type PropertyImage = {
  id: string;
  property_id: string;
  storage_path: string;
  public_url: string;
  sort_order: number;
};

export type PropertyListing = {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  price: number;
  area: number;
  area_unit: 'sqft' | 'sqm' | 'acre';
  location: string;
  latitude: number | null;
  longitude: number | null;
  property_type: PropertyType;
  status: PropertyStatus;
  /** Role of the account that listed it, set by the database (never by the app). */
  listed_by?: 'seller' | 'broker' | null;
  created_at: string;
  updated_at: string;
  property_images?: PropertyImage[];
};

export type PropertyDraft = Omit<PropertyListing, 'id' | 'owner_id' | 'status' | 'created_at' | 'updated_at' | 'property_images' | 'listed_by'>;
