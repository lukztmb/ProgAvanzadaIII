import { parsePhoneNumberFromString } from 'libphonenumber-js';

export class Contact {
  /**
   * @param {Object} params
   * @param {number} params.id
   * @param {string} params.name
   * @param {string} params.number
   * @param {string|null} [params.info=null]
   */
  constructor({ id, name, number, info = null }) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('Contact "id" must be a positive integer.');
    }

    if (typeof name !== 'string' || !name.trim()) {
      throw new Error('Contact "name" must be a non-empty string.');
    }
    
    const trimmedName = name.trim();
    if (trimmedName.length > 100) {
      throw new Error('Contact "name" cannot exceed 100 characters.');
    }

    const { isValid, formatted, error } = this.constructor.validateAndFormatPhone(number);
    if (!isValid) {
      throw new Error(`Contact "number" is invalid: ${error}`);
    }

    if (info !== null) {
      if (typeof info !== 'string') {
        throw new Error('Contact "info" must be a string or null.');
      }
      if (info.length > 150) {
        throw new Error('Contact "info" cannot exceed 150 characters.');
      }
    }

    this.id = id;
    this.name = trimmedName;
    this.number = formatted;
    this.info = info;
  }

  /**
   * Validates and formats a phone number using libphonenumber-js.
   * @param {string} rawPhone
   * @param {string} [defaultCountry='AR']
   * @returns {{isValid: boolean, formatted: string, error?: string}}
   */
  static validateAndFormatPhone(rawPhone, defaultCountry = 'AR') {
    if (!rawPhone || typeof rawPhone !== 'string' || !rawPhone.trim()) {
      return { isValid: false, formatted: '', error: 'El número no puede estar vacío.' };
    }
    const cleanNumber = rawPhone.startsWith('+') ? rawPhone.trim() : `+${rawPhone.trim()}`;
    const parsed = parsePhoneNumberFromString(cleanNumber, defaultCountry);
    if (!parsed || !parsed.isValid()) {
      return { isValid: false, formatted: rawPhone, error: 'Número de teléfono inválido según formato internacional.' };
    }
    // Formato E.164 sin símbolo + para Baileys
    return { isValid: true, formatted: parsed.number.replace('+', '') };
  }
}
