# 🏫 Baden-Württemberg School Scraper (Node.js)

Production-ready scraper for https://schulfinder.kultus-bw.de/ using Puppeteer.

---

## ⚡ Quick Start (2 Minutes)

```bash
# 1. Install dependencies
npm install

# 2. Run scraper (test mode - 10 schools)
npm start

# 3. Check output folder for results!
```

---

## 📦 Installation

### Option 1: Using this package

```bash
npm install
```

### Option 2: Fresh project

```bash
mkdir bw-scraper
cd bw-scraper
npm init -y
npm install puppeteer
# Copy bw-school-scraper.js to this folder
```

---

## 🚀 Usage

### Basic Usage

```javascript
const { BWSchoolScraper } = require('./bw-school-scraper');

async function run() {
    const scraper = new BWSchoolScraper({
        maxSchools: 10,      // Limit for testing
        headless: true,      // Run in background
        outputDir: './output'
    });

    await scraper.scrape();
    await scraper.saveResults();
}

run();
```

### Scrape ALL Schools

```javascript
const scraper = new BWSchoolScraper({
    maxSchools: null,    // null = scrape everything
    headless: true
});

await scraper.scrape();
await scraper.saveResults();
```

### With Search Filters (customize the code)

```javascript
// You can modify the scraper to add filters
const scraper = new BWSchoolScraper({
    maxSchools: null,
    filters: {
        city: 'Stuttgart',
        schoolType: 'Gymnasium'
    }
});
```

---

## 🎛️ Configuration Options

```javascript
{
    maxSchools: 10,              // Max schools to scrape (null = all)
    headless: true,              // false = see browser
    timeout: 30000,              // Request timeout (ms)
    waitBetweenClicks: 1500,     // Delay between clicks (ms)
    outputDir: './output',       // Where to save results
    url: 'https://...'           // Override URL
}
```

---

## 📊 Output Format

### JSON Output (`output/schools.json`)

```json
[
  {
    "index": 1,
    "name": "Gartenschule Grundschule Ebnat",
    "address": "Abt-Angehrn-Str. 5",
    "city": "Aalen",
    "postalCode": "73432",
    "phone": "+49736796700",
    "fax": "+4973679670",
    "email": "poststelle@04125311.schule.bwl.de",
    "website": "https://...",
    "schoolType": "Grundschule",
    "principal": "Vera Friedling",
    "scrapedAt": "2025-10-08T10:30:00.000Z"
  }
]
```

### CSV Output (`output/schools.csv`)

Easy to open in Excel, Google Sheets, or import to databases.

---

## 🔧 NPM Scripts

```bash
# Test run (5 schools, visible browser)
npm test

# Normal run (10 schools, headless)
npm start

# Scrape ALL schools (headless)
npm run scrape-all
```

---

## 🔗 n8n Integration

### Method 1: Execute Command Node

```
[Schedule Trigger]
    ↓
[Execute Command]
  Command: node /path/to/bw-school-scraper.js
    ↓
[Read Binary File]
  File: /path/to/output/schools.json
    ↓
[Process Data / Send to Database]
```

### Method 2: Custom n8n Module

Create a custom n8n node:

```javascript
// In your n8n custom node
const { BWSchoolScraper } = require('./bw-school-scraper');

async execute() {
    const scraper = new BWSchoolScraper({
        maxSchools: this.getNodeParameter('maxSchools'),
        headless: true
    });

    const results = await scraper.scrape();
    
    return [this.helpers.returnJsonArray(results.schools)];
}
```

### Method 3: HTTP Request (if you wrap it in Express)

Wrap the scraper in an Express API:

```javascript
const express = require('express');
const { BWSchoolScraper } = require('./bw-school-scraper');

const app = express();

app.post('/scrape', async (req, res) => {
    const scraper = new BWSchoolScraper(req.body);
    const results = await scraper.scrape();
    res.json(results);
});

app.listen(3000);
```

Then use n8n HTTP Request node:
```
POST http://localhost:3000/scrape
Body: { "maxSchools": 10 }
```

---

## 🌐 Make.com Integration

### Using HTTP Module

1. **Deploy scraper as API** (see Express example above)
2. **Add HTTP module** in Make.com
3. **Configure**:
   - Method: POST
   - URL: http://your-server:3000/scrape
   - Body: Configuration JSON
4. **Parse response** and send to Google Sheets/Airtable

### Using Webhooks

```javascript
// In your scraper, add webhook notification
const axios = require('axios');

async saveResults() {
    // ... save files ...
    
    // Notify Make.com webhook
    await axios.post('https://hook.eu1.make.com/YOUR_WEBHOOK', {
        schools: this.schools,
        stats: { total: this.schools.length }
    });
}
```

---

## 🐳 Docker Deployment

### Dockerfile

```dockerfile
FROM node:18-slim

# Install Chromium dependencies
RUN apt-get update && apt-get install -y \
    chromium \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

CMD ["node", "bw-school-scraper.js"]
```

### Run

```bash
docker build -t bw-scraper .
docker run -v $(pwd)/output:/app/output bw-scraper
```

---

## ☁️ Serverless Deployment

### AWS Lambda (with Puppeteer)

Use `chrome-aws-lambda` package:

```bash
npm install chrome-aws-lambda puppeteer-core
```

