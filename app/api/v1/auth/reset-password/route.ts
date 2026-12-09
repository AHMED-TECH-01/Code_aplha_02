import { NextRequest, NextResponse } from 'next/server';
import { withTransaction } from '@/lib/server/db';
import { ApiError, handleApiError, hashPassword, hashToken } from '@/lib/server/security';
import { resetPasswordSchema } from '@/lib/validation/schemas';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const input = resetPasswordSchema.parse(body);
    const tokenHash = hashToken(input.token);

    withTransaction((db) => {
      const reset = db
        .prepare('SELECT * FROM password_resets WHERE token_hash = ?')
        .get(tokenHash) as Record<string, unknown> | undefined;

      if (!reset || reset.used_at || new Date(String(reset.expires_at)).getTime() <= Date.now()) {
        throw new ApiError(400, 'INVALID_OR_EXPIRED_TOKEN', 'Password reset token is invalid or expired.');
      }

      const now = new Date().toISOString();
      db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
        hashPassword(input.password),
        now,
        String(reset.user_id)
      );
      db.prepare('UPDATE password_resets SET used_at = ? WHERE id = ?').run(now, String(reset.id));
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(String(reset.user_id));
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
