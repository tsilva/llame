import Image from "next/image";

export function LlameIcon({ size = 36, className, alt = "" }: {
  size?: number;
  className?: string;
  alt?: string;
}) {
  return (
    <Image
      src="/brand/web-seo/android-chrome-192.png"
      alt={alt}
      width={size}
      height={size}
      unoptimized
      loading="eager"
      className={className}
    />
  );
}
