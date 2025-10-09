/**
 * Baden-Württemberg School Finder Scraper
 * Production-ready Node.js scraper using Puppeteer
 * Compatible with n8n and Make.com
 */

// Load environment variables from .env file
require('dotenv').config();

const puppeteer = require('puppeteer');
const fs = require('fs').promises;
const path = require('path');
const OpenAI = require('openai');

class BWSchoolScraper {
    constructor(options = {}) {
        this.config = {
            url: 'https://schulfinder.kultus-bw.de/',
            maxSchools: options.maxSchools || null,
            headless: options.headless !== undefined ? options.headless : true,
            timeout: options.timeout || 30000,
            waitBetweenClicks: options.waitBetweenClicks || 750,
            outputDir: options.outputDir || './output',
            useAI: options.useAI !== undefined ? options.useAI : true,
            openaiApiKey: options.openaiApiKey || process.env.OPENAI_API_KEY,
            parallelAI: options.parallelAI !== undefined ? options.parallelAI : true,
            doubleCheckAI: options.doubleCheckAI !== undefined ? options.doubleCheckAI : true,
            // School type selections (all enabled for testing)
            schoolTypes: options.schoolTypes || {
                gymnasien: true,
                realschulen: true,
                gemeinschaftsschulen: true,
                werkrealschulen: true
            },
            ...options
        };
        
        this.schools = [];
        this.rawDataQueue = [];
        this.errors = [];
        this.aiWorkerActive = false;
        
        // Initialize OpenAI if API key is provided and AI is enabled
        if (this.config.useAI && this.config.openaiApiKey) {
            this.openai = new OpenAI({
                apiKey: this.config.openaiApiKey
            });
            console.log('🤖 AI-powered data parsing enabled');
            if (this.config.parallelAI) {
                console.log('⚡ Parallel AI processing enabled - scraping will be faster!');
            }
            if (this.config.doubleCheckAI) {
                console.log('🔍 AI double-check validation enabled (email emphasis)');
            }
        } else if (this.config.useAI) {
            console.log('⚠️  AI parsing enabled but no API key provided. Set OPENAI_API_KEY environment variable.');
            this.config.useAI = false;
        }
    }

    /**
     * Main scraping method
     */
    async scrape() {
        console.log('🚀 Starting Baden-Württemberg School Scraper...');
        console.log(`📊 Configuration:`, {
            maxSchools: this.config.maxSchools || 'ALL',
            headless: this.config.headless,
            url: this.config.url
        });

        const browser = await puppeteer.launch({
            headless: this.config.headless,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--start-maximized'  // Start browser maximized
            ]
        });

