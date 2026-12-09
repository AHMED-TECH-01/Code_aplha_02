import { NextRequest, NextResponse } from 'next/server';
import { listUserNotifications } from '@/lib/server/queries';
import { requireSessionUser } from '@/lib/server/rbac';
import { handleApiError } from '@/lib/server/security';

export async function GET(req: NextRequest) {
  try {
    const user = await requireSessionUser(req);
    const limit = Number(req.nextUrl.searchParams.get('limit') || '50');
    const data = listUserNotifications(user.id, limit);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
