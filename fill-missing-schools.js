/**
 * Fill Missing Schools - Re-scrape schools that were missed
 * Detects gaps in the data and specifically targets those missing entries
 */

require('dotenv').config();

const fs = require('fs').promises;
const path = require('path');
const { BWSchoolScraper } = require('./bw-school-scraper');

async function fillMissingSchools() {
    console.log('='.repeat(70));
    console.log('  Fill Missing Schools');
    console.log('='.repeat(70));
    
    const outputDir = './output';
    const jsonPath = path.join(outputDir, 'schools.json');
    
    // Load existing schools
    console.log('\n📂 Loading existing schools...');
    let schools;
    try {
        const data = await fs.readFile(jsonPath, 'utf8');
        schools = JSON.parse(data);
        console.log(`✅ Loaded ${schools.length} schools`);
    } catch (error) {
        console.error('❌ Error loading schools.json:', error.message);
        console.log('💡 Run the scraper first: npm start');
        process.exit(1);
    }
    
    // Find missing indices
    const existingIndices = schools.map(s => s.index).filter(i => i).sort((a, b) => a - b);
    const maxIndex = Math.max(...existingIndices);
    
    const missingIndices = [];
    for (let i = 1; i <= maxIndex; i++) {
        if (!existingIndices.includes(i)) {
            missingIndices.push(i);
        }
    }
    
    if (missingIndices.length === 0) {
        console.log('\n✅ No missing schools! All indices are present.');
        console.log(`   Continuous sequence from 1 to ${maxIndex}`);
        process.exit(0);
    }
    
    console.log(`\n🔍 Found ${missingIndices.length} missing schools:`);
    console.log(`   Missing indices: ${missingIndices.slice(0, 10).join(', ')}${missingIndices.length > 10 ? '...' : ''}`);
    console.log(`   First missing: #${missingIndices[0]}`);
    console.log(`   Last missing: #${missingIndices[missingIndices.length - 1]}`);
    
    // Interactive school type selection
    const readline = require('readline').createInterface({
        input: process.stdin,
        output: process.stdout
    });

    const question = (query) => new Promise((resolve) => readline.question(query, resolve));

    console.log('\n🏫 Select School Types to Fill:');
    console.log('='.repeat(70));
    
    const gymnasien = await question('Include Gymnasien? (y/n) [y]: ');
    const realschulen = await question('Include Realschulen? (y/n) [n]: ');
    const gemeinschaftsschulen = await question('Include Gemeinschaftsschulen? (y/n) [n]: ');
    const werkrealschulen = await question('Include Werkrealschulen? (y/n) [n]: ');
    
    readline.close();

    const config = {
        gymnasien: !gymnasien || gymnasien.toLowerCase() === 'y',
        realschulen: realschulen.toLowerCase() === 'y',
        gemeinschaftsschulen: gemeinschaftsschulen.toLowerCase() === 'y',
        werkrealschulen: werkrealschulen.toLowerCase() === 'y'
    };
    
    console.log('\n✅ Configuration:');
    console.log('   School Types:');
    console.log(`      ${config.gymnasien ? '✅' : '⏹️'} Gymnasien`);
    console.log(`      ${config.realschulen ? '✅' : '⏹️'} Realschulen`);
    console.log(`      ${config.gemeinschaftsschulen ? '✅' : '⏹️'} Gemeinschaftsschulen`);
    console.log(`      ${config.werkrealschulen ? '✅' : '⏹️'} Werkrealschulen`);
    
    console.log(`\n🚀 Starting targeted re-scrape for ${missingIndices.length} missing schools...\n`);
    
    // Use the scraper to get all schools, then we'll identify and save only the missing ones
    const scraper = new BWSchoolScraper({
        maxSchools: maxIndex, // Scrape up to max index to get all potential schools
        schoolTypes: config,
        headless: false,
        outputDir: './output-temp', // Temporary directory
        appendMode: false
    });
    
    try {
        await scraper.scrape();
        
        // Now extract only the missing schools from this run
        const newSchools = scraper.schools;
        console.log(`\n📊 Scraped ${newSchools.length} total schools`);
        
        // Filter to only schools at missing indices
        const foundMissing = [];
        missingIndices.forEach(missingIdx => {
            // Find school at this index position
            const school = newSchools.find(s => s.listPosition === missingIdx);
            if (school) {
                foundMissing.push(school);
            }
        });
        
        console.log(`✅ Found ${foundMissing.length} of the ${missingIndices.length} missing schools`);
        
        if (foundMissing.length > 0) {
            // Add missing schools to existing data
            const updatedSchools = [...schools, ...foundMissing];
            
            // Sort by index
            updatedSchools.sort((a, b) => (a.index || 0) - (b.index || 0));
            
            // Save updated JSON
            await fs.writeFile(jsonPath, JSON.stringify(updatedSchools, null, 2), 'utf8');
            console.log(`\n💾 Saved JSON: ${updatedSchools.length} total schools`);
            
            // Regenerate CSV file
            const csvPath = path.join(outputDir, 'schools.csv');
            const csvData = convertToCSV(updatedSchools);
            await fs.writeFile(csvPath, csvData, 'utf8');
            console.log(`   ✓ Saved CSV: ${csvPath}`);
            
            // Show summary
            console.log('\n' + '='.repeat(70));
            console.log('✅ Gap Filling Complete!');
            console.log('='.repeat(70));
            console.log(`📊 Summary:`);
            console.log(`   Before: ${schools.length} schools`);
            console.log(`   Missing: ${missingIndices.length} schools`);
            console.log(`   Found: ${foundMissing.length} schools`);
            console.log(`   After: ${updatedSchools.length} schools`);
            console.log(`   Still missing: ${missingIndices.length - foundMissing.length} schools`);
            console.log('='.repeat(70));
        }
        
        // Clean up temp directory
        try {
            await fs.rm('./output-temp', { recursive: true });
        } catch (e) {
            // Ignore cleanup errors
        }
        
    } catch (error) {
        console.error('\n❌ Error:', error);
        process.exit(1);
    }
}

/**
 * Convert schools data to CSV
 */
function convertToCSV(data) {
    if (data.length === 0) return '';

    const keys = [...new Set(data.flatMap(Object.keys))];
    const simpleKeys = keys.filter(k => !['rawHtml', 'rawText', 'validation'].includes(k));

    const header = simpleKeys.join(',');
    const rows = data.map(school => {
        return simpleKeys.map(key => {
            const value = school[key] || '';
            const escaped = String(value).replace(/"/g, '""');
            return `"${escaped}"`;
        }).join(',');
    });

    return [header, ...rows].join('\n');
}

// Run
fillMissingSchools().then(() => {
    console.log('\n✨ Done!');
    process.exit(0);
}).catch(error => {
    console.error('\n❌ Fatal error:', error);
    process.exit(1);
});
