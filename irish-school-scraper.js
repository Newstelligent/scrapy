/**
 * Irish Government Schools Scraper
 * Scrapes school data from https://www.gov.ie/en/schools/
 * Focuses on extracting complete contact information, especially email addresses
 */

require('dotenv').config();

const puppeteer = require('puppeteer');
const fs = require('fs').promises;
const path = require('path');
const OpenAI = require('openai');

class IrishSchoolScraper {
    constructor(options = {}) {
        this.config = {
            url: 'https://www.gov.ie/en/schools/?roll_number=&school_level=POST+PRIMARY',
            maxSchools: options.maxSchools || null,
            headless: options.headless !== undefined ? options.headless : true,
            timeout: options.timeout || 30000,
            waitBetweenPages: options.waitBetweenPages || 1000,
            outputDir: options.outputDir || './output',
            useAI: options.useAI !== undefined ? options.useAI : true,
            openaiApiKey: options.openaiApiKey || process.env.OPENAI_API_KEY,
            schoolLevel: options.schoolLevel || 'POST+PRIMARY', // 'PRIMARY', 'POST+PRIMARY', or null for all
            ...options
        };
        
        this.schools = [];
        this.errors = [];
        
        // Initialize OpenAI if available
        if (this.config.useAI && this.config.openaiApiKey) {
            this.openai = new OpenAI({
                apiKey: this.config.openaiApiKey
            });
            console.log('🤖 AI-powered data parsing enabled');
        } else if (this.config.useAI) {
            console.log('⚠️  AI parsing enabled but no API key provided. Set OPENAI_API_KEY environment variable.');
            this.config.useAI = false;
        }
    }

    /**
     * Main scraping method
     */
    async scrape() {
        console.log('🚀 Starting Irish Schools Scraper...');
        console.log(`📊 Configuration:`, {
            maxSchools: this.config.maxSchools || 'ALL',
            schoolLevel: this.config.schoolLevel,
            headless: this.config.headless,
            url: this.config.url
        });

        const browser = await puppeteer.launch({
            headless: this.config.headless,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu'
            ]
        });

        try {
            const page = await browser.newPage();
            
            // Capture console messages (disabled for production)
            // page.on('console', msg => console.log(`   [Browser]: ${msg.text()}`));
            
            // Set realistic user agent
            await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
            await page.setViewport({ width: 1920, height: 1080 });

            console.log('📍 Navigating to schools directory...');
            await page.goto(this.config.url, {
                waitUntil: 'networkidle2',
                timeout: this.config.timeout
            });

            await this.delay(1000);
            
            // Accept cookies and wait for dynamic content
            await this.acceptCookies(page);
            
            // Scroll page to trigger lazy loading
            console.log('   Scrolling to trigger content load...');
            await page.evaluate(() => window.scrollTo(0, 500));
            await this.delay(1000);
            await page.evaluate(() => window.scrollTo(0, 0));
            await this.delay(1000);

            // Get all school links from ALL pages (with pagination)
            const schoolLinks = await this.getAllSchoolLinksWithPagination(page);
            console.log(`📚 Found ${schoolLinks.length} schools total (all pages)`);

            // Limit schools if specified
            const linksToProcess = this.config.maxSchools ? 
                schoolLinks.slice(0, this.config.maxSchools) : 
                schoolLinks;

            console.log(`🎯 Processing ${linksToProcess.length} schools...\n`);

            // Process each school
            for (let i = 0; i < linksToProcess.length; i++) {
                try {
                    console.log(`\n🏫 Processing school ${i + 1}/${linksToProcess.length}: ${linksToProcess[i].name}`);
                    
                    await this.scrapeSchoolDetail(page, linksToProcess[i].url, i + 1);
                    
                    await this.delay(this.config.waitBetweenPages);
                    
                } catch (error) {
                    console.log(`   ❌ Error: ${error.message}`);
                    this.errors.push({ 
                        index: i + 1, 
                        school: linksToProcess[i].name,
                        error: error.message 
                    });
                }
            }

            console.log(`\n✅ Scraping complete!`);
            console.log(`   📚 Successfully scraped: ${this.schools.length} schools`);
            console.log(`   ⚠️  Errors encountered: ${this.errors.length}`);

        } catch (error) {
            console.error('❌ Fatal error during scraping:', error.message);
            this.errors.push({ type: 'FATAL', error: error.message });
        } finally {
            await browser.close();
        }

