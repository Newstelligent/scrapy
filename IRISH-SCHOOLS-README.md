# 🇮🇪 Irish Government Schools Scraper

Production-ready scraper for Irish schools from https://www.gov.ie/en/schools/

**Special focus on email address extraction** - the scraper uses multiple strategies including AI to ensure accurate email capture.

---

## ⚡ Quick Start

```bash
# 1. Make sure dependencies are installed
npm install

# 2. Set up OpenAI API key (recommended for better email extraction)
# Windows PowerShell:
$env:OPENAI_API_KEY = "sk-your-api-key-here"

# 3. Test with 5 schools
npm run irish-test

# 4. Scrape all schools
npm run irish-all
```

---

## 📊 What Data is Scraped

The scraper extracts comprehensive information for each school:

### 🔑 Key Information (Priority)
- **Email** ⭐ (highest priority - thoroughly verified)
- **Phone Number**
- **Principal's Name**
- **School Name**
- **Roll Number**

### 📍 Location
- Address
- County
- Eircode (postal code)

### 🏫 School Details
- Level (Post Primary, Primary, etc.)
- School Level (Community, Vocational, etc.)
- Funding type
- Ethos (Inter-denominational, etc.)
- Gender (Mixed, Boys, Girls)
- Language of Instruction

### 📈 Additional Info
- Website
- Fax Number
- Day/Boarding status
- DEIS status
- Transition Year availability
- Enrollment numbers (Male/Female)

---

## 🎯 Usage Examples

### Basic Test (5 Schools)
```bash
npm run irish-test
```
- Visible browser window
- Scrapes 5 schools for testing
- Good for verifying everything works

### Full Scrape (All Schools)
```bash
npm run irish-all
```
- Background mode (headless)
- Scrapes ALL schools in the database
- Saves results incrementally

### Custom Configuration

```javascript
const { IrishSchoolScraper } = require('./irish-school-scraper');

const scraper = new IrishSchoolScraper({
    maxSchools: 20,              // Limit number of schools
    schoolLevel: 'POST+PRIMARY', // Filter by level
    headless: false,             // Show browser window
    useAI: true,                 // Enable AI for better email extraction
    waitBetweenPages: 1500       // Slower scraping (be respectful)
});

await scraper.scrape();
await scraper.saveResults();
```

---

## 🤖 AI-Powered Email Extraction

The scraper uses OpenAI GPT-4o-mini to:
1. **Verify** basic extraction results
2. **Find** emails that CSS selectors miss
3. **Validate** email format and accuracy
4. **Extract** from unstructured text

### Why AI is Important for Emails
Government websites often have inconsistent HTML structures. AI can:
- Find emails hidden in plain text
- Distinguish between principal emails and generic school emails
- Handle typos and formatting variations
- Verify extracted emails against page content

### Cost Estimate
- Model: GPT-4o-mini (very cheap)
- Cost per school: ~$0.0002 (0.02 cents)
- 100 schools: ~$0.02 (2 cents)
- 802 post-primary schools: ~$0.16 (16 cents)

---

## 📁 Output Files

After scraping, check the `output/` directory:

### `irish-schools.json`
Complete school data in JSON format:
```json
{
  "index": 1,
  "name": "ARDEE COMMUNITY SCHOOL",
  "rollNumber": "91441T",
  "email": "maryjackson@ardeecs.ie",
  "phoneNumber": "0416853557",
  "principalName": "MS. MARY JACKSON",
  "address": "ARDEE CO LOUTH",
  "county": "Louth",
  "eircode": "A92P838",
  "level": "Post Primary",
  "schoolLevel": "Community",
  "website": "http://www.ardeecommunityschool.ie",
  "scrapedAt": "2025-10-23T02:50:00.000Z",
  "sourceUrl": "https://www.gov.ie/en/publication/..."
}
```

### `irish-schools.csv`
Excel-friendly format with all fields:
```
index,name,rollNumber,email,phoneNumber,...
1,"ARDEE COMMUNITY SCHOOL","91441T","maryjackson@ardeecs.ie",...
```

### `irish-raw-data.jsonl`
Incremental save file (one JSON per line) - protects against data loss

### `irish-errors.json`
Error log if any schools fail to scrape

---

## 📊 Email Statistics

After scraping, the scraper provides detailed email statistics:

```
📊 Email Statistics:
   ✅ Schools with email: 750
   ⚠️  Schools without email: 52

   Schools missing emails:
      - School Name 1 (12345A)
      - School Name 2 (67890B)
      ...
```

This helps you identify which schools need manual follow-up.

---

## 🔧 Configuration Options

