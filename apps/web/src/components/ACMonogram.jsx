'use client';

export function ACMonogram({ size = 38, className = '', useImage = false }) {
  if (useImage) {
    return (
      <div
        className={`relative rounded-full overflow-hidden border border-slateBorder bg-obsidian shrink-0 ${className}`}
        style={{ width: size, height: size }}
      >
        <img
          src="/brand/ac-monogram.jpg"
          alt="ASL CASUAL AC monogram"
          className="w-full h-full object-cover scale-110"
        />
      </div>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="ASL CASUAL"
    >
      <circle cx="32" cy="32" r="31" fill="#0B0C0E" stroke="#262930" strokeWidth="1.2" />
      <defs>
        <linearGradient id="acSilver" x1="14" y1="14" x2="50" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F4F5F6" />
          <stop offset="55%" stopColor="#D6D9DF" />
          <stop offset="100%" stopColor="#9FA5B0" />
        </linearGradient>
      </defs>
      {/* Interlocked editorial A + C monogram */}
      <path
        d="M17 44L27.2 18H29.4L39.2 44H34.9L32.8 38.1H23.2L21.1 44H17ZM24.5 34.4H31.5L28 24.4L24.5 34.4Z"
        fill="url(#acSilver)"
      />
      <path
        d="M47.6 39.2C45.6 42.3 42.3 44.3 38.1 44.3C31.3 44.3 26.8 39.4 26.8 32.8C26.8 26.2 31.4 21.3 38.2 21.3C42.2 21.3 45.3 23 47.2 25.8L44.2 28C42.9 26 40.9 24.9 38.3 24.9C33.8 24.9 30.9 28.1 30.9 32.8C30.9 37.5 33.8 40.7 38.4 40.7C41 40.7 43.2 39.4 44.6 37.2L47.6 39.2Z"
        fill="url(#acSilver)"
      />
    </svg>
  );
}