        return {
            schools: this.schools,
            errors: this.errors,
            stats: {
                total: this.schools.length,
                errors: this.errors.length
            }
        };
    }

    /**
     * Accept cookies - separated method
     */
    async acceptCookies(page) {
        try {
            await page.evaluate(() => {
                const buttons = Array.from(document.querySelectorAll('button'));
                const acceptButton = buttons.find(b => 
                    b.textContent.includes('Accept all cookies')
                );
                if (acceptButton) {
                    acceptButton.click();
                }
            });
            console.log('   Accepted cookies');
            await this.delay(3000);
        } catch (e) {
            console.log('   No cookie banner');
        }
    }

    /**
     * Get all school links from ALL pages with pagination
     */
    async getAllSchoolLinksWithPagination(page) {
        let allSchoolLinks = [];
        let currentPage = 1;
        
        while (true) {
            console.log(`\n📄 Scraping page ${currentPage}...`);
            
            // Get schools from current page
            const pageLinks = await this.getSchoolLinksFromCurrentPage(page);
            console.log(`   Found ${pageLinks.length} schools on page ${currentPage}`);
            
            // Add to total (avoid duplicates)
            pageLinks.forEach(school => {
                const exists = allSchoolLinks.find(s => s.url === school.url);
                if (!exists) {
                    allSchoolLinks.push(school);
                }
            });
            
            // Check if we've reached the maxSchools limit
            if (this.config.maxSchools && allSchoolLinks.length >= this.config.maxSchools) {
                console.log(`   Reached maxSchools limit (${this.config.maxSchools})`);
                break;
            }
            
            // Try to find and click "Next" button
            const hasNextPage = await page.evaluate(() => {
                // Look for "Next" link or button
                const links = Array.from(document.querySelectorAll('a, button'));
                const nextButton = links.find(link => {
                    const text = link.textContent.trim().toLowerCase();
                    return text === 'next' || 
                           text.includes('next') || 
                           text === '›' ||
                           text === '→';
                });
                
                if (nextButton && !nextButton.disabled && !nextButton.classList.contains('disabled')) {
                    nextButton.click();
                    return true;
                }
                return false;
            });
            
            if (!hasNextPage) {
                console.log(`   No more pages found`);
                break;
            }
            
            console.log(`   Navigating to page ${currentPage + 1}...`);
            currentPage++;
            
            // Wait for new page to load
            await this.delay(3000);
            
            // Wait for schools to appear on new page
            try {
                await page.waitForFunction(
                    () => {
                        const links = Array.from(document.querySelectorAll('a'));
                        return links.some(link => 
                            link.textContent.includes('COMMUNITY') || 
                            link.textContent.includes('COLLEGE') ||
                            link.textContent.includes('VOCATIONAL')
                        );
                    },
                    { timeout: 10000 }
                );
            } catch (e) {
                console.log(`   Warning: Timeout waiting for schools on page ${currentPage}`);
            }
        }
        
        return allSchoolLinks;
    }

    /**
     * Get school links from the current page only
     */
    async getSchoolLinksFromCurrentPage(page) {
        // Wait for schools to appear - they load dynamically  
        console.log('   Waiting for schools to appear in DOM...');
        try {
            await page.waitForFunction(
                () => {
                    const links = Array.from(document.querySelectorAll('a'));
                    return links.some(link => 
                        link.textContent.includes('COMMUNITY') || 
                        link.textContent.includes('COLLEGE') ||
                        link.textContent.includes('VOCATIONAL')
                    );
                },
                { timeout: 10000 }
            );
            console.log('   Schools detected in DOM!');
        } catch (e) {
            console.log('   Continuing anyway...');
        }
        
        // Scroll down to load ALL schools on the page
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await this.delay(1000);
        await page.evaluate(() => window.scrollTo(0, 0));
        await this.delay(500);
        
        // Extract school links using structural pattern - works for ANY school name
        const links = await page.evaluate(() => {
            const schoolLinks = [];
            const allLinks = Array.from(document.querySelectorAll('a'));
            
            console.log(`Total links on page: ${allLinks.length}`);
            
            allLinks.forEach(link => {
                const text = link.textContent.trim();
                const href = link.href;
                
                // Strategy: ALL school results have "Department of Education and Youth; School" 
                // text in their parent/sibling elements
                if (href && href.includes('gov.ie') && !href.includes('#') && text.length > 5) {
                    // Exclude obvious non-school links by text
                    if (text.includes('close') || text === 'Post Primary' || text.trim() === '') {
                        return;
                    }
                    
                    // Get parent element and check siblings
                    const parent = link.parentElement;
                    if (!parent) return;
                    
                    // Check if this link has "Department of Education and Youth; School" nearby
                    const parentText = parent.textContent || '';
                    const nextSiblingText = parent.nextElementSibling ? parent.nextElementSibling.textContent : '';
                    const combinedContext = parentText + ' ' + nextSiblingText;
                    
                    const isSchoolResult = 
                        combinedContext.includes('Department of Education and Youth') &&
                        combinedContext.includes('School');
                    
                    if (isSchoolResult) {
                        const exists = schoolLinks.find(s => s.url === href);
                        if (!exists) {
                            schoolLinks.push({
                                name: text,
                                url: href
                            });
                            console.log(`Found school: "${text.substring(0, 50)}"`);
                        }
                    }
                }
            });
            
            console.log(`Extracted ${schoolLinks.length} school links`);
            return schoolLinks;
        });

        return links;
    }

    /**
     * Scrape detailed information from a school's page
     */
    async scrapeSchoolDetail(page, url, index) {
        try {
            // Navigate to school detail page
            await page.goto(url, {
                waitUntil: 'networkidle2',
                timeout: this.config.timeout
            });

            await this.delay(1000);

            // Extract school data
            const schoolData = await page.evaluate(() => {
                const getText = (label) => {
                    // Strategy 1: Look in all text nodes for the label
                    const allElements = Array.from(document.querySelectorAll('*'));
                    
                    for (const el of allElements) {
                        // Skip script and style tags
                        if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
                        
                        // Check if this element's direct text (not children) matches the label
                        const directText = Array.from(el.childNodes)
                            .filter(node => node.nodeType === 3) // Text nodes only
                            .map(node => node.textContent.trim())
                            .join(' ');
                        
                        if (directText === label) {
                            // Found the label, now look for the value
                            // Try next sibling
                            if (el.nextElementSibling) {
                                const value = el.nextElementSibling.textContent.trim();
                                if (value && value !== label) return value;
                            }
                            
                            // Try parent's next sibling  
                            if (el.parentElement && el.parentElement.nextElementSibling) {
                                const value = el.parentElement.nextElementSibling.textContent.trim();
                                if (value && value !== label) return value;
                            }
                        }
                    }
                    
                    // Strategy 2: Look in table rows
                    const rows = Array.from(document.querySelectorAll('tr'));
                    for (const row of rows) {
                        const cells = row.querySelectorAll('td, th');
                        if (cells.length >= 2) {
                            if (cells[0].textContent.trim() === label) {
                                return cells[1].textContent.trim();
                            }
                        }
                    }
                    
                    return null;
                };

                const getLink = (label) => {
                    // Find email or website links
                    const links = Array.from(document.querySelectorAll('a'));
                    
                    // First try to find the label and get link from next element
                    const allElements = Array.from(document.querySelectorAll('*'));
                    for (const el of allElements) {
                        if (el.textContent.trim() === label && el.nextElementSibling) {
                            const link = el.nextElementSibling.querySelector('a');
                            if (link) return link.href;
                        }
                    }
                    
                    // Fallback: find any link with matching text
                    const link = links.find(a => a.textContent.trim().includes(label.toLowerCase()));
                    return link ? link.href : null;
                };

                return {
                    // Basic Information
                    name: document.querySelector('h1')?.textContent.trim() || null,
                    rollNumber: getText('Roll Number'),
                    level: getText('Level'),
                    schoolLevel: getText('School Level'),
                    
                    // Details
                    funding: getText('Funding'),
                    ethos: getText('Ethos'),
                    gender: getText('Gender'),
                    languageOfInstruction: getText('Language of instruction'),
                    
                    // Address
                    address: getText('Address'),
                    county: getText('County'),
                    eircode: getText('Eircode'),
                    
                    // Contact (MOST IMPORTANT - especially email)
                    principalName: getText("Principal's Name") || getText('Principal'),
                    email: getText('Email'),
                    phoneNumber: getText('Phone Number'),
                    faxNumber: getText('Fax Number'),
                    website: getText('Website') || getLink('http'),
                    
                    // Additional Details
                    dayBoarding: getText('Day/Boarding'),
                    deis: getText('DEIS'),
                    transitionYear: getText('Transition Year'),
                    enrolmentMale: getText('Enrolment Male'),
                    enrolmentFemale: getText('Enrolment Female'),
                    
                    // Raw data for AI parsing fallback
                    rawText: document.body.textContent.trim()
                };
            });

            // Enhance data with AI if enabled
            if (this.config.useAI && this.openai) {
                console.log('   🤖 Using AI to verify and enhance data...');
                try {
                    const enhancedData = await this.parseWithAI(schoolData.rawText, schoolData);
                    Object.assign(schoolData, enhancedData);
                    schoolData.aiParsed = true;
                } catch (error) {
                    console.log(`   ⚠️  AI parsing failed: ${error.message}`);
                    schoolData.aiParsed = false;
                }
            }

            schoolData.index = index;
            schoolData.scrapedAt = new Date().toISOString();
            schoolData.sourceUrl = url;
            
            this.schools.push(schoolData);
            
            // Log extracted info
            console.log(`   ✓ Name: ${schoolData.name}`);
            console.log(`   ✓ Roll Number: ${schoolData.rollNumber}`);
            console.log(`   ✓ Email: ${schoolData.email || 'NOT FOUND'}`);
            console.log(`   ✓ Phone: ${schoolData.phoneNumber || 'NOT FOUND'}`);
            
            if (!schoolData.email) {
                console.log('   ⚠️  WARNING: No email found for this school!');
            }
            
            // Save incrementally
            await this.saveRawDataIncremental(schoolData);
            
        } catch (error) {
            console.log(`   ❌ Failed to scrape detail page: ${error.message}`);
            throw error;
        }
    }

    /**
     * Parse and verify school data using OpenAI
     * Special focus on email extraction
     */
    async parseWithAI(rawText, existingData) {
        const completion = await this.openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
                {
                    role: "system",
                    content: `You are a data extraction expert for Irish schools. Extract and verify structured school information.
                    
CRITICAL: Email addresses are the MOST IMPORTANT field. Look very carefully for email addresses in the text.
Common patterns: *@*.ie, principal email, school email, contact email

Return ONLY valid JSON with these fields:
- name (school name)
- rollNumber
- email (CRITICAL - look very carefully)
- phoneNumber
- principalName
- address
- county
- website

If a field is not found, use null. Be extremely thorough in finding the email address.`
                },
                {
                    role: "user",
                    content: `Extract school information. Pay special attention to finding the email address.

Existing extracted data (verify and enhance):
${JSON.stringify(existingData, null, 2)}

Full page text:
${rawText.substring(0, 3000)}`
                }
            ],
            response_format: { type: "json_object" }
        });

        const parsed = JSON.parse(completion.choices[0].message.content);
        
        return {
            name: parsed.name || existingData.name,
            email: parsed.email || existingData.email,
            phoneNumber: parsed.phoneNumber || existingData.phoneNumber,
            principalName: parsed.principalName || existingData.principalName,
            address: parsed.address || existingData.address,
            county: parsed.county || existingData.county,
            website: parsed.website || existingData.website,
            rollNumber: parsed.rollNumber || existingData.rollNumber
        };
    }

    /**
     * Save results to files
     */
    async saveResults() {
        console.log('\n💾 Saving results...');
        
        // Create output directory
        await fs.mkdir(this.config.outputDir, { recursive: true });

        // Count schools with emails
        const withEmail = this.schools.filter(s => s.email).length;
        const withoutEmail = this.schools.length - withEmail;
        
        console.log('\n📊 Email Statistics:');
        console.log(`   ✅ Schools with email: ${withEmail}`);
        console.log(`   ⚠️  Schools without email: ${withoutEmail}`);
        if (withoutEmail > 0) {
            console.log('\n   Schools missing emails:');
            this.schools.filter(s => !s.email).forEach(s => {
                console.log(`      - ${s.name} (${s.rollNumber})`);
            });
        }

        // Save JSON
        const jsonPath = path.join(this.config.outputDir, 'irish-schools.json');
        await fs.writeFile(
            jsonPath,
            JSON.stringify(this.schools, null, 2),
            'utf8'
        );
        console.log(`\n   ✓ Saved JSON: ${jsonPath}`);

        // Save CSV
        if (this.schools.length > 0) {
            const csvPath = path.join(this.config.outputDir, 'irish-schools.csv');
            const csv = this.convertToCSV(this.schools);
            await fs.writeFile(csvPath, csv, 'utf8');
            console.log(`   ✓ Saved CSV: ${csvPath}`);
        }

        // Save errors log
        if (this.errors.length > 0) {
            const errorsPath = path.join(this.config.outputDir, 'irish-errors.json');
            await fs.writeFile(
                errorsPath,
                JSON.stringify(this.errors, null, 2),
                'utf8'
            );
            console.log(`   ⚠️  Saved error log: ${errorsPath}`);
        }

        return {
            jsonPath,
            csvPath: this.schools.length > 0 ? path.join(this.config.outputDir, 'irish-schools.csv') : null,
            errorsPath: this.errors.length > 0 ? path.join(this.config.outputDir, 'irish-errors.json') : null
        };
    }

    /**
     * Convert schools data to CSV
     */
    convertToCSV(data) {
        if (data.length === 0) return '';

        // Define desired column order
        const columns = [
            'index',
            'name',
            'rollNumber',
            'email',
            'phoneNumber',
            'faxNumber',
            'website',
            'principalName',
            'address',
            'county',
            'eircode',
            'level',
            'schoolLevel',
            'funding',
            'ethos',
            'gender',
            'languageOfInstruction',
            'dayBoarding',
            'deis',
            'transitionYear',
            'enrolmentMale',
            'enrolmentFemale',
            'sourceUrl',
            'scrapedAt'
        ];

        // Create header
        const header = columns.join(',');

        // Create rows
        const rows = data.map(school => {
            return columns.map(key => {
                const value = school[key] || '';
                // Escape commas and quotes
                const escaped = String(value).replace(/"/g, '""');
                return `"${escaped}"`;
            }).join(',');
        });

        return [header, ...rows].join('\n');
    }

    /**
     * Save raw data incrementally
     */
    async saveRawDataIncremental(schoolData) {
        try {
            await fs.mkdir(this.config.outputDir, { recursive: true });
            
            const rawDataPath = path.join(this.config.outputDir, 'irish-raw-data.jsonl');
            const jsonLine = JSON.stringify(schoolData) + '\n';
            await fs.appendFile(rawDataPath, jsonLine, 'utf8');
        } catch (error) {
            console.log(`   ⚠️  Failed to save raw data: ${error.message}`);
        }
    }

    /**
     * Delay helper
     */
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

/**
 * Run scraper
 */
async function main() {
    console.log('='.repeat(70));
    console.log('  Irish Government Schools Scraper');
    console.log('  https://www.gov.ie/en/schools/');
    console.log('='.repeat(70));

    const scraper = new IrishSchoolScraper({
        maxSchools: null,      // Set to number for testing, null for all schools
        schoolLevel: 'POST+PRIMARY',  // 'PRIMARY', 'POST+PRIMARY', or remove for all
        headless: false,       // Set to true for background operation
        outputDir: './output',
        useAI: true           // Enable AI for better email extraction
    });

    try {
        const results = await scraper.scrape();
        const files = await scraper.saveResults();

        console.log('\n' + '='.repeat(70));
        console.log('🎉 Scraping Complete!');
        console.log('='.repeat(70));
        console.log(`📊 Stats:`);
        console.log(`   - Schools scraped: ${results.stats.total}`);
        console.log(`   - Errors: ${results.stats.errors}`);
        console.log(`\n📁 Files:`);
        console.log(`   - JSON: ${files.jsonPath}`);
        if (files.csvPath) console.log(`   - CSV: ${files.csvPath}`);
        if (files.errorsPath) console.log(`   - Errors: ${files.errorsPath}`);

    } catch (error) {
        console.error('\n❌ Scraper failed:', error);
        process.exit(1);
    }
}

// Run if called directly
if (require.main === module) {
    main().then(() => {
        console.log('\n✨ Done!');
        process.exit(0);
    });
}

// Export for use as a module
module.exports = { IrishSchoolScraper };
