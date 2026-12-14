import { Card, joinClasses } from '@composable/ui';

interface MetricCardProps {
  label: string;
  value: string;
  hint: string;
  tone?: 'neutral' | 'warning';
}

export function MetricCard({ label, value, hint, tone = 'neutral' }: MetricCardProps) {
  return (
    <Card className="flex flex-col gap-2 p-5">
      <p className="text-sm font-medium text-muted">{label}</p>
      <p
        className={joinClasses(
          'text-3xl font-bold',
          tone === 'warning' ? 'text-warning-800' : 'text-ink',
        )}
      >
        {value}
      </p>
      <p className="text-xs text-muted">{hint}</p>
    </Card>
  );
}
