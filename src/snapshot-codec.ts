/**
 * Кодирование типизированных массивов снимка в base64 (little-endian)
 * и ошибка формата снимка.
 */

/** Ошибка разбора или проверки снимка состояния */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SnapshotError";
  }
}

/** Кодирует байты в base64 порциями, не переполняя стек */
export function encodeBytes(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x1000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/** Декодирует base64 и проверяет точную длину; field указывается в ошибке */
export function decodeBytes(value: unknown, length: number, field: string): Uint8Array {
  if (typeof value !== "string") {
    throw new SnapshotError(`Повреждён снимок: поле ${field} должно быть строкой`);
  }
  if (value.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    throw new SnapshotError(`Повреждён снимок: некорректные base64-данные в поле ${field}`);
  }
  let binary: string;
  try {
    binary = atob(value);
  } catch {
    throw new SnapshotError(`Повреждён снимок: некорректные base64-данные в поле ${field}`);
  }
  if (binary.length !== length) {
    throw new SnapshotError(`Повреждён снимок: неверная длина данных в поле ${field}`);
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Сериализует числовой массив через DataView с явным порядком байт */
function encodeNumbers(
  values: ArrayLike<number>,
  bytesPerElement: number,
  write: (view: DataView, offset: number, value: number) => void,
): string {
  const buffer = new ArrayBuffer(values.length * bytesPerElement);
  const view = new DataView(buffer);
  for (let i = 0; i < values.length; i++) {
    write(view, i * bytesPerElement, values[i]);
  }
  return encodeBytes(new Uint8Array(buffer));
}

/** Восстанавливает числовой массив, проверяя длину и порядок байт */
function decodeNumbers<T extends Float64Array | Uint32Array | Uint16Array>(
  value: unknown,
  length: number,
  bytesPerElement: number,
  field: string,
  create: (length: number) => T,
  read: (view: DataView, offset: number) => number,
): T {
  const bytes = decodeBytes(value, length * bytesPerElement, field);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const result = create(length);
  for (let i = 0; i < length; i++) {
    result[i] = read(view, i * bytesPerElement);
  }
  return result;
}

/** Кодирует Float64Array в base64 (little-endian) */
export function encodeFloat64(values: Float64Array): string {
  return encodeNumbers(values, 8, (view, offset, value) =>
    view.setFloat64(offset, value, true),
  );
}

/** Декодирует Float64Array из base64 (little-endian) */
export function decodeFloat64(value: unknown, length: number, field: string): Float64Array {
  return decodeNumbers(
    value,
    length,
    8,
    field,
    (n) => new Float64Array(n),
    (view, offset) => view.getFloat64(offset, true),
  );
}

/** Кодирует Uint32Array в base64 (little-endian) */
export function encodeUint32(values: Uint32Array): string {
  return encodeNumbers(values, 4, (view, offset, value) =>
    view.setUint32(offset, value, true),
  );
}

/** Декодирует Uint32Array из base64 (little-endian) */
export function decodeUint32(value: unknown, length: number, field: string): Uint32Array {
  return decodeNumbers(
    value,
    length,
    4,
    field,
    (n) => new Uint32Array(n),
    (view, offset) => view.getUint32(offset, true),
  );
}

/** Кодирует Uint16Array в base64 (little-endian) */
export function encodeUint16(values: Uint16Array): string {
  return encodeNumbers(values, 2, (view, offset, value) =>
    view.setUint16(offset, value, true),
  );
}

/** Декодирует Uint16Array из base64 (little-endian) */
export function decodeUint16(value: unknown, length: number, field: string): Uint16Array {
  return decodeNumbers(
    value,
    length,
    2,
    field,
    (n) => new Uint16Array(n),
    (view, offset) => view.getUint16(offset, true),
  );
}
