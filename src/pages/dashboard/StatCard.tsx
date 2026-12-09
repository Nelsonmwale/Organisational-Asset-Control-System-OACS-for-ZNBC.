import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

type Color = 'blue' | 'green' | 'purple' | 'red' | 'orange' | 'cyan';

interface StatCardProps {
  title: string;
  value: number | string;
  icon: ReactNode;
  color: Color;
  subtitle?: string;
}

const colorMap: Record<Color, { bg: string; text: string; border: string; iconBg: string }> = {
  blue:   { bg: 'bg-blue-50',   text: 'text-blue-700',   border: 'border-l-blue-500',   iconBg: 'bg-blue-100'   },
  green:  { bg: 'bg-green-50',  text: 'text-green-700',  border: 'border-l-green-500',  iconBg: 'bg-green-100'  },
  purple: { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-l-purple-500', iconBg: 'bg-purple-100' },
  red:    { bg: 'bg-red-50',    text: 'text-red-700',    border: 'border-l-red-500',    iconBg: 'bg-red-100'    },
  orange: { bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-l-orange-500', iconBg: 'bg-orange-100' },
  cyan:   { bg: 'bg-cyan-50',   text: 'text-cyan-700',   border: 'border-l-cyan-500',   iconBg: 'bg-cyan-100'   },
};

export default function StatCard({ title, value, icon, color, subtitle }: StatCardProps) {
  const c = colorMap[color];
  return (
    <div className={cn('rounded-xl border border-l-4 bg-white p-4 shadow-sm', c.border)}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{title}</p>
          <p className={cn('mt-1 text-3xl font-bold', c.text)}>{value}</p>
          {subtitle && <p className="mt-0.5 text-xs text-gray-400">{subtitle}</p>}
        </div>
        <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg', c.iconBg)}>
          <span className={cn('h-5 w-5', c.text)}>{icon}</span>
        </div>
      </div>
    </div>
  );
}
