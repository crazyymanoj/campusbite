import { IMAGES } from '../../data/seedData';

export function LoginBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#CBDFA0]"
    >
      <img
        src={IMAGES.loginBackdrop}
        alt=""
        className="w-full h-full object-cover object-center"
      />
      {/* Subtle tonal veil so the centered form card pops crisply while keeping the food frame vivid */}
      <div className="absolute inset-0 bg-gradient-to-b from-emerald-950/10 via-transparent to-emerald-950/15" />
    </div>
  );
}