```javascript
{
    // Target URL (default: Post Primary schools)
    url: 'https://www.gov.ie/en/schools/?roll_number=&school_level=POST+PRIMARY',
    
    // Limit schools (null = all)
    maxSchools: null,
    
    // Filter by school level
    schoolLevel: 'POST+PRIMARY',  // 'PRIMARY', 'POST+PRIMARY', or null
    
    // Run in background
    headless: true,
    
    // Request timeout
    timeout: 30000,
    
    // Delay between schools (be respectful)
    waitBetweenPages: 1000,
    
    // Output directory
    outputDir: './output',
    
    // Enable AI parsing (recommended)
    useAI: true,
    
    // OpenAI API key
    openaiApiKey: process.env.OPENAI_API_KEY
}
```

---

## 🔍 How It Works

### 1. Search Results Page
- Navigates to gov.ie schools directory
- Extracts all school links from search results
- Total: ~802 Post Primary schools

### 2. Individual School Pages
For each school:
- Opens the school's detail page
- Extracts all available information
- **Special focus on email field**
- Uses AI to verify and enhance data

### 3. Data Validation
- AI verifies extracted emails
- Checks format and validity
- Saves results incrementally (protects against crashes)

### 4. Output Generation
- JSON file (structured data)
- CSV file (Excel-compatible)
- Statistics report (email coverage)

---

## 🚀 Advanced Usage

### Scrape Only Primary Schools
```javascript
const scraper = new IrishSchoolScraper({
    schoolLevel: 'PRIMARY',
    url: 'https://www.gov.ie/en/schools/?school_level=PRIMARY'
});
```

### Scrape All School Levels
```javascript
const scraper = new IrishSchoolScraper({
    schoolLevel: null,
    url: 'https://www.gov.ie/en/schools/'
});
```

### Without AI (Faster but Less Accurate)
```javascript
const scraper = new IrishSchoolScraper({
    useAI: false  // Uses only CSS selectors
});
```

---

## 🐛 Troubleshooting

### No Schools Found
- Check your internet connection
- Verify the website is accessible
- Try with `headless: false` to see what's happening

### Missing Emails
- Enable AI parsing: `useAI: true`
- Set OpenAI API key: `OPENAI_API_KEY`
- Some schools may genuinely not have public emails

### Timeout Errors
- Increase timeout: `timeout: 60000`
- Slow down scraping: `waitBetweenPages: 2000`

### "No API Key" Warning
```bash
# Windows PowerShell
$env:OPENAI_API_KEY = "sk-your-key-here"

# Or use .env file
echo OPENAI_API_KEY=sk-your-key-here > .env
```

---

## 📊 Expected Results

### Post Primary Schools
- Total schools: ~802
- Expected email coverage: 85-95% (with AI)
- Without AI: 70-80%

### Data Quality
- **With AI**: High accuracy, thorough email extraction
- **Without AI**: Good accuracy, may miss some emails

---

## 🔒 Data Privacy

- This scraper only collects **publicly available** information
- All data is sourced from official government websites
- Email addresses are publicly listed contact information
- Use responsibly and comply with data protection regulations

---

## ⚡ Performance

- Speed: ~2-3 seconds per school
- Memory: Low (incremental saving)
- Network: Respectful delays between requests
- Crash-safe: Saves data incrementally

---

## 🎓 Integration

### n8n Workflow
```json
{
  "nodes": [
    {
      "name": "Execute Irish Scraper",
      "type": "Execute Command",
      "command": "npm run irish-all"
    },
    {
      "name": "Read Results",
      "type": "Read Binary File",
      "filePath": "./output/irish-schools.json"
    }
  ]
}
```

### Database Import
```javascript
// Import to MongoDB
const schools = require('./output/irish-schools.json');
await db.collection('irish_schools').insertMany(schools);

// Import to PostgreSQL
const csv = fs.readFileSync('./output/irish-schools.csv', 'utf8');
// Use COPY or bulk insert
```

---

## 📞 Support

For issues or questions:
1. Check `irish-errors.json` for error details
2. Run with `headless: false` to debug visually
3. Verify your OpenAI API key is set correctly
4. Check the output files are being created

---

## ✨ Tips for Best Results

1. **Use AI parsing** - Significantly improves email extraction
2. **Start with a test** - Run `npm run irish-test` first
3. **Be patient** - Full scrape takes ~30-45 minutes for all schools
4. **Check statistics** - Review email coverage report
5. **Backup data** - Raw data is saved incrementally in JSONL format

---

## 🎉 Ready to Scrape!

```bash
# Quick test
npm run irish-test

# Full scrape
npm run irish-all
```

Happy scraping! 🚀
