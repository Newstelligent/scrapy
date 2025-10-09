/**
 * Regenerate CSV from schools.json
 * Reads the schools.json file and regenerates the CSV file
 */

const fs = require('fs').promises;
const path = require('path');

async function regenerateCSV() {
    console.log('🔄 Regenerating CSV from schools.json...\n');

    const outputDir = './output';
    const jsonPath = path.join(outputDir, 'schools.json');
    const csvPath = path.join(outputDir, 'schools.csv');

    try {
        // Read schools.json
        console.log('📖 Reading schools.json...');
        const jsonData = await fs.readFile(jsonPath, 'utf8');
        const schools = JSON.parse(jsonData);
        
        console.log(`   ✅ Loaded ${schools.length} schools from JSON\n`);

        if (schools.length === 0) {
            console.log('⚠️  No schools found in JSON file');
            return;
        }

        // Convert to CSV
        console.log('🔨 Converting to CSV...');
        const csv = convertToCSV(schools);
        
        // Save CSV
        console.log('💾 Saving CSV file...');
        await fs.writeFile(csvPath, csv, 'utf8');
        
        console.log(`   ✅ CSV file saved: ${csvPath}\n`);
        
        // Show statistics
        console.log('📊 CSV Statistics:');
        console.log(`   - Total rows: ${schools.length}`);
        console.log(`   - File size: ${(csv.length / 1024).toFixed(2)} KB`);
        
        console.log('\n✅ CSV regeneration complete!\n');
        
    } catch (error) {
        console.error('❌ Error:', error.message);
        process.exit(1);
    }
}

/**
 * Convert schools data to CSV
 * Same logic as in bw-school-scraper.js
 */
function convertToCSV(data) {
    if (data.length === 0) return '';

    // Get all unique keys
    const keys = [...new Set(data.flatMap(Object.keys))];
    
    // Filter out complex fields
    const simpleKeys = keys.filter(k => !['rawHtml', 'rawText'].includes(k));

    // Create header
    const header = simpleKeys.join(',');

    // Create rows
    const rows = data.map(school => {
        return simpleKeys.map(key => {
            const value = school[key] || '';
            // Escape commas and quotes
            const escaped = String(value).replace(/"/g, '""');
            return `"${escaped}"`;
        }).join(',');
    });

    return [header, ...rows].join('\n');
}

// Run if called directly
if (require.main === module) {
    regenerateCSV().then(() => {
        process.exit(0);
    }).catch((error) => {
        console.error('Fatal error:', error);
        process.exit(1);
    });
}

module.exports = { regenerateCSV };
