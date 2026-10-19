import { Contact } from './Contact.js';

/**
 * Client entity representing a contact associated with payments/billing.
 */
export class Client extends Contact {
  /**
   * @param {Object} params
   * @param {number} params.id
   * @param {string} params.name
   * @param {string} params.number
   * @param {string|null} [params.info=null]
   * @param {number} params.contactId
   * @param {string|null} [params.email=null]
   * @param {string|null} [params.domicilio=null]
   * @param {string|null} [params.localidad=null]
   * @param {string|null} [params.provincia=null]
   * @param {string|null} [params.cuit=null]
   * @param {string|null} [params.razonSocial=null]
   * @param {string|null} [params.notas=null]
   * @param {string|null} [params.createdAt=null]
   * @param {string|null} [params.updatedAt=null]
   */
  constructor({
    id,
    name,
    number,
    info = null,
    contactId,
    email = null,
    domicilio = null,
    localidad = null,
    provincia = null,
    cuit = null,
    razonSocial = null,
    notas = null,
    createdAt = null,
    updatedAt = null
  }) {
    super({ id, name, number, info });

    if (!Number.isInteger(contactId) || contactId <= 0) {
      throw new Error('Client "contactId" must be a positive integer.');
    }

    if (email !== null) {
      if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('Client "email" must be a valid email string.');
      }
      if (email.length > 255) {
        throw new Error('Client "email" cannot exceed 255 characters.');
      }
    }

    if (domicilio !== null) {
      if (typeof domicilio !== 'string') {
        throw new Error('Client "domicilio" must be a string or null.');
      }
      if (domicilio.length > 255) {
        throw new Error('Client "domicilio" cannot exceed 255 characters.');
      }
    }

    if (localidad !== null) {
      if (typeof localidad !== 'string') {
        throw new Error('Client "localidad" must be a string or null.');
      }
      if (localidad.length > 100) {
        throw new Error('Client "localidad" cannot exceed 100 characters.');
      }
    }

    if (provincia !== null) {
      if (typeof provincia !== 'string') {
        throw new Error('Client "provincia" must be a string or null.');
      }
      if (provincia.length > 100) {
        throw new Error('Client "provincia" cannot exceed 100 characters.');
      }
    }

    if (cuit !== null) {
      if (typeof cuit !== 'string' || !/^\d{2}-\d{8}-\d{1}$/.test(cuit)) {
        throw new Error('Client "cuit" must be a string matching Argentine CUIT format: XX-XXXXXXXX-X.');
      }
    }

    if (razonSocial !== null) {
      if (typeof razonSocial !== 'string') {
        throw new Error('Client "razonSocial" must be a string or null.');
      }
      if (razonSocial.length > 200) {
        throw new Error('Client "razonSocial" cannot exceed 200 characters.');
      }
    }

    if (notas !== null) {
      if (typeof notas !== 'string') {
        throw new Error('Client "notas" must be a string or null.');
      }
    }

    if (createdAt !== null && typeof createdAt !== 'string') {
      throw new Error('Client "createdAt" must be a string or null.');
    }

    if (updatedAt !== null && typeof updatedAt !== 'string') {
      throw new Error('Client "updatedAt" must be a string or null.');
    }

    this.contactId = contactId;
    this.email = email;
    this.domicilio = domicilio;
    this.localidad = localidad;
    this.provincia = provincia;
    this.cuit = cuit;
    this.razonSocial = razonSocial;
    this.notas = notas;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
  }
}
