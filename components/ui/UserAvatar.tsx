'use client';

const PALETTES = [
  'bg-blue-100 text-blue-800 border-blue-200',
  'bg-emerald-100 text-emerald-800 border-emerald-200',
  'bg-amber-100 text-amber-800 border-amber-200',
  'bg-indigo-100 text-indigo-800 border-indigo-200',
  'bg-teal-100 text-teal-800 border-teal-200',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function hashIndex(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return h % PALETTES.length;
}

export function UserAvatar({
  name,
  size = 'sm',
}: {
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const sizeClass =
    size === 'xs'
      ? 'h-5 w-5 text-[10px]'
      : size === 'sm'
      ? 'h-6 w-6 text-[11px]'
      : size === 'md'
      ? 'h-8 w-8 text-xs'
      : 'h-10 w-10 text-sm';

  const colorClass = PALETTES[hashIndex(name)];

  return (
    <span
      title={name}
      className={`inline-flex shrink-0 items-center justify-center rounded-md border font-semibold ${sizeClass} ${colorClass}`}
    >
      {getInitials(name)}
    </span>
  );
}
