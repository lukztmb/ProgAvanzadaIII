const fs = require('fs');
const path = require('path');

const repoDir = path.join(__dirname, 'src', 'infrastructure', 'repositories');

// 1. Fix PostgresBaseRepository.js
const baseRepoPath = path.join(repoDir, 'PostgresBaseRepository.js');
let baseRepo = fs.readFileSync(baseRepoPath, 'utf8');

// Fix partial update mapping issue: it re-instantiates everything and merges.
// Actually, partial update shouldn't use mapToEntity directly on partialData.
// A simpler fix is to map the existing entity to raw, merge with mapped partialData to raw, and then generate the SET clause.
// BUT partialData comes in camelCase. So mapToRaw(partialData) will map it correctly!
// Let's replace the update method in PostgresBaseRepository.js
baseRepo = baseRepo.replace(
  /async update\\(id, partialData\\) \\{[\\s\\S]*?return this\\.findById\\(id\\);\\s*\\}/,
  `async update(id, partialData) {
    const existing = await this.findById(id);
    if (!existing) return null;

    // Use mapToRaw on a dummy merged entity to get the raw db columns to update
    const mergedData = { ...existing, ...partialData };
    let rawData = null;
    try {
        const entity = this.mapToEntity(mergedData); // Will use camelCase fallbacks we add
        rawData = this.mapToRaw(entity);
    } catch (e) {
        // Fallback if entity validation fails during partial merge
        // We will just map the keys manually
        rawData = this.mapToRaw(mergedData);
    }

    // Now extract ONLY the keys that were actually provided in partialData
    // by comparing the rawData against what we would get from mapToRaw(partialData)
    // Wait, simpler:
    const rawPartial = this.mapToRaw(partialData);
    const keysToUpdate = Object.keys(rawPartial).filter(k => rawPartial[k] !== undefined && Object.keys(partialData).some(pk => {
        // Just checking if partialData has some key. It's easier to just do a full update of rawData
    }));
    
    // Simpler full update logic based on merged entity:
    const keys = Object.keys(rawData).filter(k => rawData[k] !== undefined);
    const values = keys.map(k => rawData[k]);
    const setClause = keys.map((k, i) => \`\${k} = $\${i + 1}\`).join(', ');

    const text = \`UPDATE \${this.tableName} SET \${setClause} WHERE id = $\${keys.length + 1}\`;
    await query(text, [...values, id]);

    return this.findById(id);
  }`
);

// Actually, the easiest fix for update is:
const betterUpdate = `async update(id, partialData) {
    const existing = await this.findById(id);
    if (!existing) return null;

    // Create a merged raw object by mapping existing to raw, and partial to raw
    // BUT mapToRaw expects an entity.
    // We can just construct a dummy entity by bypassing validation?
    // Let's just pass mergedData to mapToRaw. It will pick up camelCase fields!
    
    const mergedData = { ...existing, ...partialData };
    const rawData = this.mapToRaw(mergedData);

    const keys = Object.keys(rawData).filter(k => rawData[k] !== undefined && k !== 'id');
    const values = keys.map(k => rawData[k]);
    const setClause = keys.map((k, i) => \`\${k} = $\${i + 1}\`).join(', ');

    const text = \`UPDATE \${this.tableName} SET \${setClause} WHERE id = $\${keys.length + 1}\`;
    const { query } = await import('../database/PostgresConnection.js');
    await query(text, [...values, id]);

    return this.findById(id);
  }`;

baseRepo = fs.readFileSync(baseRepoPath, 'utf8');
baseRepo = baseRepo.replace(/async update\(id, partialData\) \{[\s\S]*?return this\.findById\(id\);\s*\}/, betterUpdate);

// Also fix create tempData logic
const betterCreate = `async create(data) {
    const tempData = data.id ? data : { ...data, id: 1 };
    
    // Instead of instantiating entity (which fails validation), just map directly to raw
    const rawData = this.mapToRaw(tempData);
    if (!data.id) delete rawData.id;

    const keys = Object.keys(rawData).filter(k => rawData[k] !== undefined);
    const values = keys.map(k => rawData[k]);
    const placeholders = keys.map((_, i) => \`$\${i + 1}\`).join(', ');
    const columns = keys.join(', ');

    const text = \`INSERT INTO \${this.tableName} (\${columns}) VALUES (\${placeholders}) RETURNING id\`;
    const { query } = await import('../database/PostgresConnection.js');
    const result = await query(text, values);
    
    return this.findById(result.rows[0].id);
  }`;
baseRepo = baseRepo.replace(/async create\(data\) \{[\s\S]*?return this\.findById\(result\.rows\[0\]\.id\);\s*\}/, betterCreate);

fs.writeFileSync(baseRepoPath, baseRepo);
