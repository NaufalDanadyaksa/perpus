export const QR_LENGTH = 5 as const;

export const QR_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789' as const;

export const QR_CODE_REGEX = /^[A-Za-z0-9]{5}$/;

export const QR_MAX_RETRY = 10 as const;
