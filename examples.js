/**
 * Usage Examples for BW School Scraper
 */

const { BWSchoolScraper } = require('./bw-school-scraper');

// ==========================================
// Example 1: Basic Usage
// ==========================================
async function example1_basic() {
    console.log('\n📚 Example 1: Basic Usage\n');
    
    const scraper = new BWSchoolScraper({
        maxSchools: 5,
        headless: false  // Watch the browser
    });

    const results = await scraper.scrape();
    await scraper.saveResults();
    
    console.log(`Scraped ${results.schools.length} schools`);
}

// ==========================================
// Example 2: Scrape All Schools (Production)
// ==========================================
async function example2_scrapeAll() {
    console.log('\n🏫 Example 2: Scrape All Schools\n');
    
    const scraper = new BWSchoolScraper({
        maxSchools: null,        // null = all schools
        headless: true,          // Run in background
        waitBetweenClicks: 2000, // Be respectful: 2 sec delay
        outputDir: './data'      // Custom output folder
    });

    const results = await scraper.scrape();
    await scraper.saveResults();
    
    console.log('✅ Complete!');
    console.log(`   Total: ${results.stats.total}`);
    console.log(`   Errors: ${results.stats.errors}`);
}

// ==========================================
// Example 3: Get Data Without Saving
// ==========================================
async function example3_dataOnly() {
    console.log('\n💾 Example 3: Get Data Only (No File Saving)\n');
    
    const scraper = new BWSchoolScraper({
        maxSchools: 10,
        headless: true
    });

    const results = await scraper.scrape();
    
    // Use the data directly
    results.schools.forEach(school => {
        console.log(`${school.name} - ${school.city}`);
    });
    
    return results.schools;
}

// ==========================================
// Example 4: Save to Database
// ==========================================
async function example4_saveToDatabase() {
    console.log('\n🗄️  Example 4: Save to Database\n');
    
    const scraper = new BWSchoolScraper({
        maxSchools: 10,
        headless: true
    });

    const results = await scraper.scrape();
    
    // Example: Save to MongoDB
    const { MongoClient } = require('mongodb');
    const client = new MongoClient('mongodb://localhost:27017');
    
    try {
        await client.connect();
        const db = client.db('education');
        const collection = db.collection('schools');
        
        // Clear existing data
        await collection.deleteMany({});
        
        // Insert new data
        await collection.insertMany(results.schools);
        
        console.log(`✅ Saved ${results.schools.length} schools to MongoDB`);
    } finally {
        await client.close();
    }
}

// ==========================================
// Example 5: Filter and Process Data
// ==========================================
async function example5_filterData() {
    console.log('\n🔍 Example 5: Filter and Process Data\n');
    
    const scraper = new BWSchoolScraper({
        maxSchools: 50,
        headless: true
    });

    const results = await scraper.scrape();
    
    // Filter schools by city
    const stuttgartSchools = results.schools.filter(
        s => s.city && s.city.includes('Stuttgart')
    );
    
    console.log(`Found ${stuttgartSchools.length} schools in Stuttgart`);
    
    // Group by school type
    const byType = results.schools.reduce((acc, school) => {
        const type = school.schoolType || 'Unknown';
        if (!acc[type]) acc[type] = [];
        acc[type].push(school);
        return acc;
    }, {});
    
    console.log('\nSchools by type:');
    Object.entries(byType).forEach(([type, schools]) => {
        console.log(`  ${type}: ${schools.length}`);
    });
}

// ==========================================
// Example 6: Send Results via Email
// ==========================================
async function example6_emailResults() {
    console.log('\n📧 Example 6: Send Results via Email\n');
    
    const nodemailer = require('nodemailer');
    
    const scraper = new BWSchoolScraper({
        maxSchools: 10,
        headless: true
    });

    const results = await scraper.scrape();
    await scraper.saveResults();
    
    // Create email transporter
    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: 'your-email@gmail.com',
            pass: 'your-app-password'
        }
    });
    
    // Send email with attachment
    await transporter.sendMail({
        from: 'scraper@example.com',
        to: 'recipient@example.com',
        subject: `School Scraper Results - ${results.stats.total} schools`,
        text: `Scraping complete!\n\nTotal: ${results.stats.total}\nErrors: ${results.stats.errors}`,
        attachments: [
            {
                filename: 'schools.json',
                path: './output/schools.json'
            },
            {
                filename: 'schools.csv',
                path: './output/schools.csv'
            }
        ]
    });
    
    console.log('✅ Email sent!');
}

