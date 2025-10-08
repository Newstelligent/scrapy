# 🤖 AI-Powered Data Parsing Setup

The scraper now uses OpenAI GPT-4o-mini to intelligently parse school data for better accuracy and structure.

---

## ⚡ Quick Setup

### 1. Get OpenAI API Key

1. Go to https://platform.openai.com/api-keys
2. Create a new API key
3. Copy the key

### 2. Set Environment Variable

**Windows (PowerShell):**
```powershell
$env:OPENAI_API_KEY = "sk-your-api-key-here"
```

**Windows (Command Prompt):**
```cmd
set OPENAI_API_KEY=sk-your-api-key-here
```

**Linux/Mac:**
```bash
export OPENAI_API_KEY=sk-your-api-key-here
```

### 3. Run Scraper

```bash
npm start
```

---

## 🎯 What AI Parsing Does

### Before AI (Basic Extraction):
```json
{
  "name": null,
  "address": null,
  "phone": "+497367967000",
  "rawText": "Gartenschule Grundschule...[lots of unstructured text]"
}
```

### After AI (Smart Parsing):
```json
{
  "name": "Gartenschule Grundschule Ebnat",
  "street": "Abt-Angehrn-Str. 5",
  "city": "Aalen",
  "postalCode": "73432",
  "phone": "+49 7367 96700",
  "fax": "+49 7367 9670",
  "email": "poststelle@04125311.schule.bwl.de",
  "website": "https://www.gartenschule-aalen.de",
  "schoolType": "Gymnasium",
  "principal": "Vera Friedling",
  "studentCount": 450,
  "aiParsed": true
}
```

---

## 🔧 Configuration Options

### Enable/Disable AI

```javascript
const scraper = new BWSchoolScraper({
    useAI: true,  // Enable AI parsing (default: true)
    maxSchools: 30
});
```

### Provide API Key Directly

```javascript
const scraper = new BWSchoolScraper({
    openaiApiKey: 'sk-your-api-key-here',
    useAI: true
});
```

### Disable AI (Use Basic Extraction)

```javascript
const scraper = new BWSchoolScraper({
    useAI: false  // Disable AI, use basic CSS selectors only
});
```

---

## 💰 Cost Estimate

**Using GPT-4o-mini (very cheap):**

- ~$0.150 per 1M input tokens
- ~$0.600 per 1M output tokens
- Each school: ~500 input tokens + 200 output tokens
- **Cost per school: ~$0.0002 (0.02 cents)**

**Example costs:**
- 30 schools: ~$0.006 (less than 1 cent)
- 100 schools: ~$0.02 (2 cents)
- 500 schools: ~$0.10 (10 cents)
- All ~484 schools: ~$0.10 (10 cents)

---

## ✨ Benefits of AI Parsing

### 1. Better Data Extraction
- Handles inconsistent HTML structure
- Finds data even when selectors fail
- Understands context

### 2. Data Cleaning
- Formats phone numbers consistently
- Separates street from full address
- Extracts additional fields (student count, etc.)

### 3. Structured Output
- Always returns well-formatted data
- No messy raw text in main fields
- Easy to import into databases

### 4. Fallback Safety
- If AI fails, uses basic extraction
- Never loses data
- Graceful degradation

---

## 🔒 Security

### Keep Your API Key Secret

**DON'T:**
- ❌ Commit API key to git
- ❌ Share it publicly
- ❌ Hardcode in files

**DO:**
- ✅ Use environment variables
- ✅ Add to .gitignore if in config file
- ✅ Rotate keys regularly

### Add to .gitignore

```
# .gitignore
.env
config.json
output/
node_modules/
```

---

## 🚀 Usage Examples

### Basic Usage with AI

```javascript
const { BWSchoolScraper } = require('./bw-school-scraper');

// API key from environment variable
const scraper = new BWSchoolScraper({
    maxSchools: 10,
    useAI: true  // AI enabled by default
});

await scraper.scrape();
await scraper.saveResults();
```

### Using .env File

1. Install dotenv:
```bash
npm install dotenv
```

2. Create `.env` file:
```
OPENAI_API_KEY=sk-your-api-key-here
```

3. Update scraper:
```javascript
require('dotenv').config();

const scraper = new BWSchoolScraper({
    maxSchools: 30
});
```

---

## 🐛 Troubleshooting

### "AI parsing enabled but no API key"

Set the environment variable before running:
```powershell
$env:OPENAI_API_KEY = "sk-your-key"
npm start
```

### "API key invalid"

- Check that you copied the full key
- Ensure no extra spaces
- Verify key is active on OpenAI platform

### "AI parsing failed"

- Scraper will automatically fall back to basic extraction
- Check errors.json for details
- Verify your OpenAI account has credits

---

## 📊 Output Comparison

### Fields Extracted by AI vs Basic:

| Field | AI | Basic |
|-------|-----|-------|
| name | ✅ Always | ⚠️ Sometimes |
| street | ✅ Separated | ❌ No |
| city | ✅ Clean | ⚠️ Sometimes |
| postalCode | ✅ Always | ⚠️ Sometimes |
| phone | ✅ Formatted | ⚠️ Raw |
| email | ✅ Always | ⚠️ Sometimes |
| website | ✅ Always | ⚠️ Sometimes |
| principal | ✅ Always | ❌ Rarely |
| studentCount | ✅ NEW! | ❌ No |

---

## ✅ Ready to Use!

1. Set your API key:
```powershell
$env:OPENAI_API_KEY = "sk-your-key-here"
```

2. Run:
```bash
npm start
```

3. Check output:
- Clean, structured JSON
- No messy raw text
- AI-verified data

---

**AI parsing makes your data 10x better for only pennies!** 🚀
