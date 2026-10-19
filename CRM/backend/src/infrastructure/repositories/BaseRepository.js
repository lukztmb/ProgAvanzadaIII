import { CSVEngine } from './CSVEngine.js';

export class BaseRepository {
  /**
   * @param {string} filePath 
   * @param {Array<string>} headers 
   */
  constructor(filePath, headers) {
    this.filePath = filePath;
    this.headers = headers;
  }

  /**
   * @protected
   * @returns {Array<Object>}
   */
  _readAllRaw() {
    return CSVEngine.readCSV(this.filePath);
  }

  /**
   * @protected
   * @param {Array<Object>} records 
   */
  _writeAllRaw(records) {
    CSVEngine.writeCSV(this.filePath, this.headers, records);
  }

  /**
   * Converts a raw CSV record (string fields) into a domain entity.
   * To be overridden by child classes.
   * @param {Object} rawRecord 
   * @returns {Object} Domain entity
   */
  mapToEntity(rawRecord) {
    throw new Error('mapToEntity must be implemented by subclasses.');
  }

  /**
   * Converts a domain entity to a raw CSV record (string fields).
   * To be overridden by child classes.
   * @param {Object} entity 
   * @returns {Object} Raw record
   */
  mapToRaw(entity) {
    throw new Error('mapToRaw must be implemented by subclasses.');
  }

  /**
   * @returns {Array<Object>} List of domain entities
   */
  findAll() {
    const rawRecords = this._readAllRaw();
    return rawRecords.map(r => this.mapToEntity(r));
  }

  /**
   * @param {number} id 
   * @returns {Object|null}
   */
  findById(id) {
    const entities = this.findAll();
    return entities.find(e => e.id === id) || null;
  }

  /**
   * Creates a new entity. Auto-increments ID if not provided.
   * @param {Object} data 
   * @returns {Object} The created entity
   */
  create(data) {
    const records = this._readAllRaw();
    
    let nextId = 1;
    if (records.length > 0) {
      const maxId = Math.max(...records.map(r => parseInt(r.id, 10) || 0));
      nextId = maxId + 1;
    }

    const newEntityData = { ...data, id: data.id || nextId };
    const entity = this.mapToEntity(newEntityData); // validate through entity constructor
    const rawRecord = this.mapToRaw(entity);
    
    records.push(rawRecord);
    this._writeAllRaw(records);
    return entity;
  }

  /**
   * @param {number} id 
   * @param {Object} partialData 
   * @returns {Object|null} The updated entity or null if not found
   */
  update(id, partialData) {
    const records = this._readAllRaw();
    const index = records.findIndex(r => parseInt(r.id, 10) === id);
    if (index === -1) return null;

    const currentEntity = this.mapToEntity(records[index]);
    const updatedEntityData = { ...currentEntity, ...partialData, id };
    const entity = this.mapToEntity(updatedEntityData); // validate
    
    records[index] = this.mapToRaw(entity);
    this._writeAllRaw(records);
    return entity;
  }

  /**
   * @param {number} id 
   * @returns {boolean} True if deleted, false if not found
   */
  delete(id) {
    const records = this._readAllRaw();
    const initialLength = records.length;
    const filteredRecords = records.filter(r => parseInt(r.id, 10) !== id);
    if (filteredRecords.length === initialLength) return false;

    this._writeAllRaw(filteredRecords);
    return true;
  }

  /**
   * Upserts multiple records for import.
   * If ID exists locally, overwrite. If ID does not exist, insert.
   * Existing local records not present in the input array are preserved.
   * @param {Array<Object>} rawImportRecords 
   */
  upsertMany(rawImportRecords) {
    const localRecords = this._readAllRaw();
    const localMap = new Map();
    
    // Index current records by ID
    for (const record of localRecords) {
      const parsedId = parseInt(record.id, 10);
      if (!isNaN(parsedId)) {
        localMap.set(parsedId, record);
      }
    }

    // Process imported records
    for (const importRecord of rawImportRecords) {
      // Basic validation: must have a parseable ID
      const importId = parseInt(importRecord.id, 10);
      if (isNaN(importId)) continue;
      
      try {
        // We attempt to map to entity to validate data before saving
        const entity = this.mapToEntity({ ...importRecord, id: importId });
        const rawValidRecord = this.mapToRaw(entity);
        
        // This will update existing or add new to the map
        localMap.set(importId, rawValidRecord);
      } catch (err) {
        // If an imported record fails validation, we skip it
        console.warn(`[BaseRepository] Import warning: Skipping invalid record ID ${importId} - ${err.message}`);
      }
    }

    // Reconstruct the array. 
    // To preserve order somewhat: 
    // We can just get values. Or iterate local records and update, then append new ones.
    const finalRecords = [];
    for (const localRecord of localRecords) {
      const id = parseInt(localRecord.id, 10);
      if (localMap.has(id)) {
        finalRecords.push(localMap.get(id));
        localMap.delete(id); // handled
      }
    }
    
    // Append remaining (new) imported records
    for (const remainingRecord of localMap.values()) {
      finalRecords.push(remainingRecord);
    }

    this._writeAllRaw(finalRecords);
  }
}
