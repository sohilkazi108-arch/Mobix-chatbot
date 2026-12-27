interface MobixLogoProps {
  size?: number;
  className?: string;
}

export function MobixLogo({ size = 28, className = '' }: MobixLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" className="fill-zinc-900 dark:fill-zinc-100" />
      <path
        d="M9.5 24.5V11.5L18 19.2L26.5 11.5V24.5"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-white dark:text-zinc-900"
      />
      <circle cx="18" cy="11.2" r="2.2" className="fill-blue-500 dark:fill-blue-600" />
    </svg>
  );
}
