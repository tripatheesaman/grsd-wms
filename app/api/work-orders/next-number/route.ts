import { NextRequest, NextResponse } from 'next/server';
import pool from '@/app/lib/database';
import { ApiResponse } from '@/app/types';
import { requireRoleAtLeast } from '@/app/api/middleware';
import { ensureSectionSchema } from '@/app/lib/ensureSections';
import { sectionForCreate } from '@/app/lib/sectionAccess';
import { getFiscalYearLabelFromAd } from '@/app/lib/nepaliCalendar';
import {
  getNextWorkshopWorkOrderNumber,
  isWorkshopAutoNumberSection,
} from '@/app/lib/workOrderNumber';

export async function GET(request: NextRequest) {
  const auth = requireRoleAtLeast(request, 'user');
  if (auth instanceof NextResponse) return auth;

  const workOrderDate = request.nextUrl.searchParams.get('work_order_date');
  if (!workOrderDate || !/^\d{4}-\d{2}-\d{2}$/.test(workOrderDate)) {
    return NextResponse.json<ApiResponse<null>>(
      { success: false, error: 'work_order_date is required (YYYY-MM-DD)' },
      { status: 400 },
    );
  }

  const section = sectionForCreate(auth, request.nextUrl.searchParams.get('section'));
  if (!isWorkshopAutoNumberSection(section)) {
    return NextResponse.json<ApiResponse<null>>(
      { success: false, error: 'Automatic work order numbers are only available for the workshops section' },
      { status: 400 },
    );
  }

  const client = await pool.connect();
  try {
    await ensureSectionSchema(client);
    const workOrderNo = await getNextWorkshopWorkOrderNumber(client, section, workOrderDate);
    const fiscalYear = getFiscalYearLabelFromAd(workOrderDate);

    return NextResponse.json<ApiResponse<{ work_order_no: string; fiscal_year: string }>>({
      success: true,
      data: {
        work_order_no: workOrderNo,
        fiscal_year: fiscalYear,
      },
    });
  } catch (error) {
    console.error('Next work order number error:', error);
    return NextResponse.json<ApiResponse<null>>(
      { success: false, error: 'Failed to generate work order number' },
      { status: 500 },
    );
  } finally {
    client.release();
  }
}
