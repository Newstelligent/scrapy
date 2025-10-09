/**
 * Resume AI Processing for Unvalidated Schools
 * Run this after scraping to process any schools that were missed by the AI worker
 */

require('dotenv').config();

const fs = require('fs').promises;
const path = require('path');
const OpenAI = require('openai');

async function resumeAIProcessing() {
    console.log('='.repeat(70));
    console.log('  Resume AI Processing for Unvalidated Schools');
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
    
    // Find schools needing AI processing
    const needsAI = schools.filter(s => !s.aiValidated && (!s.aiParsed || s.aiParsed === 'pending'));
    
    if (needsAI.length === 0) {
        console.log('\n✅ All schools are already AI-validated!');
        console.log('Nothing to process.');
        process.exit(0);
    }
    
    console.log(`\n🔄 Found ${needsAI.length} schools needing AI processing`);
    console.log(`   First unprocessed: School #${schools.indexOf(needsAI[0]) + 1}`);
    console.log(`   Resuming from that position...\n`);
    
    // Initialize OpenAI
    const openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY
    });
    
    // Process each unvalidated school
    let processedCount = 0;
    let validatedCount = 0;
    
    // Batch processing for efficiency
    const batchSize = 10;
    
    for (let i = 0; i < needsAI.length; i++) {
        const school = needsAI[i];
        
        // AI Parse if not already done
        if (!school.aiParsed || school.aiParsed === 'pending') {
            try {
                console.log(`🤖 AI parsing school ${i + 1}/${needsAI.length}: ${school.rawText?.substring(0, 50) || 'No raw text'}...`);
                
                const completion = await openai.chat.completions.create({
                    model: "gpt-5-nano",
                    messages: [
                        {
                            role: "system",
                            content: `Extract structured school information from German school website data. Return ONLY valid JSON with these exact fields: name, address, street, city, postalCode, phone, fax, email, website, schoolType, principal, studentCount.`
                        },
                        {
                            role: "user",
                            content: `Extract school information:\n\n${school.rawText}`
                        }
                    ],
                    response_format: { type: "json_object" }
                });
                
                const parsed = JSON.parse(completion.choices[0].message.content);
                Object.assign(school, parsed);
                school.aiParsed = true;
                school.status = 'ai_parsed';
                processedCount++;
                
                console.log(`   ✅ Parsed: ${parsed.name || 'School'}`);
            } catch (error) {
                console.log(`   ❌ Parse error: ${error.message}`);
            }
        }
    }
    
    // Batch email validation
    if (needsAI.length > 0) {
        console.log(`\n📧 Starting batch email validation (${needsAI.length} schools)...\n`);
        
        for (let i = 0; i < needsAI.length; i += batchSize) {
            const batch = needsAI.slice(i, i + batchSize);
            console.log(`   🔍 Validating emails for batch ${Math.floor(i / batchSize) + 1} (${batch.length} schools)...`);
            
            try {
                // Prepare batch
                const emailData = batch.map((school, idx) => ({
                    index: idx,
                    schoolName: school.name,
                    extractedEmail: school.email || 'null',
                    rawText: (school.rawText || '').substring(0, 500)
                }));
                
                const completion = await openai.chat.completions.create({
                    model: "gpt-5-nano",
                    messages: [
                        {
                            role: "system",
                            content: `You are an EMAIL VALIDATION expert. Validate emails for multiple schools. Return JSON with "validations" array.`
                        },
                        {
                            role: "user",
                            content: `Validate these ${emailData.length} school emails:\n\n${emailData.map((item, idx) => `School ${idx + 1}: ${item.schoolName}\nEXTRACTED EMAIL: ${item.extractedEmail}\nRAW TEXT: ${item.rawText}\n---`).join('\n')}`
                        }
                    ],
                    response_format: { type: "json_object" }
                });
                
                const result = JSON.parse(completion.choices[0].message.content);
                
                // Apply validations
                batch.forEach((school, idx) => {
                    const validation = result.validations && result.validations[idx] ? result.validations[idx] : { emailValidation: { isValid: true, status: 'No validation' } };
                    
                    if (validation.emailValidation && validation.emailValidation.correctedEmail) {
                        school.email = validation.emailValidation.correctedEmail;
                    }
                    
                    school.validation = {
                        correctionsMade: validation.emailValidation && validation.emailValidation.correctedEmail ? 1 : 0,
                        emailValidation: validation.emailValidation,
                        timestamp: new Date().toISOString()
                    };
                    school.aiValidated = true;
                    validatedCount++;
                    
                    const emailStatus = validation.emailValidation.isValid ? '✅' : '⚠️';
                    console.log(`      ${emailStatus} ${school.name || 'School'}: ${validation.emailValidation.status || 'Validated'}`);
                });
            } catch (error) {
                console.log(`   ❌ Batch validation error: ${error.message}`);
            }
        }
    }
    
    // Save updated data
    console.log(`\n💾 Saving updated data...`);
    await fs.writeFile(jsonPath, JSON.stringify(schools, null, 2), 'utf8');
    console.log(`   ✓ Saved ${schools.length} schools (${validatedCount} newly validated)`);
    
    // Show summary
    const nowValidated = schools.filter(s => s.aiValidated).length;
    const totalSchools = schools.length;
    
    console.log('\n' + '='.repeat(70));
    console.log('✅ Resume Processing Complete!');
    console.log('='.repeat(70));
    console.log(`📊 Summary:`);
    console.log(`   Total schools: ${totalSchools}`);
    console.log(`   AI-validated: ${nowValidated} (${((nowValidated/totalSchools)*100).toFixed(1)}%)`);
    console.log(`   Processed in this run: ${processedCount + validatedCount}`);
    console.log('='.repeat(70));
}

// Run
resumeAIProcessing().then(() => {
    console.log('\n✨ Done!');
    process.exit(0);
}).catch(error => {
    console.error('\n❌ Error:', error);
    process.exit(1);
});
