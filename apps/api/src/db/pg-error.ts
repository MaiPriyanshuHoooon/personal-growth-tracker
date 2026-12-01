export const pgErrorCode = (error: unknown) => (error as { cause?: { code?: unknown } })?.cause?.code;
