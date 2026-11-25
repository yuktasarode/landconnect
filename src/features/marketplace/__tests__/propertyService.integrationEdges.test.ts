jest.mock('../../../lib/supabase', () => ({ supabase: { from: jest.fn(), storage: { from: jest.fn() } } }));
import { supabase } from '../../../lib/supabase';
import { createProperty, updateProperty, setPropertyStatus, uploadPropertyImage, deletePropertyImage, listProperties, getProperty, listMyProperties } from '../services/propertyService';
import { propertyDraft, property } from '../../../test/fixtures/properties';

describe('marketplace service integration boundaries', () => {
  beforeEach(() => jest.clearAllMocks());
  it('blocks invalid create/update before network calls', async () => {
    await expect(createProperty({ ...propertyDraft, title: '' }, 'seller-test-001')).rejects.toThrow('Title is required');
    await expect(updateProperty('p1', { ...propertyDraft, area: 0 })).rejects.toThrow('Area must be greater than zero');
    expect(supabase.from).not.toHaveBeenCalled();
  });
  it('creates listing with owner association', async () => {
    const single = jest.fn().mockResolvedValue({ data: property, error: null }); const select = jest.fn().mockReturnValue({ single }); const insert = jest.fn().mockReturnValue({ select });
    (supabase.from as jest.Mock).mockReturnValue({ insert });
    await expect(createProperty(propertyDraft, 'seller-test-001')).resolves.toEqual(property);
    expect(supabase.from).toHaveBeenCalledWith('properties'); expect(insert).toHaveBeenCalledWith({ ...propertyDraft, owner_id: 'seller-test-001' });
  });
  it('propagates create and update database failures', async () => {
    const single = jest.fn().mockResolvedValue({ data: null, error: new Error('database denied') }); const select = jest.fn().mockReturnValue({ single }); const insert = jest.fn().mockReturnValue({ select }); const updateEq = jest.fn().mockReturnValue({ select }); const update = jest.fn().mockReturnValue({ eq: updateEq });
    (supabase.from as jest.Mock).mockReturnValue({ insert, update });
    await expect(createProperty(propertyDraft, 'seller-test-001')).rejects.toThrow('database denied');
    await expect(updateProperty('p1', propertyDraft)).rejects.toThrow('database denied');
  });
  it('rejects invalid property status before a database call', async () => {
    await expect(setPropertyStatus('p1', 'unknown' as any)).rejects.toThrow('Invalid property status');
    expect(supabase.from).not.toHaveBeenCalled();
  });
  it('sets status using the service API', async () => {
    const single = jest.fn().mockResolvedValue({ data: { ...property, status: 'inactive' }, error: null }); const select = jest.fn().mockReturnValue({ single }); const eq = jest.fn().mockReturnValue({ select }); const update = jest.fn().mockReturnValue({ eq });
    (supabase.from as jest.Mock).mockReturnValue({ update });
    await expect(setPropertyStatus(property.id, 'inactive')).resolves.toMatchObject({ status: 'inactive' });
    expect(update).toHaveBeenCalledWith({ status: 'inactive' });
  });
  it('upload writes storage and image metadata row; cleans storage if metadata insert fails', async () => {
    const originalFetch = global.fetch; global.fetch = jest.fn().mockResolvedValue({ arrayBuffer: async () => new ArrayBuffer(4) } as Response);
    const storageUpload = jest.fn().mockResolvedValue({ error: null }); const getPublicUrl = jest.fn().mockReturnValue({ data: { publicUrl: 'https://storage.test/image.jpg' } }); const remove = jest.fn().mockResolvedValue({ error: null });
    const storageBucket = { upload: storageUpload, getPublicUrl, remove }; (supabase.storage.from as jest.Mock).mockReturnValue(storageBucket);
    const imageSingle = jest.fn().mockResolvedValue({ data: { id: 'img-1', public_url: 'https://storage.test/image.jpg' }, error: null }); const imageSelect = jest.fn().mockReturnValue({ single: imageSingle }); const imageInsert = jest.fn().mockReturnValue({ select: imageSelect });
    (supabase.from as jest.Mock).mockReturnValue({ insert: imageInsert });
    await expect(uploadPropertyImage(property.id, property.owner_id, 'file://test.jpg')).resolves.toMatchObject({ id: 'img-1' });
    expect(storageUpload).toHaveBeenCalledWith(expect.stringContaining('seller-test-001/property-test-001/'), expect.any(ArrayBuffer), expect.objectContaining({ contentType: 'image/jpeg', upsert: false }));
    imageSingle.mockResolvedValueOnce({ data: null, error: new Error('metadata insert failed') });
    await expect(uploadPropertyImage(property.id, property.owner_id, 'file://test.jpg')).rejects.toThrow('metadata insert failed');
    expect(remove).toHaveBeenCalledWith(expect.arrayContaining([expect.stringContaining('property-test-001')]));
    global.fetch = originalFetch;
  });
  it('deletes metadata and storage using supplied identifiers', async () => {
    const eq = jest.fn().mockResolvedValue({ error: null });
    (supabase.from as jest.Mock).mockReturnValue({ delete: jest.fn().mockReturnValue({ eq }) });
    const remove = jest.fn().mockResolvedValue({ error: null }); (supabase.storage.from as jest.Mock).mockReturnValue({ remove });
    await deletePropertyImage('img-1', 'seller-test-001/property-test-001/image.jpg');
    expect(remove).toHaveBeenCalledWith(['seller-test-001/property-test-001/image.jpg']);
  });
  it('propagates listing/detail/owner query errors', async () => {
    const query: any = { eq: jest.fn(), order: jest.fn().mockResolvedValue({ data: null, error: new Error('query failed') }), single: jest.fn().mockResolvedValue({ data: null, error: new Error('query failed') }) }; query.eq.mockReturnValue(query); const select = jest.fn().mockReturnValue(query);
    (supabase.from as jest.Mock).mockReturnValue({ select });
    await expect(listProperties()).rejects.toThrow('query failed');
    await expect(getProperty('p1')).rejects.toThrow('query failed');
    await expect(listMyProperties('seller-test-001')).rejects.toThrow('query failed');
  });
});
