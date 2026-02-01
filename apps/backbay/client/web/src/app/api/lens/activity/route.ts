import { NextResponse } from 'next/server';
import { buildActivityLensFixture } from '@/components/apps/GraphLensCathedral/activityLensFixtures';

export const dynamic = 'force-dynamic';

export async function GET() {
  const payload = buildActivityLensFixture(Date.now());
  return NextResponse.json(payload);
}
