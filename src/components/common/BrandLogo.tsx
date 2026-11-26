import { IMAGES } from '../../data/seedData';

interface BrandLogoProps {
  size?: 'md' | 'lg';
  className?: string;
}

export function BrandLogo({ size = 'md', className = '' }: BrandLogoProps) {
  const dimensions = size === 'lg' ? 'w-12 h-12' : 'w-9 h-9';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full overflow-hidden bg-[#FAF6EE] border border-slate-200/80 shrink-0 ${dimensions} ${className}`}
    >
      <img
        src={IMAGES.logo}
        alt=""
        className="w-full h-full object-cover scale-[1.52] object-[50%_46%]"
      />
    </span>
  );
}
