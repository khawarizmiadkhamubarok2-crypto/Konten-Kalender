import { NextRequest, NextResponse } from 'next/server';
import { getOne, execute } from '../../../../db/simple-client';
import { hashPassword, setAuthCookie } from '../../../../lib/auth';
import { v4 as uuid } from 'uuid';

export async function POST(req: NextRequest) {
  try {
    const { name, email, password } = await req.json();

    if (!name || !email || !password) {
      return NextResponse.json(
        { error: 'Name, email, and password are required' },
        { status: 400 }
      );
    }

    // Check if user exists
    const existing = await getOne('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) {
      return NextResponse.json(
        { error: 'Email already registered' },
        { status: 409 }
      );
    }

    const userId = uuid();
    const passwordHash = await hashPassword(password);
    const now = new Date();

    await execute(
      'INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [userId, email, name, passwordHash, 'content_planner', now.toISOString(), now.toISOString()]
    );

    await setAuthCookie({
      userId,
      email,
      role: 'content_planner',
    });

    return NextResponse.json(
      { user: { id: userId, email, name } },
      { status: 201 }
    );
  } catch (error) {
    console.error('Register error:', error);
    return NextResponse.json(
      { error: 'Registration failed' },
      { status: 500 }
    );
  }
}
