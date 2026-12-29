import { useState } from 'react';

const INVALID_IMAGE_PATTERNS = [
  '.svg',
  'data:image/',
  'payment-method',
  'payment_method',
  'static-assets-web.flixcart.com',
  'fk-p-linchpin',
  'fk-p-flap',
  'sprite',
  'favicon',
  'assured',
  'transparent-pixel',
  'grey-pixel',
  '1x1',
  'placeholder',
];

function resolveValidImageUrl(rawUrl) {
  if (Array.isArray(rawUrl)) {
    for (const candidate of rawUrl) {
      const valid = resolveValidImageUrl(candidate);
      if (valid) return valid;
    }
    return null;
  }

  if (typeof rawUrl !== 'string') return null;

  const trimmed = rawUrl.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;

  const lower = trimmed.toLowerCase();
  if (INVALID_IMAGE_PATTERNS.some((pattern) => lower.includes(pattern))) {
    return null;
  }

  return trimmed;
}

function ProductImage({
  src,
  alt = 'Product image',
  className = 'w-full h-full object-contain',
  placeholderClassName = 'w-10 h-10 text-zinc-300',
}) {
  const validSrc = resolveValidImageUrl(src);
  const [erroredSrc, setErroredSrc] = useState(null);
  const hasError = Boolean(validSrc && erroredSrc === validSrc);

  if (!validSrc || hasError) {
    return (
      <div
        className="w-full h-full flex items-center justify-center text-zinc-300"
        role="img"
        aria-label={alt || 'No product image available'}
      >
        <svg className={placeholderClassName} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z"
          />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={validSrc}
      alt={alt}
      className={className}
      referrerPolicy="no-referrer"
      onError={(e) => {
        console.warn('[ProductImage] Failed to load image:', validSrc, e);
        setErroredSrc(validSrc);
      }}
    />
  );
}

export default ProductImage;