```javascript
const chromium = require('chrome-aws-lambda');
const puppeteer = require('puppeteer-core');

exports.handler = async (event) => {
    const browser = await puppeteer.launch({
        args: chromium.args,
        executablePath: await chromium.executablePath,
        headless: chromium.headless
    });
    
    // ... rest of scraper code ...
};
```

### Vercel / Netlify Functions

Similar approach - package with chrome-aws-lambda.

---

## 🔄 Scheduling

### Cron (Linux/Mac)

```bash
# Edit crontab
crontab -e

# Add line (runs daily at 2 AM)
0 2 * * * cd /path/to/scraper && node bw-school-scraper.js
```

### Windows Task Scheduler

1. Open Task Scheduler
2. Create Basic Task
3. Action: Start a program
4. Program: `node`
5. Arguments: `C:\path\to\bw-school-scraper.js`

### PM2 (Process Manager)

```bash
npm install -g pm2

# Run with PM2
pm2 start bw-school-scraper.js --name "school-scraper"

# Schedule with PM2
pm2 start ecosystem.config.js
```

**ecosystem.config.js:**
```javascript
module.exports = {
    apps: [{
        name: 'school-scraper',
        script: './bw-school-scraper.js',
        cron_restart: '0 2 * * *'  // 2 AM daily
    }]
};
```

---

## 🛡️ Best Practices

### 1. Respect Rate Limits

```javascript
const scraper = new BWSchoolScraper({
    waitBetweenClicks: 2000  // 2 seconds between schools
});
```

### 2. Use Proxies for Large Scrapes

```javascript
// Modify scraper to add proxy
const browser = await puppeteer.launch({
    args: ['--proxy-server=http://your-proxy:port']
});
```

### 3. Error Handling

```javascript
try {
    const results = await scraper.scrape();
    await scraper.saveResults();
} catch (error) {
    // Log to error tracking service
    console.error('Scraping failed:', error);
    // Notify via email/Slack
}
```

### 4. Save Progress

Modify scraper to save after each school:

```javascript
async clickAndExtract(page, element, index) {
    // ... extract data ...
    
    // Save incrementally
    await fs.appendFile(
        'progress.jsonl',
        JSON.stringify(schoolData) + '\n'
    );
}
```

---

## 🐛 Troubleshooting

### "Cannot find module 'puppeteer'"

```bash
npm install puppeteer
```

### "Chromium not found"

Puppeteer should auto-install Chromium. If not:

```bash
npm install puppeteer --force
```

### Scraper finds no schools

Run with `headless: false` to debug:

```javascript
const scraper = new BWSchoolScraper({ headless: false });
```

Watch the browser to see what's happening.

### Getting blocked / 403 errors

- Add delays: `waitBetweenClicks: 3000`
- Use residential proxies
- Rotate user agents

### Timeout errors

Increase timeout:

```javascript
const scraper = new BWSchoolScraper({ timeout: 60000 });
```

---

## 📈 Performance Tips

### 1. Headless Mode

Always use `headless: true` in production (faster).

### 2. Parallel Scraping

Run multiple instances:

```javascript
const scrapers = Array(3).fill(null).map((_, i) => 
    new BWSchoolScraper({
        maxSchools: 100,
        outputDir: `./output/batch-${i}`
    })
);

await Promise.all(scrapers.map(s => s.scrape()));
```

### 3. Selective Scraping

Only scrape updated schools:

```javascript
// Load previously scraped schools
const existing = require('./output/schools.json');
const existingNames = new Set(existing.map(s => s.name));

// Filter during scraping
if (existingNames.has(schoolData.name)) {
    console.log('Already scraped, skipping...');
    return;
}
```

---

## 📚 Advanced Customization

### Add Search Filters

Modify the `clickSearchButton` method:

```javascript
async clickSearchButton(page) {
    // Fill in city filter
    await page.select('select#city', 'Stuttgart');
    
    // Select school type
    await page.click('input[value="Gymnasium"]');
    
    // Then click search
    await page.click('button[type="submit"]');
}
```

### Extract Additional Fields

Modify the `clickAndExtract` method:

```javascript
schoolType: getText([
    '.type', '.schulart',
    // Add your custom selectors
    '.custom-field'
]),
```

### Save to Database

```javascript
async saveToDatabase() {
    const { MongoClient } = require('mongodb');
    const client = new MongoClient('mongodb://localhost:27017');
    
    await client.connect();
    const db = client.db('schools');
    
    await db.collection('bw_schools').insertMany(this.schools);
    
    await client.close();
}
```

---

## 🤝 Contributing

Want to improve this scraper? Here's how:

1. Add better error handling
2. Implement pagination support
3. Add more robust selectors
4. Create unit tests
5. Add TypeScript types

---

## 📄 License

MIT - Do whatever you want with it!

---

## 🆘 Need Help?

- Check the `errors.json` file for detailed error logs
- Run with `headless: false` to see what's happening
- Adjust selectors if the website changes
- Increase timeouts if the site is slow

---

## ✨ Features

✅ Automatic search triggering  
✅ Multiple scraping strategies (list + map)  
✅ Robust error handling  
✅ Progress tracking  
✅ CSV + JSON export  
✅ Incremental saving  
✅ Configurable delays  
✅ n8n/Make.com ready  
✅ Docker support  
✅ Serverless compatible  

---

**Happy Scraping! 🚀**
