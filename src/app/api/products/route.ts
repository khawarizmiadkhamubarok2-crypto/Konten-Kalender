import { NextRequest, NextResponse } from 'next/server';
import { getAll, execute, getOne } from '../../../db/simple-client';
import { v4 as uuid } from 'uuid';

export async function GET(req: NextRequest) {
  try {
    const products = await getAll(
      'SELECT p.*, b.name as brand_name FROM products p LEFT JOIN brands b ON p.brand_id = b.id'
    ) as any[];
    
    const formatted = products.map(p => ({
      id: p.id,
      name: p.name,
      brand: p.brand_name || 'Unknown',
      variant: p.variant,
      price: p.price,
    }));

    return NextResponse.json({ products: formatted });
  } catch (error) {
    console.error('Get products error:', error);
    return NextResponse.json({ error: 'Failed to fetch products' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { name, variant, brand: brandName, price } = await req.json();

    if (!name || !brandName) {
      return NextResponse.json(
        { error: 'Product name and brand are required' },
        { status: 400 }
      );
    }

    // Find or create brand
    let brand = await getOne('SELECT id FROM brands WHERE name = ?', [brandName]) as any;

    if (!brand) {
      const brandId = uuid();
      await execute(
        'INSERT INTO brands (id, workspace_id, name) VALUES (?, ?, ?)',
        [brandId, 'default-ws', brandName]
      );
      brand = { id: brandId };
    }

    const productId = uuid();
    const now = new Date();

    await execute(
      'INSERT INTO products (id, brand_id, workspace_id, name, variant, price, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [productId, brand.id, 'default-ws', name, variant || null, price ? parseFloat(price) : null, now.toISOString(), now.toISOString()]
    );

    return NextResponse.json({ id: productId, name, brand: brandName }, { status: 201 });
  } catch (error) {
    console.error('Create product error:', error);
    return NextResponse.json({ error: 'Failed to create product' }, { status: 500 });
  }
}
