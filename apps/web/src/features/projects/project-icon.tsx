import type { ProjectIcon as ProjectIconName } from '@taskforge/shared';
import {
  Book,
  Briefcase,
  Bug,
  Code,
  Folder,
  GraduationCap,
  Heart,
  Megaphone,
  Palette,
  Rocket,
  ShoppingCart,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export const PROJECT_ICON_COMPONENTS: Record<ProjectIconName, LucideIcon> = {
  folder: Folder,
  rocket: Rocket,
  code: Code,
  bug: Bug,
  palette: Palette,
  megaphone: Megaphone,
  briefcase: Briefcase,
  'graduation-cap': GraduationCap,
  heart: Heart,
  'shopping-cart': ShoppingCart,
  wrench: Wrench,
  book: Book,
};

/** A project's icon on a tile tinted with the project colour. */
export function ProjectIcon({
  icon,
  color,
  size = 'md',
  className,
}: {
  icon: string | null;
  color: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  // Icons come from the database, so an unknown name falls back to a folder.
  const icons: Partial<Record<string, LucideIcon>> = PROJECT_ICON_COMPONENTS;
  const Icon = icons[icon ?? 'folder'] ?? Folder;
  const c = color ?? '#6366f1';
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-lg',
        size === 'sm' && 'size-5 rounded-md [&_svg]:size-3',
        size === 'md' && 'size-8 [&_svg]:size-4',
        size === 'lg' && 'size-11 rounded-xl [&_svg]:size-6',
        className,
      )}
      style={{ backgroundColor: `${c}22`, color: c }}
    >
      <Icon />
    </span>
  );
}