// ==========================================
// Example 7: Webhook Notification
// ==========================================
async function example7_webhook() {
    console.log('\n🔔 Example 7: Webhook Notification\n');
    
    const axios = require('axios');
    
    const scraper = new BWSchoolScraper({
        maxSchools: 10,
        headless: true
    });

    const results = await scraper.scrape();
    
    // Send to webhook (Make.com, Zapier, n8n, etc.)
    await axios.post('https://hook.eu1.make.com/YOUR_WEBHOOK_ID', {
        event: 'scraping_complete',
        timestamp: new Date().toISOString(),
        schools: results.schools,
        stats: results.stats
    });
    
    console.log('✅ Webhook notified!');
}

// ==========================================
// Example 8: Incremental Scraping
// ==========================================
async function example8_incremental() {
    console.log('\n🔄 Example 8: Incremental Scraping (Only New Schools)\n');
    
    const fs = require('fs').promises;
    const path = require('path');
    
    // Load existing schools
    const existingFile = './output/schools.json';
    let existing = [];
    
    try {
        const data = await fs.readFile(existingFile, 'utf8');
        existing = JSON.parse(data);
    } catch (e) {
        console.log('No existing data found');
    }
    
    const existingNames = new Set(existing.map(s => s.name));
    
    // Scrape all schools
    const scraper = new BWSchoolScraper({
        maxSchools: null,
        headless: true
    });

    const results = await scraper.scrape();
    
    // Filter to only new schools
    const newSchools = results.schools.filter(
        s => !existingNames.has(s.name)
    );
    
    console.log(`Found ${newSchools.length} new schools`);
    
    if (newSchools.length > 0) {
        // Merge with existing
        const combined = [...existing, ...newSchools];
        
        // Save
        await fs.writeFile(
            existingFile,
            JSON.stringify(combined, null, 2)
        );
        
        console.log(`✅ Added ${newSchools.length} new schools`);
    }
}

// ==========================================
// Example 9: Error Handling & Retry
// ==========================================
async function example9_errorHandling() {
    console.log('\n⚠️  Example 9: Error Handling & Retry\n');
    
    const maxRetries = 3;
    let attempt = 0;
    let results = null;
    
    while (attempt < maxRetries) {
        try {
            attempt++;
            console.log(`Attempt ${attempt}/${maxRetries}...`);
            
            const scraper = new BWSchoolScraper({
                maxSchools: 10,
                headless: true,
                timeout: 30000
            });

            results = await scraper.scrape();
            
            if (results.schools.length > 0) {
                console.log('✅ Success!');
                break;
            }
        } catch (error) {
            console.error(`❌ Attempt ${attempt} failed:`, error.message);
            
            if (attempt < maxRetries) {
                const delay = attempt * 5000; // Exponential backoff
                console.log(`Waiting ${delay}ms before retry...`);
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
    }
    
    if (!results || results.schools.length === 0) {
        throw new Error('All retry attempts failed');
    }
    
    await new BWSchoolScraper().saveResults();
}

// ==========================================
// Example 10: Real-time Progress Updates
// ==========================================
async function example10_progressUpdates() {
    console.log('\n📊 Example 10: Real-time Progress Updates\n');
    
    const scraper = new BWSchoolScraper({
        maxSchools: 20,
        headless: true
    });
    
    // Override the clickAndExtract method to add progress callback
    const originalMethod = scraper.clickAndExtract.bind(scraper);
    scraper.clickAndExtract = async function(page, element, index) {
        await originalMethod(page, element, index);
        
        // Progress callback
        const progress = ((index + 1) / this.config.maxSchools) * 100;
        console.log(`Progress: ${progress.toFixed(1)}% (${index + 1}/${this.config.maxSchools})`);
        
        // Could send to WebSocket, SSE, etc.
        // io.emit('progress', { current: index + 1, total: this.config.maxSchools });
    };
    
    await scraper.scrape();
    await scraper.saveResults();
}

// ==========================================
// Run Examples
// ==========================================

// Uncomment the example you want to run:

// example1_basic();
// example2_scrapeAll();
// example3_dataOnly();
// example4_saveToDatabase();
// example5_filterData();
// example6_emailResults();
// example7_webhook();
// example8_incremental();
// example9_errorHandling();
// example10_progressUpdates();

// Or run them all:
async function runAll() {
    try {
        await example1_basic();
        // Add more as needed
    } catch (error) {
        console.error('Error:', error);
    }
}

// runAll();

module.exports = {
    example1_basic,
    example2_scrapeAll,
    example3_dataOnly,
    example4_saveToDatabase,
    example5_filterData,
    example6_emailResults,
    example7_webhook,
    example8_incremental,
    example9_errorHandling,
    example10_progressUpdates
};
