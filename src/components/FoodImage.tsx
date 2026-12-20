import { useState } from 'react';
import { Utensils } from 'lucide-react';

interface FoodImageProps {
  src?: string;
  alt: string;
  categoryLabel?: string;
  className?: string;
  aspectClassName?: string;
}

export function FoodImage({
  src,
  alt,
  categoryLabel,
  className = '',
  aspectClassName = 'aspect-[4/3]',
}: FoodImageProps) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#F2ECE2] ${aspectClassName} ${className}`}>
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  // Intentional editorial typographic menu plate fallback for dishes without photography
  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-[#F2ECE2] px-6 text-center ${aspectClassName} ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 border border-[#DFD5C5]"
      />
      <Utensils className="mb-3 h-5 w-5 text-[#C86026]/80" aria-hidden="true" />
      <p className="font-display text-lg font-medium leading-snug text-[#2C1E16]">{alt}</p>
      {categoryLabel && (
        <p className="mt-1.5 text-xs tracking-wide text-[#8F7C6E]">{categoryLabel}</p>
      )}
    </div>
  );
}
