/**
 * AY ALLFUN STUDIO — Google Sheets ("Excel") Web App Receiver
 * Paste this code into: Google Sheet -> Extensions -> Apps Script
 * Then click: Deploy -> New deployment -> Web app
 *   Execute as: Me
 *   Who has access: Anyone
 * Copy the Web App URL and paste it into:
 *   MONETIZATION_CONFIG.GOOGLE_SHEET_WEBAPP_URL
 */
function doPost(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        'Timestamp', 'App', 'Event', 'Name', 'Email', 'Provider',
        'Plan', 'Category', 'Rating', 'Detail', 'UserAgent'
      ]);
    }
    var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    sheet.appendRow([
      data.timestamp || new Date().toISOString(),
      data.app || 'AY Music Visualizer',
      data.event || 'event',
      data.name || '',
      data.email || '',
      data.provider || '',
      data.plan || 'free',
      data.category || '',
      data.rating || '',
      data.detail || '',
      data.userAgent || ''
    ]);
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
