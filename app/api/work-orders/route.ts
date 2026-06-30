import { NextRequest, NextResponse } from 'next/server';
import pool from '../../lib/database';
import { WorkOrder, ApiResponse } from '../../types';
import { requireRoleAtLeast } from '@/app/api/middleware';
import { toPresentTenseText, toUpperNormalized } from '@/app/utils/textFormat';
import { ensureSectionSchema } from '@/app/lib/ensureSections';
import { appendSectionFilter, sectionForCreate } from '@/app/lib/sectionAccess';
import { isWorkType } from '@/app/utils/workTypes';
import {
  getNextWorkshopWorkOrderNumber,
  isWorkshopAutoNumberSection,
} from '@/app/lib/workOrderNumber';

export async function POST(request: NextRequest) {
  const auth = requireRoleAtLeast(request, 'user');
  if (auth instanceof NextResponse) return auth;

  try {
    const body = await request.json();
    const {
      work_order_no,
      work_order_date,
      equipment_number,
      km_hrs,
      requested_by,
      work_type,
      job_allocation_time,
      description,
      reference_document
    } = body;

    const client = await pool.connect();
    try {
      await ensureSectionSchema(client);
      const section = sectionForCreate(auth, body.section);
      if (!isWorkType(String(work_type ?? ''), section)) {
        return NextResponse.json<ApiResponse<null>>({
          success: false,
          error: `Invalid work type for ${section} section`
        }, { status: 400 });
      }

      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(work_order_date)) {
        return NextResponse.json<ApiResponse<null>>({
          success: false,
          error: 'Invalid work order date format. Expected YYYY-MM-DD format.'
        }, { status: 400 });
      }

      let resolvedWorkOrderNo = String(work_order_no ?? '').trim();
      if (isWorkshopAutoNumberSection(section)) {
        resolvedWorkOrderNo = await getNextWorkshopWorkOrderNumber(client, section, work_order_date);
      } else if (!resolvedWorkOrderNo) {
        return NextResponse.json<ApiResponse<null>>({
          success: false,
          error: 'Work order number is required'
        }, { status: 400 });
      }

      const existingOrder = await client.query(
        'SELECT id, work_order_no FROM work_orders WHERE work_order_no = $1 AND section = $2',
        [resolvedWorkOrderNo, section]
      );

      if (existingOrder.rows.length > 0) {
        return NextResponse.json<ApiResponse<null>>({
          success: false,
          error: `Work order number "${resolvedWorkOrderNo}" already exists. Please use a unique number.`
        }, { status: 400 });
      }

      const result = await client.query(`
        INSERT INTO work_orders (
          work_order_no, work_order_date, equipment_number, km_hrs,
          requested_by, requested_by_id, work_type, job_allocation_time, description, reference_document, status, section
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING *
      `, [
        resolvedWorkOrderNo,
        work_order_date,
        equipment_number,
        km_hrs,
        toUpperNormalized((requested_by ?? '').toString()),
        auth.user.userId,
        work_type,
        job_allocation_time,
        toPresentTenseText((description ?? '').toString()),
        reference_document || null,
        'pending',
        section,
      ]);

      const workOrder = result.rows[0];

      return NextResponse.json<ApiResponse<WorkOrder>>({
        success: true,
        data: workOrder
      });

    } finally {
      client.release();
    }

  } catch {
    return NextResponse.json<ApiResponse<null>>({
      success: false,
      error: 'Internal server error'
    }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const auth = requireRoleAtLeast(request, 'user');
  if (auth instanceof NextResponse) return auth;

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');

    const client = await pool.connect();
    try {
      await ensureSectionSchema(client);
      let query = 'SELECT * FROM work_orders WHERE 1=1';
      const params: unknown[] = [];
      query += appendSectionFilter(auth, request, 'section', params);

      if (status && status !== 'all') {
        if (status.includes(',')) {
          const statusArray = status.split(',').map(s => s.trim());
          const placeholders = statusArray.map((_, index) => `$${params.length + index + 1}`).join(', ');
          query += ` AND status IN (${placeholders})`;
          params.push(...statusArray);
        } else {
          params.push(status);
          query += ` AND status = $${params.length}`;
        }
      }
      query += ' ORDER BY created_at DESC';

      const result = await client.query(query, params);
      const workOrders = result.rows;

      return NextResponse.json<ApiResponse<WorkOrder[]>>({
        success: true,
        data: workOrders
      });

    } finally {
      client.release();
    }

  } catch {
    return NextResponse.json<ApiResponse<null>>({
      success: false,
      error: 'Internal server error'
    }, { status: 500 });
  }
} 