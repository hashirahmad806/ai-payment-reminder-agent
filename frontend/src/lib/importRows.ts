import type { ImportValues } from '../types/workspace'

export const IMPORT_FIELDS = ['full_name', 'phone', 'amount', 'due_date', 'email', 'invoice_number', 'status'] as const

export const EMPTY_ROW: ImportValues = {
  full_name: '',
  phone: '',
  email: '',
  amount: '',
  due_date: '',
  invoice_number: '',
  status: '',
}

/** Only the text the server accepts back, without what it added. */
export function toValues(row: ImportValues): ImportValues {
  return Object.fromEntries(IMPORT_FIELDS.map((field) => [field, row[field] ?? ''])) as unknown as ImportValues
}

export function isPhoto(file: File): boolean {
  return file.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(file.name)
}

const LONGEST_SIDE = 2000

/**
 * Makes a phone photo small enough to send. Redrawing it also drops the location
 * and other details the camera stored. A picture the browser cannot open is sent
 * as it is, and the server says what is wrong with it.
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const image = await createImageBitmap(file)
    const scale = Math.min(1, LONGEST_SIDE / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.width * scale)
    canvas.height = Math.round(image.height * scale)
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
    image.close()
    return await new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), 'image/jpeg', 0.85))
  } catch {
    return file
  }
}
