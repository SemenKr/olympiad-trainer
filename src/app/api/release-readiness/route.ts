import { sql } from "drizzle-orm";
import { FINISH_PROTOCOL } from "../../../modules/practice/server/finish-protocol";
import { getProgressDb } from "../../../modules/practice/server/progress-db";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const result = await getProgressDb().execute(sql`
      SELECT to_regclass('public.practice_finish_policy') IS NOT NULL
        AND to_regclass('public.practice_selected_receipts') IS NOT NULL
        AND has_column_privilege(current_user, 'public.practice_journey_awards',
          'task_details', 'SELECT')
        AND has_column_privilege(current_user, 'public.practice_journey_awards',
          'task_details', 'INSERT') AS ready
    `);
    if (result.rows[0]?.ready === true)
      return Response.json({ protocol: FINISH_PROTOCOL }, { headers });
  } catch {
    // Readiness reports status only.
  }
  return new Response(null, { status: 503, headers });
}
