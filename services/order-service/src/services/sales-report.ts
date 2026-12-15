import { OrderModel } from '../models/order.model.js';

export const DAYS_PER_WEEK = 7;
export const HOURS_PER_DAY = 24;

// Hours and weekdays are UTC. The dashboard labels them as UTC until a store timezone is configured.
export interface SalesHeatmap {
  from: string;
  to: string;
  timezone: 'UTC';
  // grid[day][hour]: day 0 is Sunday, matching JavaScript's Date.getUTCDay.
  grid: number[][];
  totalOrders: number;
}

// Orders paid before paidAt existed fall back to updatedAt, which is when they were last written.
export async function salesHeatmap(from: Date, to: Date): Promise<SalesHeatmap> {
  const rows = await OrderModel.aggregate<{ _id: { day: number; hour: number }; orders: number }>([
    { $match: { status: 'paid' } },
    { $addFields: { soldAt: { $ifNull: ['$paidAt', '$updatedAt'] } } },
    { $match: { soldAt: { $gte: from, $lt: to } } },
    {
      $group: {
        _id: {
          day: { $subtract: [{ $dayOfWeek: { date: '$soldAt', timezone: 'UTC' } }, 1] },
          hour: { $hour: { date: '$soldAt', timezone: 'UTC' } },
        },
        orders: { $sum: 1 },
      },
    },
  ]);

  const grid = emptyGrid();
  for (const row of rows) {
    grid[row._id.day]![row._id.hour] = row.orders;
  }
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    timezone: 'UTC',
    grid,
    totalOrders: rows.reduce((total, row) => total + row.orders, 0),
  };
}

export interface SalesSummary {
  ordersLastMinute: number;
  ordersLastHour: number;
  asOf: string;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

// The dashboard's first paint. Live counts then come from realtime, which only knows orders paid since it started.
export async function salesSummary(now: Date): Promise<SalesSummary> {
  const minuteAgo = new Date(now.getTime() - MINUTE_MS);
  const hourAgo = new Date(now.getTime() - HOUR_MS);
  const [row] = await OrderModel.aggregate<{ ordersLastMinute: number; ordersLastHour: number }>([
    {
      $match: {
        status: 'paid',
        $or: [
          { paidAt: { $gte: hourAgo } },
          { paidAt: { $exists: false }, updatedAt: { $gte: hourAgo } },
        ],
      },
    },
    { $addFields: { soldAt: { $ifNull: ['$paidAt', '$updatedAt'] } } },
    {
      $group: {
        _id: null,
        ordersLastHour: { $sum: 1 },
        ordersLastMinute: { $sum: { $cond: [{ $gte: ['$soldAt', minuteAgo] }, 1, 0] } },
      },
    },
    { $project: { _id: 0, ordersLastHour: 1, ordersLastMinute: 1 } },
  ]);
  return {
    ordersLastMinute: row?.ordersLastMinute ?? 0,
    ordersLastHour: row?.ordersLastHour ?? 0,
    asOf: now.toISOString(),
  };
}

function emptyGrid(): number[][] {
  return Array.from({ length: DAYS_PER_WEEK }, () => Array<number>(HOURS_PER_DAY).fill(0));
}
