export class MessageTemplate {
  /**
   * @param {Object} params
   * @param {number} params.id
   * @param {string} params.name
   * @param {string} params.template
   */
  constructor({ id, name, template }) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('MessageTemplate "id" must be a positive integer.');
    }

    if (typeof name !== 'string' || !name.trim()) {
      throw new Error('MessageTemplate "name" must be a non-empty string.');
    }

    const trimmedName = name.trim();
    if (trimmedName.length > 60) {
      throw new Error('MessageTemplate "name" cannot exceed 60 characters.');
    }

    if (typeof template !== 'string' || !template.trim()) {
      throw new Error('MessageTemplate "template" must be a non-empty string.');
    }

    const trimmedTemplate = template.trim();
    if (Buffer.byteLength(trimmedTemplate, 'utf8') > 300) {
      // Though spec says 300 chars, it's safe to check characters, but length is characters in JS.
      // We will check character length:
      if (trimmedTemplate.length > 300) {
        throw new Error('MessageTemplate "template" cannot exceed 300 characters.');
      }
    } else if (trimmedTemplate.length > 300) {
       throw new Error('MessageTemplate "template" cannot exceed 300 characters.');
    }

    this.id = id;
    this.name = trimmedName;
    this.template = trimmedTemplate;
  }
}
