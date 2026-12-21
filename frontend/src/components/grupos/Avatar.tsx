/**
 * Avatar — iniciales de un miembro con color estable según su posición
 * en el grupo (paleta volt / cobalt / night).
 */

const PALETTE = [
  'bg-cobalt text-white',
  'bg-volt text-night',
  'bg-night text-volt',
  'bg-cobalt-soft text-cobalt-deep',
  'bg-white text-night ring-2 ring-inset ring-night',
  'bg-cobalt-deep text-volt',
];

function avatarClass(index: number): string {
  return PALETTE[((index % PALETTE.length) + PALETTE.length) % PALETTE.length];
}

function initials(nombre: string): string {
  const parts = nombre.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

interface AvatarProps {
  nombre: string;
  index: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZES = {
  sm: 'w-8 h-8 text-[11px]',
  md: 'w-10 h-10 text-xs',
  lg: 'w-12 h-12 text-sm',
};

export default function Avatar({ nombre, index, size = 'md', className = '' }: AvatarProps) {
  return (
    <span
      title={nombre}
      className={`inline-flex items-center justify-center rounded-full font-display font-bold flex-shrink-0 ${SIZES[size]} ${avatarClass(index)} ${className}`}
    >
      {initials(nombre)}
    </span>
  );
}
