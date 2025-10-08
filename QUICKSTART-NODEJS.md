# 🚀 Node.js Quick Start Guide

Get started in **2 minutes**!

---

## ⚡ Installation

```bash
# 1. Install dependencies
npm install

# 2. That's it! Ready to scrape.
```

---

## 🎯 Run Your First Scrape

```bash
# Test with 10 schools (browser visible)
npm start
```

**Output:**
- ✅ `output/schools.json` - All school data
- ✅ `output/schools.csv` - Excel-friendly format

---

## 🔧 Customization

### Edit `bw-school-scraper.js`

Find this section at the bottom:

```javascript
const scraper = new BWSchoolScraper({
    maxSchools: 10,      // ← Change this
    headless: false,     // ← Change to true for background
    outputDir: './output'
});
```

### Common Changes:

```javascript
// Scrape ALL schools
maxSchools: null

// Run in background (faster)
headless: true

// Slower scraping (be respectful)
waitBetweenClicks: 3000

// Custom output folder
outputDir: './my-data'
```

---

## 📊 Quick Examples

### 1. Scrape 5 Schools (Test)

```bash
npm test
```

### 2. Scrape ALL Schools

```bash
npm run scrape-all
```

### 3. Use as Module

```javascript
const { BWSchoolScraper } = require('./bw-school-scraper');

async function myScript() {
    const scraper = new BWSchoolScraper({ maxSchools: 10 });
    const results = await scraper.scrape();
    
    console.log(`Got ${results.schools.length} schools!`);
    
    // Do something with results.schools
}

myScript();
```

---

## 🔗 Integration

### n8n

```
1. Download n8n-workflow.json
2. Import into n8n
3. Update file paths
4. Activate workflow
```

### Make.com

```
1. Deploy scraper as Express API
2. Add HTTP module in Make
3. POST to your API endpoint
4. Process results
```

### Database

```javascript
// See examples.js for:
- MongoDB example
- PostgreSQL example
- Save to Airtable
- Send via email
```

---

## 🆘 Troubleshooting

### "Cannot find module"
```bash
npm install
```

### "No schools found"
```javascript
// Run with visible browser to debug
headless: false
```

### "Timeout error"
```javascript
// Increase timeout
timeout: 60000
```

---

## 📁 Files Explained

| File | Purpose |
|------|---------|
| `bw-school-scraper.js` | Main scraper (production-ready) |
| `package.json` | Dependencies and scripts |
| `examples.js` | 10 usage examples |
| `n8n-workflow.json` | Import into n8n |
| `README-NODEJS.md` | Full documentation |

---

## ✨ Next Steps

1. ✅ Run `npm start` to test
2. ✅ Check `output/schools.json`
3. ✅ Customize config if needed
4. ✅ Set `maxSchools: null` for full scrape
5. ✅ Automate with n8n or cron

---

## 🎓 Learn More

- **Full docs**: `README-NODEJS.md`
- **Examples**: `examples.js`
- **n8n setup**: See README section on integration

---

**That's it! Happy scraping! 🎉**

Questions? Check README-NODEJS.md for advanced topics.