        try {
            const page = await browser.newPage();
            
            // Set a realistic user agent
            await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
            
            // Set viewport
            await page.setViewport({ width: 1920, height: 1080 });

            console.log('📍 Navigating to school finder...');
            await page.goto(this.config.url, {
                waitUntil: 'networkidle2',
                timeout: this.config.timeout
            });

            // Wait for initial load
            await this.delay(2000);

            // Try to click search button
            await this.clickSearchButton(page);

            // Wait for results to load
            console.log('⏳ Waiting for results to load...');
            await this.delay(3000);

            // Scrape schools
            await this.scrapeSchools(page);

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
     * Configure search filters and trigger search
     */
    async clickSearchButton(page) {
        console.log('🔎 Configuring search filters...');
        
        try {
            // Step 1: Select "Öffentlich und Privat" (Public and Private schools)
            console.log('   📋 Selecting "Öffentlich und Privat"...');
            
            let publicPrivateClicked = false;
            
            // Try direct click using page.evaluate for more reliable text matching
            try {
                publicPrivateClicked = await page.evaluate(() => {
                    // Find all radio inputs
                    const radios = Array.from(document.querySelectorAll('input[type="radio"]'));
                    
                    // Look for radio with text containing "Öffentlich und Privat" or "Privat"
                    for (const radio of radios) {
                        const label = document.querySelector(`label[for="${radio.id}"]`) || radio.closest('label');
                        if (label) {
                            const text = label.textContent.trim();
                            if (text.includes('Öffentlich und Privat') || text.includes('Privat')) {
                                radio.click();
                                return true;
                            }
                        }
                        
                        // Also check parent element text
                        const parent = radio.parentElement;
                        if (parent && parent.textContent.includes('Öffentlich und Privat')) {
                            radio.click();
                            return true;
                        }
                    }
                    return false;
                });
                
                if (publicPrivateClicked) {
                    console.log('   ✅ Selected "Öffentlich und Privat"');
                    await this.delay(400);
                }
            } catch (e) {
                console.log('   ⚠️  Error selecting radio:', e.message);
            }
            
            if (!publicPrivateClicked) {
                console.log('   ⚠️  Could not find "Öffentlich und Privat" radio button');
            }

            // Step 2: Toggle school types based on configuration
            console.log('   🏫 Selecting school types...');
            
            // Define school types to toggle
            const schoolTypesToToggle = [
                { name: 'Gymnasien', enabled: this.config.schoolTypes.gymnasien },
                { name: 'Realschulen', enabled: this.config.schoolTypes.realschulen },
                { name: 'Gemeinschaftsschulen', enabled: this.config.schoolTypes.gemeinschaftsschulen },
                { name: 'Werkrealschulen', enabled: this.config.schoolTypes.werkrealschulen }
            ];
            
            // Toggle each enabled school type
            for (const schoolType of schoolTypesToToggle) {
                if (!schoolType.enabled) {
                    console.log(`   ⏭️  Skipping ${schoolType.name} (disabled in config)`);
                    continue;
                }
                
                console.log(`   🔘 Toggling "${schoolType.name}"...`);
                
                // Scroll to make school type visible
                try {
                    await page.evaluate((typeName) => {
                        const allText = Array.from(document.body.getElementsByTagName('*'));
                        for (const el of allText) {
                            if (el.textContent.trim() === typeName || 
                                (el.textContent.includes(typeName) && el.textContent.length < 50)) {
                                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                break;
                            }
                        }
                    }, schoolType.name);
                    await this.delay(400);
                } catch (e) {
                    console.log(`   ⚠️  Could not scroll to ${schoolType.name}`);
                }
                
                // Try to find and click the toggle
                try {
                    const clicked = await page.evaluate((typeName) => {
                        // Find text node with school type name
                        const walker = document.createTreeWalker(
                            document.body,
                            NodeFilter.SHOW_TEXT,
                            null
                        );
                        
                        let node;
                        while (node = walker.nextNode()) {
                            if (node.textContent.trim() === typeName) {
                                let current = node.parentElement;
                                
                                // Check previous sibling for checkbox
                                if (current.previousElementSibling) {
                                    const input = current.previousElementSibling.querySelector('input[type="checkbox"]') ||
                                                 (current.previousElementSibling.tagName === 'INPUT' ? current.previousElementSibling : null);
                                    if (input) {
                                        input.click();
                                        return true;
                                    }
                                }
                                
                                // Check in parent's previous sibling
                                const parent = current.parentElement;
                                if (parent && parent.previousElementSibling) {
                                    const input = parent.previousElementSibling.querySelector('input[type="checkbox"]');
                                    if (input) {
                                        input.click();
                                        return true;
                                    }
                                }
                                
                                // Check parent for checkbox
                                if (current.parentElement) {
                                    const input = current.parentElement.querySelector('input[type="checkbox"]');
                                    if (input) {
                                        input.click();
                                        return true;
                                    }
                                }
                            }
                        }
                        
                        // Fallback: Find checkboxes and match by text
                        const checkboxes = Array.from(document.querySelectorAll('input[type="checkbox"]'));
                        for (const checkbox of checkboxes) {
                            const next = checkbox.nextElementSibling;
                            if (next && next.textContent.includes(typeName)) {
                                checkbox.click();
                                return true;
                            }
                            
                            const parent = checkbox.parentElement;
                            if (parent && parent.textContent.includes(typeName) && parent.textContent.length < 100) {
                                checkbox.click();
                                return true;
                            }
                        }
                        
                        return false;
                    }, schoolType.name);
                    
                    if (clicked) {
                        console.log(`   ✅ Successfully toggled "${schoolType.name}"!`);
                        await this.delay(400);
                    } else {
                        console.log(`   ⚠️  Could not find "${schoolType.name}" toggle`);
                    }
                } catch (e) {
                    console.log(`   ⚠️  Error toggling ${schoolType.name}: ${e.message}`);
                }
            }

            // Step 3: Click "Suchen" (Search) button
            console.log('   🔍 Clicking "Suchen" button...');
            
            let searchClicked = false;
            
            // Try finding button by text content
            try {
                searchClicked = await page.evaluate(() => {
                    const buttons = Array.from(document.querySelectorAll('button, input[type="submit"]'));
                    const suchenButton = buttons.find(b => b.textContent.trim().includes('Suchen') || b.value === 'Suchen');
                    if (suchenButton) {
                        suchenButton.click();
                        return true;
                    }
                    return false;
                });
                
                if (searchClicked) {
                    console.log('   ✅ Clicked "Suchen" button');
                    return true;
                }
            } catch (e) {
                console.log('   ⚠️  Error clicking search button:', e.message);
            }
            
            if (!searchClicked) {
                console.log('   ⚠️  Could not find "Suchen" button');
            }

        } catch (error) {
            console.log('⚠️  Error configuring filters:', error.message);
        }

        return false;
    }

    /**
     * Scrape all schools from the page
     */
    async scrapeSchools(page) {
        console.log('📋 Looking for school items...');

        // Try multiple strategies to find schools
        const strategies = [
            () => this.scrapeFromList(page),
            () => this.scrapeFromMap(page)
        ];

        for (const strategy of strategies) {
            try {
                await strategy();
                if (this.schools.length > 0) {
                    console.log(`✅ Strategy successful - found ${this.schools.length} schools`);
                    return;
                }
            } catch (error) {
                console.log(`⚠️  Strategy failed: ${error.message}`);
                continue;
            }
        }

        if (this.schools.length === 0) {
            console.log('❌ No schools found with any strategy');
        }
    }

    /**
     * Strategy 1: Scrape from list view (RIGHT SIDE LIST - PRIORITIZED)
     */
    async scrapeFromList(page) {
        console.log('📝 Trying right-side list view strategy...');

        // Load existing raw data to detect resume point
        const alreadyScraped = await this.loadExistingRawData();
        
        if (alreadyScraped.size > 0) {
            console.log(`🔄 Resume mode: ${alreadyScraped.size} schools already scraped`);
            console.log(`   Will skip duplicates and continue from where we stopped\n`);
        }

        // Wait for the results to fully load
        await this.delay(2000);

        // Find the list container on the right side - try multiple approaches
        let schoolItems = [];
        
        try {
            // Strategy: Look for the section with "Öffentliche Schulen" header and get items below it
            schoolItems = await page.evaluate(() => {
                // Find all clickable elements that look like school list items
                // These are the gray boxes on the right side
                const allElements = Array.from(document.querySelectorAll('*'));
                
                // Look for elements that contain school names (they have specific text patterns)
                const potentialItems = allElements.filter(el => {
                    const text = el.textContent.trim();
                    // School items typically have "Hauptstelle" or "Außenstelle" and city names
                    return (text.includes('Hauptstelle') || text.includes('Außenstelle')) &&
                           text.length > 20 && text.length < 200 && // Reasonable length
                           el.children.length === 0; // Leaf nodes, not containers
                });
                
                // Return their xpath or a way to identify them
                return potentialItems.map((el, idx) => ({
                    text: el.textContent.trim(),
                    index: idx,
                    tagName: el.tagName,
                    className: el.className
                }));
            });
            
            console.log(`📊 Found ${schoolItems.length} potential school items in right-side list`);
            
        } catch (e) {
            console.log(`⚠️  Error finding list items: ${e.message}`);
            throw new Error('No list items found');
        }

        if (schoolItems.length === 0) {
            throw new Error('No list items found');
        }

        // Limit to maxSchools if specified
        const itemsToProcess = this.config.maxSchools ? 
            schoolItems.slice(0, this.config.maxSchools) : 
            schoolItems;
            
        // Filter out already scraped schools
        const itemsToScrape = itemsToProcess.filter(item => !alreadyScraped.has(item.text));
        
        if (itemsToScrape.length < itemsToProcess.length) {
            const skipped = itemsToProcess.length - itemsToScrape.length;
            console.log(`⏭️  Skipping ${skipped} already-scraped schools`);
            console.log(`🎯 Resuming: Processing ${itemsToScrape.length} new schools from position ${skipped + 1}...\n`);
        } else {
            console.log(`🎯 Processing ${itemsToScrape.length} schools from the list...`);
        }

        // Process each school by clicking on its text
        for (let i = 0; i < itemsToScrape.length; i++) {
            try {
                const school = itemsToScrape[i];
                const actualPosition = itemsToProcess.indexOf(school) + 1;
                console.log(`\n🏫 Processing school ${actualPosition}/${itemsToProcess.length}: ${school.text.substring(0, 50)}...`);
                
                // Click the school item by finding it with its text
                const clicked = await page.evaluate((schoolText) => {
                    const allElements = Array.from(document.querySelectorAll('*'));
                    const element = allElements.find(el => 
                        el.textContent.trim() === schoolText &&
                        el.children.length === 0
                    );
                    
                    if (element) {
                        element.click();
                        return true;
                    }
                    return false;
                }, school.text);
                
                if (!clicked) {
                    console.log(`   ⚠️  Could not click on school item`);
                    continue;
                }
                
                // Wait for detail view to load
                await this.delay(750);
                
                // Extract school data
                const schoolData = await this.extractSchoolData(page);
                
                if (schoolData) {
                    schoolData.index = i + 1;
                    schoolData.scrapedAt = new Date().toISOString();
                    schoolData.listPosition = i + 1; // Track position in list for consistency
                    this.schools.push(schoolData);
                    
                    // IMMEDIATELY save raw data to prevent data loss
                    await this.saveRawDataIncremental(schoolData);
                    
                    console.log(`   ✓ ${schoolData.name || 'School extracted'} (raw data saved)`);
                } else {
                    console.log(`   ⚠️  No data extracted`);
                }
                
                // Close the detail view
                await this.closePopup(page);
                
                // Wait between schools
                await this.delay(this.config.waitBetweenClicks);
                
            } catch (error) {
                console.log(`   ❌ Error: ${error.message}`);
                this.errors.push({ index: i, error: error.message });
            }
        }
    }

    /**
     * Strategy 2: Scrape from map markers
     */
    async scrapeFromMap(page) {
        console.log('🗺️  Trying map marker strategy...');

        const markerSelectors = [
            '.leaflet-marker-icon',
            '.leaflet-marker',
            '.marker',
            '[class*="marker"]'
        ];

        let markers = null;

        for (const selector of markerSelectors) {
            try {
                await page.waitForSelector(selector, { timeout: 3000 });
                markers = await page.$$(selector);
                if (markers.length > 0) {
                    console.log(`📍 Found ${markers.length} map markers`);
                    break;
                }
            } catch (e) {
                continue;
            }
        }

        if (!markers || markers.length === 0) {
            throw new Error('No map markers found');
        }

        const markersToProcess = markers.slice(0, this.config.maxSchools || markers.length);

        for (let i = 0; i < markersToProcess.length; i++) {
            try {
                console.log(`\n📍 Processing marker ${i + 1}/${markersToProcess.length}...`);
                
                await this.clickAndExtract(page, markersToProcess[i], i);
                
                await this.delay(this.config.waitBetweenClicks);
                
            } catch (error) {
                console.log(`   ❌ Error: ${error.message}`);
                this.errors.push({ index: i, error: error.message });
            }
        }
    }

    /**
     * Extract school data from detail view (helper method)
     * Now uses parallel processing if enabled
     */
    async extractSchoolData(page) {
        // Get raw text from the detail view
        const rawData = await page.evaluate(() => {
            const detailSelectors = [
                '.detail',
                '.popup',
                '.info-window',
                '.leaflet-popup-content',
                '.school-detail',
                '[class*="detail"]',
                '[class*="popup"]'
            ];

            let detail = null;
            for (const selector of detailSelectors) {
                detail = document.querySelector(selector);
                if (detail) break;
            }

            if (!detail) return null;

            return {
                rawText: detail.textContent.trim(),
                rawHtml: detail.innerHTML
            };
        });

        if (!rawData || !rawData.rawText) {
            return null;
        }

        // If parallel AI is enabled, just queue the data and return immediately
        if (this.config.parallelAI && this.config.useAI && this.openai) {
            console.log('   📦 Queuing for parallel AI processing...');
            
            // Add to queue for background processing
            const queuedItem = {
                rawText: rawData.rawText,
                rawHtml: rawData.rawHtml,
                status: 'queued',
                queuedAt: new Date().toISOString()
            };
            
            this.rawDataQueue.push(queuedItem);
            
            // Start AI worker if not already running
            if (!this.aiWorkerActive) {
                this.startAIWorker();
            }
            
            // Return placeholder that will be filled by AI worker
            return {
                rawText: rawData.rawText,
                status: 'ai_pending',
                aiParsed: 'pending'
            };
        }
        
        // If parallel is disabled, use synchronous AI parsing
        if (this.config.useAI && this.openai) {
            console.log('   🤖 Using AI to parse data...');
            try {
                const parsed = await this.parseWithAI(rawData.rawText);
                return {
                    ...parsed,
                    rawText: rawData.rawText,
                    aiParsed: true
                };
            } catch (error) {
                console.log(`   ⚠️  AI parsing failed: ${error.message}, using basic extraction`);
            }
        }

        // Fallback: Basic extraction
        return await page.evaluate(() => {
            const detailSelectors = ['.detail', '.popup', '.leaflet-popup-content'];
            let detail = null;
            for (const selector of detailSelectors) {
                detail = document.querySelector(selector);
                if (detail) break;
            }
            if (!detail) return null;

            const getText = (selectors) => {
                if (!Array.isArray(selectors)) selectors = [selectors];
                for (const selector of selectors) {
                    const elem = detail.querySelector(selector);
                    if (elem) return elem.textContent.trim();
                }
                return null;
            };

            return {
                rawText: detail.textContent,
                aiParsed: false
            };
        });
    }

    /**
     * Start background AI worker for parallel processing
     * Now includes batch email validation (10 at a time)
     */
    startAIWorker() {
        this.aiWorkerActive = true;
        console.log('\n⚡ Starting parallel AI worker...\n');
        
        // Process queue in background
        (async () => {
            const parsedSchools = [];
            let processedCount = 0;
            
            // First pass: Parse all schools individually
            // Keep going until queue is empty AND all schools are processed
            while (true) {
                const item = this.rawDataQueue.shift();
                
                if (!item) {
                    // No items in queue - check if there are pending schools
                    const pendingCount = this.schools.filter(s => s.status === 'ai_pending').length;
                    
                    if (pendingCount === 0) {
                        // All schools processed - exit loop
                        break;
                    }
                    
                    // Wait for more items to be queued
                    await this.delay(500);
                    continue;
                }
                
                try {
                    // AI Parse (First Pass)
                    const parsed = await this.parseWithAI(item.rawText);
                    
                    // Find corresponding school entry and update it
                    const school = this.schools.find(s => s.rawText === item.rawText);
                    if (school) {
                        Object.assign(school, parsed);
                        school.aiParsed = true;
                        school.status = 'ai_parsed';
                        
                        processedCount++;
                        console.log(`   🤖 AI parsed (${processedCount}): ${parsed.name || 'School'}`);
                        
                        // Add to batch for email validation
                        if (this.config.doubleCheckAI) {
                            parsedSchools.push({ school, rawText: item.rawText });
                        }
                    }
                } catch (error) {
                    console.log(`   ❌ AI worker error: ${error.message}`);
                    this.errors.push({ type: 'AI_PARSE_ERROR', error: error.message });
                }
            }
            
            console.log(`\n✅ AI parsing complete: ${processedCount} schools processed\n`);
            
            // Second pass: Batch email validation (10 at a time)
            if (this.config.doubleCheckAI && parsedSchools.length > 0) {
                console.log(`📧 Starting batch email validation (${parsedSchools.length} schools)...\n`);
                
                const batchSize = 10;
                let validatedCount = 0;
                
                for (let i = 0; i < parsedSchools.length; i += batchSize) {
                    const batch = parsedSchools.slice(i, i + batchSize);
                    console.log(`   🔍 Validating emails for batch ${Math.floor(i / batchSize) + 1} (${batch.length} schools)...`);
                    
                    try {
                        const validations = await this.batchValidateEmails(batch);
                        
                        // Apply validations to each school
                        batch.forEach((item, idx) => {
                            const validation = validations[idx];
                            item.school.validation = validation;
                            item.school.aiValidated = true;
                            validatedCount++;
                            
                            // Show validation results in terminal
                            const emailStatus = validation.emailValidation.isValid ? '✅' : '⚠️';
                            console.log(`      ${emailStatus} ${item.school.name || 'School'}: ${validation.emailValidation.status}`);
                            
                            if (validation.correctionsMade) {
                                console.log(`         Corrected: "${validation.corrections[0].oldValue}" → "${validation.corrections[0].newValue}"`);
                            }
                        });
                    } catch (error) {
                        console.log(`   ❌ Batch validation error: ${error.message}`);
                        this.errors.push({ type: 'EMAIL_VALIDATION_ERROR', error: error.message });
                    }
                }
                
                console.log(`\n✅ Email validation complete: ${validatedCount} schools validated\n`);
            }
            
            // Check for any schools that weren't processed
            const unprocessed = this.schools.filter(s => !s.aiParsed || s.aiParsed === 'pending');
            if (unprocessed.length > 0) {
                console.log(`⚠️  Warning: ${unprocessed.length} schools were not processed by AI`);
                this.errors.push({ 
                    type: 'UNPROCESSED_SCHOOLS', 
                    count: unprocessed.length,
                    details: 'Some schools did not get AI parsing - check queue timing'
                });
            }
            
            this.aiWorkerActive = false;
            console.log('⚡ AI worker finished\n');
        })();
    }

    /**
     * Parse raw school data using OpenAI GPT-5 nano (fastest, cheapest GPT-5 model)
     */
    async parseWithAI(rawText) {
        const completion = await this.openai.chat.completions.create({
            model: "gpt-5-nano",
            messages: [
                {
                    role: "system",
                    content: `You are a data extraction expert. Extract structured school information from German school website data. Return ONLY valid JSON with these exact fields: name, address, street, city, postalCode, phone, fax, email, website, schoolType, principal, studentCount. If a field is not found, use null. Be precise and extract complete information.`
                },
                {
                    role: "user",
                    content: `Extract school information from this text:\n\n${rawText}`
                }
            ],
            response_format: { type: "json_object" }
        });

        const parsed = JSON.parse(completion.choices[0].message.content);
        
        return {
            name: parsed.name || null,
            address: parsed.address || `${parsed.street || ''} ${parsed.postalCode || ''} ${parsed.city || ''}`.trim() || null,
            street: parsed.street || null,
            city: parsed.city || null,
            postalCode: parsed.postalCode || null,
            phone: parsed.phone || null,
            fax: parsed.fax || null,
            email: parsed.email || null,
            website: parsed.website || null,
            schoolType: parsed.schoolType || 'Gymnasium',
            principal: parsed.principal || null,
            studentCount: parsed.studentCount || null
        };
    }

    /**
     * Batch validate emails (10 at a time) - MUCH faster than individual validation
     */
    async batchValidateEmails(batch) {
        // Prepare batch data for AI
        const emailData = batch.map((item, idx) => ({
            index: idx,
            schoolName: item.school.name,
            extractedEmail: item.school.email || 'null',
            rawText: item.rawText.substring(0, 500) // First 500 chars should contain email
        }));

        const completion = await this.openai.chat.completions.create({
            model: "gpt-5-nano",
            messages: [
                {
                    role: "system",
                    content: `You are an EMAIL VALIDATION expert. Validate emails for multiple schools in ONE response.

For each school, verify ONLY the email address against the raw text. DO NOT modify any other fields.

Return JSON with array "validations" containing one object per school:
{
  "validations": [
    {
      "index": 0,
      "emailValidation": {
        "isValid": boolean,
        "status": string,
        "correctedEmail": string or null
      }
    },
    ...
  ]
}

For each email: if correct return isValid: true and correctedEmail: null. If incorrect, provide correctedEmail.`
                },
                {
                    role: "user",
                    content: `Validate these ${emailData.length} school emails:

${emailData.map((item, idx) => `
School ${idx + 1}: ${item.schoolName}
EXTRACTED EMAIL: ${item.extractedEmail}
RAW TEXT: ${item.rawText}
---`).join('\n')}

Return validation results for ALL ${emailData.length} schools in the "validations" array.`
                }
            ],
            response_format: { type: "json_object" }
        });

        const result = JSON.parse(completion.choices[0].message.content);
        
        // Process each validation result
        return batch.map((item, idx) => {
            const validation = result.validations && result.validations[idx] ? result.validations[idx] : { emailValidation: { isValid: true, status: 'No validation data' } };
            
            // Apply email correction if found
            if (validation.emailValidation && validation.emailValidation.correctedEmail) {
                item.school.email = validation.emailValidation.correctedEmail;
            }
            
            return {
                correctionsMade: validation.emailValidation && validation.emailValidation.correctedEmail ? 1 : 0,
                corrections: validation.emailValidation && validation.emailValidation.correctedEmail ? 
                    [{ field: 'email', issue: 'Email corrected', oldValue: item.school.email, newValue: validation.emailValidation.correctedEmail }] : [],
                emailValidation: validation.emailValidation || { isValid: true, status: 'No email found' },
                timestamp: new Date().toISOString()
            };
        });
    }

    /**
     * Click an element and extract school data
     */
    async clickAndExtract(page, element, index) {
        // Click the element
        await element.click();
        await this.delay(1500);

        // Extract data from detail view/popup
        const schoolData = await page.evaluate(() => {
            // Possible selectors for detail container
            const detailSelectors = [
                '.detail',
                '.popup',
                '.info-window',
                '.leaflet-popup-content',
                '.school-detail',
                '[class*="detail"]',
                '[class*="popup"]'
            ];

            let detail = null;
            for (const selector of detailSelectors) {
                detail = document.querySelector(selector);
                if (detail) break;
            }

            if (!detail) return null;

            // Helper functions
            const getText = (selectors) => {
                if (!Array.isArray(selectors)) selectors = [selectors];
                for (const selector of selectors) {
                    const elem = detail.querySelector(selector);
                    if (elem) return elem.textContent.trim();
                }
                return null;
            };

            const getAttr = (selectors, attr) => {
                if (!Array.isArray(selectors)) selectors = [selectors];
                for (const selector of selectors) {
                    const elem = detail.querySelector(selector);
                    if (elem) return elem.getAttribute(attr);
                }
                return null;
            };

            // Extract all possible data
            return {
                name: getText([
                    'h1', 'h2', 'h3',
                    '.name', '.school-name', '.title',
                    '[class*="name"]', '[class*="title"]'
                ]),
                address: getText([
                    '.address', '.street',
                    '[class*="address"]', '[class*="street"]'
                ]),
                city: getText([
                    '.city', '.ort',
                    '[class*="city"]', '[class*="ort"]'
                ]),
                postalCode: getText([
                    '.postal', '.plz', '.zip',
                    '[class*="postal"]', '[class*="plz"]'
                ]),
                phone: getText([
                    'a[href^="tel:"]', '.phone', '.telefon',
                    '[class*="phone"]', '[class*="telefon"]'
                ]),
                fax: getText([
                    '.fax', '[class*="fax"]'
                ]),
                email: getText([
                    'a[href^="mailto:"]', '.email', '.mail',
                    '[class*="email"]', '[class*="mail"]'
                ]),
                website: getAttr([
                    'a[href^="http"]', '.website', '.www',
                    '[class*="website"]', '[class*="www"]'
                ], 'href'),
                schoolType: getText([
                    '.type', '.schulart', '.school-type',
                    '[class*="type"]', '[class*="schulart"]'
                ]),
                principal: getText([
                    '.principal', '.direktor', '.schulleitung',
                    '[class*="principal"]', '[class*="direktor"]', '[class*="schulleitung"]'
                ]),
                rawText: detail.textContent,
                rawHtml: detail.innerHTML
            };
        });

        if (schoolData) {
            schoolData.index = index + 1;
            schoolData.scrapedAt = new Date().toISOString();
            this.schools.push(schoolData);
            console.log(`   ✓ ${schoolData.name || 'School extracted'}`);
        } else {
            console.log(`   ⚠️  No detail container found`);
        }

        // Try to close the popup
        await this.closePopup(page);
    }

    /**
     * Close popup/detail view
     */
    async closePopup(page) {
        const closeSelectors = [
            '.close',
            '.close-button',
            'button[class*="close"]',
            '.leaflet-popup-close-button'
        ];

        for (const selector of closeSelectors) {
            try {
                await page.click(selector, { timeout: 1000 });
                await this.delay(500);
                return;
            } catch (e) {
                continue;
            }
        }
    }

    /**
     * Save results to files (with append mode support)
     */
    async saveResults() {
        console.log('\n💾 Saving results...');
        
        // Wait for AI worker to finish if it's still processing
        if (this.aiWorkerActive) {
            console.log('⏳ Waiting for AI worker to finish processing...');
            while (this.aiWorkerActive) {
                await this.delay(500);
            }
        }
        
        // Load existing data if in append mode
        let existingSchools = [];
        if (this.config.appendMode) {
            try {
                const jsonPath = path.join(this.config.outputDir, 'schools.json');
                const existingData = await fs.readFile(jsonPath, 'utf8');
                existingSchools = JSON.parse(existingData);
                console.log(`📂 Loaded ${existingSchools.length} existing schools from previous runs`);
            } catch (e) {
                console.log('📄 No existing data found - starting fresh');
            }
        }
        
        // Merge new schools with existing ones (remove duplicates by name)
        let allSchools = [...existingSchools, ...this.schools];
        
        // Remove duplicates, keeping the newest version
        const uniqueSchools = [];
        const seenNamesForMerge = new Set();
        
        // Process in reverse so newer entries take precedence
        for (let i = allSchools.length - 1; i >= 0; i--) {
            const school = allSchools[i];
            if (school.name && !seenNamesForMerge.has(school.name)) {
                uniqueSchools.unshift(school);
                seenNamesForMerge.add(school.name);
            }
        }
        
        // Update schools array to the merged unique set
        this.schools = uniqueSchools;
        
        if (this.config.appendMode && existingSchools.length > 0) {
            console.log(`✅ Merged data: ${existingSchools.length} existing + ${this.schools.length - existingSchools.length} new = ${this.schools.length} total`);
        }
        
        // Verification: Check for duplicates and order consistency
        console.log('\n🔍 Verifying data integrity...');
        
        // Check for duplicate schools (by name)
        const seenNames = new Set();
        const duplicates = [];
        this.schools.forEach((school, idx) => {
            if (school.name) {
                if (seenNames.has(school.name)) {
                    duplicates.push({ position: idx + 1, name: school.name });
                }
                seenNames.add(school.name);
            }
        });
        
        if (duplicates.length > 0) {
            console.log(`   ⚠️  Found ${duplicates.length} duplicate entries:`);
            duplicates.forEach(dup => {
                console.log(`      - Position ${dup.position}: ${dup.name}`);
            });
        } else {
            console.log(`   ✅ No duplicates found - all ${this.schools.length} schools are unique`);
        }
        
        // Check order consistency (listPosition should match array index)
        const orderIssues = [];
        this.schools.forEach((school, idx) => {
            if (school.listPosition && school.listPosition !== idx + 1) {
                orderIssues.push({
                    expected: idx + 1,
                    actual: school.listPosition,
                    name: school.name
                });
            }
        });
        
        if (orderIssues.length > 0) {
            console.log(`   ⚠️  Found ${orderIssues.length} order inconsistencies:`);
            orderIssues.forEach(issue => {
                console.log(`      - Expected position ${issue.expected}, got ${issue.actual} for ${issue.name}`);
            });
        } else {
            console.log(`   ✅ Order verified - all schools in correct sequence (1-${this.schools.length})`);
        }
        
        // Check for gaps in sequence
        const positions = this.schools.map(s => s.listPosition).filter(p => p !== undefined);
        if (positions.length > 0) {
            const expectedSequence = Array.from({length: positions.length}, (_, i) => i + 1);
            const missingPositions = expectedSequence.filter(pos => !positions.includes(pos));
            
            if (missingPositions.length > 0) {
                console.log(`   ⚠️  Missing positions in sequence: ${missingPositions.join(', ')}`);
            } else {
                console.log(`   ✅ No gaps in sequence - continuous from 1 to ${positions.length}`);
            }
        }
        
        // AI Validation Summary (if double-check was enabled)
        if (this.config.doubleCheckAI) {
            console.log('\n📊 AI Validation Summary:');
            console.log('='.repeat(70));
            
            let totalCorrections = 0;
            let emailIssues = 0;
            let emailsValid = 0;
            const correctionsByField = {};
            
            this.schools.forEach((school, idx) => {
                if (school.validation) {
                    const val = school.validation;
                    
                    if (val.correctionsMade > 0) {
                        totalCorrections += val.correctionsMade;
                        console.log(`\n${idx + 1}. ${school.name || 'School ' + (idx + 1)}`);
                        console.log(`   🔍 Corrections made: ${val.correctionsMade}`);
                        
                        val.corrections.forEach(corr => {
                            console.log(`      - ${corr.field}: ${corr.issue}`);
                            console.log(`        Old: "${corr.oldValue}"`);
                            console.log(`        New: "${corr.newValue}"`);
                            
                            correctionsByField[corr.field] = (correctionsByField[corr.field] || 0) + 1;
                        });
                    }
                    
                    if (val.emailValidation) {
                        const email = val.emailValidation;
                        const status = email.isValid ? '✅' : '⚠️';
                        
                        if (!email.isValid) {
                            emailIssues++;
                            if (!val.correctionsMade) {
                                console.log(`\n${idx + 1}. ${school.name || 'School ' + (idx + 1)}`);
                            }
                            console.log(`   ${status} Email: ${email.status}`);
                            if (email.correctedEmail) {
                                console.log(`      Corrected to: ${email.correctedEmail}`);
                            }
                        } else {
                            emailsValid++;
                        }
                    }
                }
            });
            
            console.log('\n' + '='.repeat(70));
            console.log('📈 Validation Statistics:');
            console.log(`   Total schools validated: ${this.schools.filter(s => s.aiValidated).length}`);
            console.log(`   Total corrections made: ${totalCorrections}`);
            console.log(`   Email validation:`);
            console.log(`      ✅ Valid: ${emailsValid}`);
            console.log(`      ⚠️  Issues found: ${emailIssues}`);
            
            if (Object.keys(correctionsByField).length > 0) {
                console.log(`\n   Corrections by field:`);
                Object.entries(correctionsByField).forEach(([field, count]) => {
                    console.log(`      - ${field}: ${count} correction(s)`);
                });
            }
            console.log('='.repeat(70));
        }

        // Create output directory
        await fs.mkdir(this.config.outputDir, { recursive: true });

        // Save JSON
        const jsonPath = path.join(this.config.outputDir, 'schools.json');
        await fs.writeFile(
            jsonPath,
            JSON.stringify(this.schools, null, 2),
            'utf8'
        );
        console.log(`\n   ✓ Saved JSON: ${jsonPath}`);

        // Save CSV
        if (this.schools.length > 0) {
            const csvPath = path.join(this.config.outputDir, 'schools.csv');
            const csv = this.convertToCSV(this.schools);
            await fs.writeFile(csvPath, csv, 'utf8');
            console.log(`   ✓ Saved CSV: ${csvPath}`);
        }
        
        // Save verification report
        const verificationReport = {
            totalSchools: this.schools.length,
            uniqueSchools: seenNames.size,
            duplicates: duplicates.length > 0 ? duplicates : null,
            orderIssues: orderIssues.length > 0 ? orderIssues : null,
            verificationPassed: duplicates.length === 0 && orderIssues.length === 0,
            timestamp: new Date().toISOString()
        };
        
        const verificationPath = path.join(this.config.outputDir, 'verification.json');
        await fs.writeFile(
            verificationPath,
            JSON.stringify(verificationReport, null, 2),
            'utf8'
        );
        console.log(`   ✓ Saved verification report: ${verificationPath}`);

        // Save errors log
        if (this.errors.length > 0) {
            const errorsPath = path.join(this.config.outputDir, 'errors.json');
            await fs.writeFile(
                errorsPath,
                JSON.stringify(this.errors, null, 2),
                'utf8'
            );
            console.log(`   ⚠️  Saved error log: ${errorsPath}`);
        }

        return {
            jsonPath,
            csvPath: this.schools.length > 0 ? path.join(this.config.outputDir, 'schools.csv') : null,
            errorsPath: this.errors.length > 0 ? path.join(this.config.outputDir, 'errors.json') : null,
            verificationPath,
            verification: verificationReport
        };
    }

    /**
     * Convert schools data to CSV
     */
    convertToCSV(data) {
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

    /**
     * Save raw data incrementally to prevent data loss
     * Saves immediately after scraping, before AI processing
     */
    async saveRawDataIncremental(schoolData) {
        try {
            // Create output directory
            await fs.mkdir(this.config.outputDir, { recursive: true });
            
            // Save to raw data file (append mode)
            const rawDataPath = path.join(this.config.outputDir, 'raw-data.jsonl');
            
            // Append as JSONL (one JSON object per line)
            const jsonLine = JSON.stringify(schoolData) + '\n';
            await fs.appendFile(rawDataPath, jsonLine, 'utf8');
        } catch (error) {
            console.log(`   ⚠️  Failed to save raw data: ${error.message}`);
        }
    }

    /**
     * Load existing raw data to detect already-scraped schools
     * Returns a Set of school list item texts that have been scraped
     */
    async loadExistingRawData() {
        const scrapedSchools = new Set();
        
        try {
            const rawDataPath = path.join(this.config.outputDir, 'raw-data.jsonl');
            const data = await fs.readFile(rawDataPath, 'utf8');
            
            // Parse JSONL (one JSON per line)
            const lines = data.split('\n').filter(line => line.trim());
            
            lines.forEach(line => {
                try {
                    const school = JSON.parse(line);
                    // Extract school identifier from raw text
                    // Raw text starts with: "School Name + Location (Hauptstelle/Außenstelle)"
                    // This matches the list item text exactly
                    if (school.rawText) {
                        const match = school.rawText.match(/^([^]+?)(Hauptstelle|Außenstelle)/);
                        if (match) {
                            const identifier = match[0];
                            scrapedSchools.add(identifier);
                        }
                    }
                } catch (e) {
                    // Skip invalid lines
                }
            });
        } catch (e) {
            // No existing data - return empty set
        }
        
        return scrapedSchools;
    }

    /**
     * Delay helper
     */
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

/**
 * Interactive prompt for school type selection
 */
async function promptSchoolTypes() {
    const readline = require('readline').createInterface({
        input: process.stdin,
        output: process.stdout
    });

    const question = (query) => new Promise((resolve) => readline.question(query, resolve));

    console.log('\n🏫 Select School Types to Scrape:');
    console.log('='.repeat(70));
    
    const gymnasien = await question('Include Gymnasien? (y/n) [y]: ');
    const realschulen = await question('Include Realschulen? (y/n) [n]: ');
    const gemeinschaftsschulen = await question('Include Gemeinschaftsschulen? (y/n) [n]: ');
    const werkrealschulen = await question('Include Werkrealschulen? (y/n) [n]: ');
    
    console.log('');
    const maxSchools = await question('Max schools to scrape (press Enter for ALL): ');
    
    readline.close();

    const selectedTypes = {
        gymnasien: !gymnasien || gymnasien.toLowerCase() === 'y',
        realschulen: realschulen.toLowerCase() === 'y',
        gemeinschaftsschulen: gemeinschaftsschulen.toLowerCase() === 'y',
        werkrealschulen: werkrealschulen.toLowerCase() === 'y'
    };

    console.log('\n✅ Configuration:');
    console.log('   School Types:');
    console.log(`      ${selectedTypes.gymnasien ? '✅' : '⏹️'} Gymnasien`);
    console.log(`      ${selectedTypes.realschulen ? '✅' : '⏹️'} Realschulen`);
    console.log(`      ${selectedTypes.gemeinschaftsschulen ? '✅' : '⏹️'} Gemeinschaftsschulen`);
    console.log(`      ${selectedTypes.werkrealschulen ? '✅' : '⏹️'} Werkrealschulen`);
    console.log(`   Max Schools: ${maxSchools || 'ALL'}\n`);

    return {
        schoolTypes: selectedTypes,
        maxSchools: maxSchools ? parseInt(maxSchools) : null
    };
}

/**
 * Run scraper (when called directly)
 */
async function main() {
    console.log('='.repeat(70));
    console.log('  Baden-Württemberg School Finder Scraper');
    console.log('='.repeat(70));

    // Interactive prompt for school type selection
    const userConfig = await promptSchoolTypes();

    const scraper = new BWSchoolScraper({
        maxSchools: userConfig.maxSchools,
        schoolTypes: userConfig.schoolTypes,
        headless: false,     // Set to true to run in background (can be minimized, doesn't need to be focused)
        outputDir: './output',
        appendMode: true     // Append to existing data instead of overwriting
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

// Export for use as a module (e.g., in n8n)
module.exports = { BWSchoolScraper };
