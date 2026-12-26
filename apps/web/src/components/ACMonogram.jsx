'use client';

export function ACMonogram({ size = 38, className = '', rounded = 'rounded-lg' }) {
  return (
    <div
      className={`relative overflow-hidden bg-black shrink-0 border border-slateBorder/80 ${rounded} ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src="/brand/ac-monogram.jpg"
        alt="ASL CASUAL"
        className="w-full h-full object-cover object-center block"
        draggable={false}
      />
    </div>
  );
}
