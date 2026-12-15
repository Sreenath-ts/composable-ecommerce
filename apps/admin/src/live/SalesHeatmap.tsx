import type { SalesHeatmap as HeatmapData } from './live-api';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const MIN_OPACITY = 0.08;

// Each cell's opacity follows its count relative to the busiest cell, so the shape of the week is visible.
export function SalesHeatmap({ data }: { data: HeatmapData }) {
  const busiest = Math.max(1, ...data.grid.flat());

  return (
    <table className="w-full table-fixed border-separate border-spacing-0.5 text-center text-xs">
      <caption className="mb-2 text-left text-sm text-muted">
        Paid orders by weekday and hour ({data.timezone}), {data.totalOrders} in range
      </caption>
      <thead>
        <tr>
          <th scope="col" className="w-10" />
          {HOURS.map((hour) => (
            <th key={hour} scope="col" className="font-normal text-muted">
              {hour % 3 === 0 ? hour : ''}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.grid.map((hours, day) => (
          <tr key={DAY_NAMES[day] ?? day}>
            <th scope="row" className="pr-2 text-right font-normal text-muted">
              {DAY_NAMES[day]}
            </th>
            {hours.map((count, hour) => (
              <td
                key={hour}
                title={`${DAY_NAMES[day]} ${hour}:00 – ${count} orders`}
                aria-label={`${DAY_NAMES[day]} ${hour}:00, ${count} orders`}
                className="h-6 rounded-sm bg-ink"
                style={{ opacity: MIN_OPACITY + (1 - MIN_OPACITY) * (count / busiest) }}
              />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
