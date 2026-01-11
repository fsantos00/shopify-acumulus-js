# Acumulus Template Setup Guide

**Complete guide to configure your invoice template in English with your logo**

---

## Prerequisites

- ✅ Your logo image file ready (`logo.png` or similar)
- ✅ Acumulus account credentials (username / password from your Acumulus account)

---

## Step 1: Access Template Editor

1. **Log in to Acumulus**
   - URL: https://www.sielsystems.nl/acumulus/login.php
   - Username: `your_acumulus_username`
   - Password: Your password
   - Contract code: `your_contract_code`

2. **Navigate to Templates**
   - Click **Beheer** (Manage) in the left menu
   - Click **Sjablonen** (Templates)
   - OR: **Instellingen** → **Factuursjablonen**

3. **Select Your Template**
   - Find "Standard - Invoice" or your default template
   - Click **Bewerken** (Edit)
   - **IMPORTANT**: Note the Template ID number (you'll need this later!)

---

## Step 2: Upload Your Logo

### In the Template Editor:

1. **Click the "Logo" tab**

2. **Upload logo image**
   - Click **"Select image..."** or **"Afbeelding selecteren..."**
   - Choose your `arp-logo.png` file
   - Wait for upload to complete

3. **Configure logo settings**
   - **Show image**: ✅ Turn ON
   - **Image position**: Select **"Right"** (recommended)
     - This puts your logo on the right side
     - Company address will be on the left
   - **Alternative**: Select **"Left"** if you prefer logo on left

4. **Remove text header (optional but recommended)**
   - Go to **"General"** tab
   - Find company name/header text field
   - Clear it or leave blank
   - Your logo will replace the text

5. **Save**: Click **Opslaan** (Save)

---

## Step 3: Change Dutch Terms to English

### In the Template Editor:

1. **Go to "Invoice" or "Factuur" tab**

2. **Find Line Items Section** (Regelitems)

   Change these column headers:

   | Current Dutch | Change to English |
   |--------------|-------------------|
   | Prijs/eenheid | Unit Price |
   | BTW-% | VAT % |
   | Aantal | Quantity |
   | Subtotaal | Subtotal |

3. **Find Totals Section**

   Change these labels:

   | Current Dutch | Change to English |
   |--------------|-------------------|
   | Totaal excl. BTW | Total excl. VAT |
   | BTW hoog | VAT (21%) |
   | BTW laag | VAT (9%) |
   | TOTAAL EUR | TOTAL EUR |

4. **Payment Terms Section**

   Update the payment text (already in English, but verify):
   ```
   You are requested to transfer the amount of EUR [totaal] within [betalingstermijn] days
   to account [rekening] with reference to the invoice number.
   ```

   **For Shopify orders (already paid)**, consider:
   ```
   This order has been paid via Shopify. Thank you for your purchase!
   ```

5. **Save**: Click **Opslaan** (Save)

---

## Step 4: Configure Email Settings (Optional)

1. **Go to "Email" or "E-mail" tab**

2. **Email subject line**:
   ```
   Invoice [factuurnummer] - Apex Racing Parts
   ```

3. **Email message** (use the English text we prepared earlier):
   ```
   [aanhef],

   Thank you for your order!

   Please find attached your invoice for:
   [toelichting]

   This order has been paid via Shopify. If you have any questions about your invoice, please contact us.
   ```

4. **Save**: Click **Opslaan** (Save)

---

## Step 5: Note Your Template ID

**CRITICAL STEP:**

1. After saving, go back to the template list
2. Find your edited template
3. **Look for the Template ID number** (usually in the URL or template list)
4. **Write it down** - you'll need this!

Example: If the URL shows `template_id=5`, your Template ID is `5`

---

## Step 6: Update Your .env File

Open your `.env` file and update:

```env
ACUMULUS_TEMPLATE_ID=<your_template_id_from_step_5>
```

Example:
```env
ACUMULUS_TEMPLATE_ID=5
```

---

## Step 7: Test Your Template

Run the test script:

```bash
node scripts/test-invoice-simple.js
```

This will create two test invoices:
1. Final invoice (concept=0) in **Verkoop → Facturen**
2. Concept invoice (concept=1) in **Verkoop → Conceptfacturen**

---

## Step 8: Verify the Invoice

1. **Go to Acumulus** → **Verkoop** → **Conceptfacturen**

2. **Find the newest concept invoice**

3. **Open it and verify**:
   - ✅ ARP logo appears at the top (right side)
   - ✅ All table headers are in English
   - ✅ Totals section is in English
   - ✅ Customer details show correctly
   - ✅ Product lines display properly
   - ✅ VAT calculations are correct

4. **Download PDF** to see the final result

5. **Delete test invoices** when done

---

## Common Issues & Solutions

### Issue: Logo doesn't appear
- **Solution**: Make sure "Show image" is turned ON in Logo tab
- **Solution**: Check file size (max 200KB), try resizing if needed
- **Solution**: Use PNG or JPG format only

### Issue: Still seeing Dutch terms
- **Solution**: You need to edit the template itself in Acumulus
- **Note**: The API cannot change template labels - only data

### Issue: Template ID = 0 works but custom template doesn't
- **Solution**: Verify you're using the correct Template ID number
- **Solution**: Make sure the template is saved and active

### Issue: Customer name missing
- **Solution**: Check that `contactname` field is being sent in API call
- **Solution**: Already handled in our code - should work automatically

---

## Next Steps After Template is Ready

Once your template looks good:

1. ✅ Update `.env` with correct `ACUMULUS_TEMPLATE_ID`
2. ✅ Test all 4 VAT scenarios: `node scripts/test-template-scenarios.js`
3. ✅ Set up PostgreSQL database
4. ✅ Set up Shopify webhooks
5. ✅ Test complete integration with real Shopify order

---

## Need Help?

- **Acumulus Support**: 071-5601675 or klantenservice@acumulus.nl
- **Template Issues**: Check official docs at https://www.siel.nl/acumulus/API/
- **Our Integration**: Continue with the integration setup after template is ready

---

## Summary Checklist

Before continuing with the integration:

- [X] Logo uploaded to Acumulus template
- [ ] All Dutch terms changed to English
- [ ] Template ID noted and added to `.env`
- [ ] Test invoice created and verified
- [ ] Invoice PDF downloaded and looks professional
- [ ] Test invoices deleted from Acumulus

Once all items are checked, we can proceed with database setup and Shopify webhook configuration!
